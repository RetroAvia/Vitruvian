"use client"

/**
 * Store locali user-scoped per:
 *  - Pasti preferiti 1-Tap (saved meals)
 *  - Alimenti personalizzati verificati (custom foods, inclusi quelli da barcode)
 *  - Tracker giornaliero Idratazione / Caffeina / Elettroliti
 * Zero-downtime: funziona subito anche prima della migrazione SQL
 * 20261230000004_nutrition_saved_and_hydration.sql.
 * Cancellati automaticamente al logout tramite clearLocalData().
 */
import { useCallback, useEffect, useState } from "react"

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

export function useSavedMeals(userId: string) {
  const key = `${SAVED_PREFIX}${userId}`
  const [meals, setMeals] = useState<SavedMealCombo[]>(() => readJson(key, []))

  useEffect(() => {
    setMeals(readJson(key, []))
    const onChange = (e: Event) => {
      const k = (e as CustomEvent<{ key?: string }>).detail?.key
      if (!k || k === key) setMeals(readJson(key, []))
    }
    window.addEventListener(CHANGE_EVENT, onChange)
    return () => window.removeEventListener(CHANGE_EVENT, onChange)
  }, [key])

  const saveMeal = useCallback(
    (title: string, items: CustomFoodEntry[]) => {
      const current = readJson<SavedMealCombo[]>(key, [])
      const nextItem: SavedMealCombo = {
        id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim() || "Pasto preferito",
        items,
        totalKcal: Math.round(items.reduce((a, b) => a + b.kcal, 0)),
        createdAt: new Date().toISOString(),
      }
      const next = [nextItem, ...current].slice(0, 40)
      writeJson(key, next)
      setMeals(next)
      return nextItem
    },
    [key],
  )

  const deleteMeal = useCallback(
    (id: string) => {
      const next = readJson<SavedMealCombo[]>(key, []).filter((m) => m.id !== id)
      writeJson(key, next)
      setMeals(next)
    },
    [key],
  )

  return { meals, saveMeal, deleteMeal }
}

export function useCustomFoods(userId: string) {
  const key = `${CUSTOM_FOODS_PREFIX}${userId}`
  const [foods, setFoods] = useState<VerifiedCustomFood[]>(() => readJson(key, []))

  useEffect(() => {
    setFoods(readJson(key, []))
    const onChange = (e: Event) => {
      const k = (e as CustomEvent<{ key?: string }>).detail?.key
      if (!k || k === key) setFoods(readJson(key, []))
    }
    window.addEventListener(CHANGE_EVENT, onChange)
    return () => window.removeEventListener(CHANGE_EVENT, onChange)
  }, [key])

  const addCustomFood = useCallback(
    (food: Omit<VerifiedCustomFood, "id" | "createdAt">) => {
      const current = readJson<VerifiedCustomFood[]>(key, [])
      const existing = food.barcode ? current.find((x) => x.barcode === food.barcode) : undefined
      const record: VerifiedCustomFood = {
        ...food,
        id: existing?.id ?? `cf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      }
      const next = [record, ...current.filter((x) => x.id !== record.id)].slice(0, 120)
      writeJson(key, next)
      setFoods(next)
      return record
    },
    [key],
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
    const onChange = (e: Event) => {
      const k = (e as CustomEvent<{ key?: string }>).detail?.key
      if (!k || k === key) setAll(readJson(key, {}))
    }
    window.addEventListener(CHANGE_EVENT, onChange)
    return () => window.removeEventListener(CHANGE_EVENT, onChange)
  }, [key])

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
    },
    [key, date],
  )

  return { dayLog, updateDay }
}
