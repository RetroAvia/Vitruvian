"use client"

/**
 * Store user-scoped con sincronizzazione Supabase e cache localStorage istantanea per:
 *  - Pasti preferiti 1-Tap (`nutrition_saved_meals`)
 *  - Alimenti personalizzati verificati (`nutrition_custom_foods`, inclusi quelli da barcode)
 *  - Tracker giornaliero Idratazione / Caffeina / Elettroliti (`nutrition_hydration_logs`)
 * Offline-safe & zero-downtime. Cancellati automaticamente al logout tramite clearLocalData().
 */
import { useCallback, useEffect, useState } from "react"

import { createClient } from "@/lib/supabase/client"
import type { Json } from "@/types/database.types"

import type { CustomFoodEntry } from "../engine/meal-log-details"

export interface SavedMealCombo {
  id: string
  title: string
  items: CustomFoodEntry[]
  totalKcal: number
  createdAt: string
}

export interface VerifiedCustomFood {
  id: string
  name: string
  brand?: string | null
  barcode?: string | null
  kcal100g: number
  protein100g: number
  carbs100g: number
  fat100g: number
  fiber100g: number
  servingG?: number | null
  createdAt: string
}

export interface HydrationDayLog {
  waterMl: number
  caffeineMg: number
  lastCaffeineHour: number | null
  electrolytesTaken: boolean
}

const SAVED_PREFIX = "vitruvian-nutrition-saved:"
const CUSTOM_FOODS_PREFIX = "vitruvian-nutrition-custom-foods:"
const HYDRATION_PREFIX = "vitruvian-nutrition-hydration:"
const CHANGE_EVENT = "vitruvian-nutrition-local-changed"
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function newUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16)
    const v = c === "x" ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson<T>(key: string, value: T) {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(key, JSON.stringify(value))
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { key } }))
  } catch {
    /* ignore */
  }
}

function mergeById<T extends { id: string; createdAt: string }>(remote: T[], local: T[], maxItems: number): T[] {
  const map = new Map<string, T>()
  for (const item of local) map.set(item.id, item)
  for (const item of remote) map.set(item.id, item)
  return [...map.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, maxItems)
}

export function useSavedMeals(userId: string) {
  const key = `${SAVED_PREFIX}${userId}`
  const [meals, setMeals] = useState<SavedMealCombo[]>(() => readJson(key, []))

  useEffect(() => {
    setMeals(readJson(key, []))
    if (!userId) return

    let active = true
    const onChange = (e: Event) => {
      const k = (e as CustomEvent<{ key?: string }>).detail?.key
      if (!k || k === key) setMeals(readJson(key, []))
    }
    window.addEventListener(CHANGE_EVENT, onChange)

    void Promise.resolve(
      createClient()
        .from("nutrition_saved_meals")
        .select("id, title, items, total_kcal, created_at")
        .order("created_at", { ascending: false })
        .limit(40),
    )
      .then(({ data, error }) => {
        if (!active || error || !data) return
        const remote: SavedMealCombo[] = data.map((row) => ({
          id: row.id,
          title: row.title,
          items: Array.isArray(row.items) ? (row.items as unknown as CustomFoodEntry[]) : [],
          totalKcal: Number(row.total_kcal ?? 0),
          createdAt: row.created_at,
        }))
        const local = readJson<SavedMealCombo[]>(key, [])
        const merged = mergeById(remote, local, 40)
        writeJson(key, merged)
        setMeals(merged)
      })
      .catch(() => {
        /* offline: usa cache locale */
      })

    return () => {
      active = false
      window.removeEventListener(CHANGE_EVENT, onChange)
    }
  }, [key, userId])

  const saveMeal = useCallback(
    (title: string, items: CustomFoodEntry[]) => {
      const current = readJson<SavedMealCombo[]>(key, [])
      const nextItem: SavedMealCombo = {
        id: newUuid(),
        title: title.trim() || "Pasto preferito",
        items,
        totalKcal: Math.round(items.reduce((a, b) => a + b.kcal, 0)),
        createdAt: new Date().toISOString(),
      }
      const next = [nextItem, ...current].slice(0, 40)
      writeJson(key, next)
      setMeals(next)

      if (userId) {
        void Promise.resolve(
          createClient().from("nutrition_saved_meals").insert({
            id: nextItem.id,
            user_id: userId,
            title: nextItem.title,
            items: nextItem.items as unknown as NonNullable<Json>,
            total_kcal: nextItem.totalKcal,
          }),
        ).catch(() => {
          /* offline: resta salvato in locale */
        })
      }
      return nextItem
    },
    [key, userId],
  )

  const deleteMeal = useCallback(
    (id: string) => {
      const next = readJson<SavedMealCombo[]>(key, []).filter((m) => m.id !== id)
      writeJson(key, next)
      setMeals(next)

      if (userId && UUID_RE.test(id)) {
        void Promise.resolve(createClient().from("nutrition_saved_meals").delete().eq("id", id)).catch(() => {
          /* offline: resta rimosso in locale */
        })
      }
    },
    [key, userId],
  )

  return { meals, saveMeal, deleteMeal }
}

export function useCustomFoods(userId: string) {
  const key = `${CUSTOM_FOODS_PREFIX}${userId}`
  const [foods, setFoods] = useState<VerifiedCustomFood[]>(() => readJson(key, []))

  useEffect(() => {
    setFoods(readJson(key, []))
    if (!userId) return

    let active = true
    const onChange = (e: Event) => {
      const k = (e as CustomEvent<{ key?: string }>).detail?.key
      if (!k || k === key) setFoods(readJson(key, []))
    }
    window.addEventListener(CHANGE_EVENT, onChange)

    void Promise.resolve(
      createClient()
        .from("nutrition_custom_foods")
        .select("id, name, brand, barcode, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, serving_g, created_at")
        .order("created_at", { ascending: false })
        .limit(120),
    )
      .then(({ data, error }) => {
        if (!active || error || !data) return
        const remote: VerifiedCustomFood[] = data.map((row) => ({
          id: row.id,
          name: row.name,
          brand: row.brand,
          barcode: row.barcode,
          kcal100g: Number(row.kcal_100g ?? 0),
          protein100g: Number(row.protein_100g ?? 0),
          carbs100g: Number(row.carbs_100g ?? 0),
          fat100g: Number(row.fat_100g ?? 0),
          fiber100g: Number(row.fiber_100g ?? 0),
          servingG: row.serving_g !== null && row.serving_g !== undefined ? Number(row.serving_g) : null,
          createdAt: row.created_at,
        }))
        const local = readJson<VerifiedCustomFood[]>(key, [])
        const merged = mergeById(remote, local, 120)
        writeJson(key, merged)
        setFoods(merged)
      })
      .catch(() => {
        /* offline: usa cache locale */
      })

    return () => {
      active = false
      window.removeEventListener(CHANGE_EVENT, onChange)
    }
  }, [key, userId])

  const addCustomFood = useCallback(
    (food: Omit<VerifiedCustomFood, "id" | "createdAt">) => {
      const current = readJson<VerifiedCustomFood[]>(key, [])
      const existing = food.barcode ? current.find((x) => x.barcode === food.barcode) : undefined
      const record: VerifiedCustomFood = {
        ...food,
        id: existing && UUID_RE.test(existing.id) ? existing.id : newUuid(),
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      }
      const next = [record, ...current.filter((x) => x.id !== record.id && (!food.barcode || x.barcode !== food.barcode))].slice(0, 120)
      writeJson(key, next)
      setFoods(next)

      if (userId) {
        const client = createClient()
        const payload = {
          user_id: userId,
          name: record.name,
          brand: record.brand ?? null,
          barcode: record.barcode ?? null,
          kcal_100g: record.kcal100g,
          protein_100g: record.protein100g,
          carbs_100g: record.carbs100g,
          fat_100g: record.fat100g,
          fiber_100g: record.fiber100g,
          serving_g: record.servingG ?? null,
        }
        if (record.barcode) {
          void Promise.resolve(
            client
              .from("nutrition_custom_foods")
              .upsert(
                { id: record.id, ...payload },
                { onConflict: "user_id,barcode", ignoreDuplicates: false },
              ),
          )
            .then(async ({ error }) => {
              // Indice univoco parziale: se PostgREST non lo accetta in onConflict, prova update -> insert
              if (!error) return
              const { data: existingRow } = await client
                .from("nutrition_custom_foods")
                .select("id")
                .eq("user_id", userId)
                .eq("barcode", record.barcode ?? "")
                .maybeSingle()
              if (existingRow?.id) {
                await client.from("nutrition_custom_foods").update(payload).eq("id", existingRow.id)
              } else {
                await client.from("nutrition_custom_foods").insert({ id: record.id, ...payload })
              }
            })
            .catch(() => {
              /* offline: resta salvato in locale */
            })
        } else {
          void Promise.resolve(client.from("nutrition_custom_foods").insert({ id: record.id, ...payload })).catch(() => {
            /* offline: resta salvato in locale */
          })
        }
      }
      return record
    },
    [key, userId],
  )

  return { foods, addCustomFood }
}

const EMPTY_HYDRATION: HydrationDayLog = {
  waterMl: 0,
  caffeineMg: 0,
  lastCaffeineHour: null,
  electrolytesTaken: false,
}

export function useHydrationLog(userId: string, date: string) {
  const key = `${HYDRATION_PREFIX}${userId}`
  const [all, setAll] = useState<Record<string, HydrationDayLog>>(() => readJson(key, {}))

  useEffect(() => {
    setAll(readJson(key, {}))
    if (!userId || !date) return

    let active = true
    const onChange = (e: Event) => {
      const k = (e as CustomEvent<{ key?: string }>).detail?.key
      if (!k || k === key) setAll(readJson(key, {}))
    }
    window.addEventListener(CHANGE_EVENT, onChange)

    void Promise.resolve(
      createClient()
        .from("nutrition_hydration_logs")
        .select("log_date, water_ml, caffeine_mg, last_caffeine_hour, electrolytes_taken")
        .eq("log_date", date)
        .maybeSingle(),
    )
      .then(({ data, error }) => {
        if (!active || error || !data) return
        const remote: HydrationDayLog = {
          waterMl: data.water_ml,
          caffeineMg: data.caffeine_mg,
          lastCaffeineHour: data.last_caffeine_hour,
          electrolytesTaken: data.electrolytes_taken,
        }
        const curAll = readJson<Record<string, HydrationDayLog>>(key, {})
        const cur = curAll[date]
        if (
          !cur ||
          cur.waterMl !== remote.waterMl ||
          cur.caffeineMg !== remote.caffeineMg ||
          cur.lastCaffeineHour !== remote.lastCaffeineHour ||
          cur.electrolytesTaken !== remote.electrolytesTaken
        ) {
          const nextAll = { ...curAll, [date]: remote }
          writeJson(key, nextAll)
          setAll(nextAll)
        }
      })
      .catch(() => {
        /* offline: usa cache locale */
      })

    return () => {
      active = false
      window.removeEventListener(CHANGE_EVENT, onChange)
    }
  }, [key, userId, date])

  const dayLog = all[date] ?? EMPTY_HYDRATION

  const updateDay = useCallback(
    (updater: (cur: HydrationDayLog) => HydrationDayLog) => {
      const curAll = readJson<Record<string, HydrationDayLog>>(key, {})
      const cur = curAll[date] ?? EMPTY_HYDRATION
      const nextDay = updater(cur)
      const nextAll = { ...curAll, [date]: nextDay }
      // Mantieni solo ultimi 90 giorni per leggerezza
      const keys = Object.keys(nextAll).toSorted()
      if (keys.length > 90) {
        for (const k of keys.slice(0, keys.length - 90)) delete nextAll[k]
      }
      writeJson(key, nextAll)
      setAll(nextAll)

      if (userId && date) {
        void Promise.resolve(
          createClient()
            .from("nutrition_hydration_logs")
            .upsert(
              {
                user_id: userId,
                log_date: date,
                water_ml: nextDay.waterMl,
                caffeine_mg: nextDay.caffeineMg,
                last_caffeine_hour: nextDay.lastCaffeineHour,
                electrolytes_taken: nextDay.electrolytesTaken,
              },
              { onConflict: "user_id,log_date" },
            ),
        ).catch(() => {
          /* offline: resta salvato in locale */
        })
      }
    },
    [key, userId, date],
  )

  return { dayLog, updateDay }
}
