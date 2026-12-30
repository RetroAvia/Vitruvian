"use client"

/**
 * Handler e helper di sincronizzazione cloud-first con fallback su Universal Outbox
 * per gli store v2 (scorte integratori, pasti preferiti, alimenti personalizzati, idratazione).
 * Tutte le mutazioni usano ID deterministici per coalescere modifiche ripetute sullo stesso record.
 */
import type { CustomFoodEntry } from "@/features/nutrition/engine/meal-log-details"
import { isNetworkError } from "@/features/training/session/storage"
import { createClient } from "@/lib/supabase/client"
import type { Json } from "@/types/database.types"

import { discardOutboxEntry, enqueueOutboxMutation, registerOutboxHandler } from "./outbox"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface SupplementStockSyncPayload {
  supplementId: string
  servingsRemaining: number | null
  servingsPerPack: number | null
}

export interface SavedMealSyncPayload {
  id: string
  userId: string
  title: string
  items: CustomFoodEntry[]
  totalKcal: number
}

export interface SavedMealDeleteSyncPayload {
  id: string
}

export interface CustomFoodSyncPayload {
  id: string
  userId: string
  name: string
  brand: string | null
  barcode: string | null
  kcal100g: number
  protein100g: number
  carbs100g: number
  fat100g: number
  fiber100g: number
  servingG: number | null
}

export interface HydrationSyncPayload {
  userId: string
  logDate: string
  waterMl: number
  caffeineMg: number
  lastCaffeineHour: number | null
  electrolytesTaken: boolean
}

export function supplementStockOutboxId(supplementId: string): string {
  return `sup-stock:${supplementId}`
}

export function savedMealSaveOutboxId(mealId: string): string {
  return `saved-meal-save:${mealId}`
}

export function savedMealDeleteOutboxId(mealId: string): string {
  return `saved-meal-del:${mealId}`
}

export function customFoodOutboxId(id: string, barcode?: string | null): string {
  return barcode ? `custom-food-bc:${barcode}` : `custom-food:${id}`
}

export function hydrationOutboxId(date: string): string {
  return `hydration:${date}`
}

function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message
  }
  return String(error)
}

export async function pushSupplementStock(payload: SupplementStockSyncPayload): Promise<void> {
  const { error } = await createClient()
    .from("supplements")
    .update({
      servings_remaining: payload.servingsRemaining,
      servings_per_pack: payload.servingsPerPack,
    })
    .eq("id", payload.supplementId)
  if (error) throw new Error(error.message)
}

export async function pushSavedMeal(payload: SavedMealSyncPayload): Promise<void> {
  const { error } = await createClient()
    .from("nutrition_saved_meals")
    .upsert(
      {
        id: payload.id,
        user_id: payload.userId,
        title: payload.title,
        items: payload.items as unknown as NonNullable<Json>,
        total_kcal: payload.totalKcal,
      },
      { onConflict: "id" },
    )
  if (error) throw new Error(error.message)
}

export async function pushDeleteSavedMeal(payload: SavedMealDeleteSyncPayload): Promise<void> {
  const { error } = await createClient().from("nutrition_saved_meals").delete().eq("id", payload.id)
  if (error) throw new Error(error.message)
}

export async function pushCustomFood(payload: CustomFoodSyncPayload): Promise<void> {
  const client = createClient()
  const row = {
    user_id: payload.userId,
    name: payload.name,
    brand: payload.brand ?? null,
    barcode: payload.barcode ?? null,
    kcal_100g: payload.kcal100g,
    protein_100g: payload.protein100g,
    carbs_100g: payload.carbs100g,
    fat_100g: payload.fat100g,
    fiber_100g: payload.fiber100g,
    serving_g: payload.servingG ?? null,
  }

  if (payload.barcode) {
    const { error } = await client
      .from("nutrition_custom_foods")
      .upsert(
        { id: payload.id, ...row },
        { onConflict: "user_id,barcode", ignoreDuplicates: false },
      )
    if (!error) return

    // Indice univoco parziale: se PostgREST non lo accetta in onConflict, ripiega su select -> update/insert
    const { data: existingRow, error: selectError } = await client
      .from("nutrition_custom_foods")
      .select("id")
      .eq("user_id", payload.userId)
      .eq("barcode", payload.barcode)
      .maybeSingle()
    if (selectError) throw new Error(selectError.message)

    if (existingRow?.id) {
      const { error: updateError } = await client
        .from("nutrition_custom_foods")
        .update(row)
        .eq("id", existingRow.id)
      if (updateError) throw new Error(updateError.message)
    } else {
      const { error: insertError } = await client
        .from("nutrition_custom_foods")
        .insert({ id: payload.id, ...row })
      if (insertError) throw new Error(insertError.message)
    }
    return
  }

  const { error } = await client
    .from("nutrition_custom_foods")
    .upsert({ id: payload.id, ...row }, { onConflict: "id" })
  if (error) throw new Error(error.message)
}

export async function pushHydrationLog(payload: HydrationSyncPayload): Promise<void> {
  const { error } = await createClient()
    .from("nutrition_hydration_logs")
    .upsert(
      {
        user_id: payload.userId,
        log_date: payload.logDate,
        water_ml: payload.waterMl,
        caffeine_mg: payload.caffeineMg,
        last_caffeine_hour: payload.lastCaffeineHour,
        electrolytes_taken: payload.electrolytesTaken,
      },
      { onConflict: "user_id,log_date" },
    )
  if (error) throw new Error(error.message)
}

let handlersRegistered = false

export function registerV2OutboxHandlers(): void {
  if (handlersRegistered) return
  handlersRegistered = true
  registerOutboxHandler<SupplementStockSyncPayload>("supplement", "stock-upsert", async (entry) => {
    await pushSupplementStock(entry.payload)
  })
  registerOutboxHandler<SavedMealSyncPayload>("meal", "saved-meal-upsert", async (entry) => {
    await pushSavedMeal(entry.payload)
  })
  registerOutboxHandler<SavedMealDeleteSyncPayload>("meal", "saved-meal-delete", async (entry) => {
    await pushDeleteSavedMeal(entry.payload)
  })
  registerOutboxHandler<CustomFoodSyncPayload>("meal", "custom-food-upsert", async (entry) => {
    await pushCustomFood(entry.payload)
  })
  registerOutboxHandler<HydrationSyncPayload>("hydration", "hydration-upsert", async (entry) => {
    await pushHydrationLog(entry.payload)
  })
}

/** Solo per test: consente di ri-registrare gli handler dopo clearOutboxHandlers(). */
export function __resetV2OutboxHandlersRegistration(): void {
  handlersRegistered = false
}

async function syncWithOutbox<T>(options: {
  id: string
  userId: string
  domain: "supplement" | "meal" | "hydration"
  action: string
  label: string
  payload: T
  push: () => Promise<void>
}): Promise<void> {
  const { id, userId, domain, action, label, payload, push } = options

  if (isBrowserOffline()) {
    await enqueueOutboxMutation({
      id,
      userId,
      domain,
      action,
      label,
      payload,
      status: "pending",
    })
    return
  }

  try {
    await push()
    await discardOutboxEntry(userId, id)
  } catch (error) {
    const isNet = isNetworkError(error)
    await enqueueOutboxMutation({
      id,
      userId,
      domain,
      action,
      label,
      payload,
      status: isNet ? "pending" : "failed",
      lastError: toErrorMessage(error),
    })
  }
}

export async function syncSupplementStockRemote(
  userId: string,
  payload: SupplementStockSyncPayload,
): Promise<void> {
  if (!userId || !UUID_RE.test(payload.supplementId)) return
  await syncWithOutbox({
    id: supplementStockOutboxId(payload.supplementId),
    userId,
    domain: "supplement",
    action: "stock-upsert",
    label: "Scorta integratore",
    payload,
    push: () => pushSupplementStock(payload),
  })
}

export async function syncSavedMealRemote(
  userId: string,
  payload: SavedMealSyncPayload,
): Promise<void> {
  if (!userId || !UUID_RE.test(payload.id)) return
  await syncWithOutbox({
    id: savedMealSaveOutboxId(payload.id),
    userId,
    domain: "meal",
    action: "saved-meal-upsert",
    label: `Pasto preferito: ${payload.title}`,
    payload,
    push: () => pushSavedMeal(payload),
  })
}

export async function syncDeleteSavedMealRemote(
  userId: string,
  id: string,
  title?: string,
): Promise<void> {
  if (!userId || !UUID_RE.test(id)) return
  await discardOutboxEntry(userId, savedMealSaveOutboxId(id))
  await syncWithOutbox({
    id: savedMealDeleteOutboxId(id),
    userId,
    domain: "meal",
    action: "saved-meal-delete",
    label: title ? `Rimozione pasto: ${title}` : "Rimozione pasto preferito",
    payload: { id },
    push: () => pushDeleteSavedMeal({ id }),
  })
}

export async function syncCustomFoodRemote(
  userId: string,
  payload: CustomFoodSyncPayload,
): Promise<void> {
  if (!userId || !UUID_RE.test(payload.id)) return
  await syncWithOutbox({
    id: customFoodOutboxId(payload.id, payload.barcode),
    userId,
    domain: "meal",
    action: "custom-food-upsert",
    label: `Alimento: ${payload.name}`,
    payload,
    push: () => pushCustomFood(payload),
  })
}

export async function syncHydrationLogRemote(
  userId: string,
  payload: HydrationSyncPayload,
): Promise<void> {
  if (!userId || !payload.logDate) return
  await syncWithOutbox({
    id: hydrationOutboxId(payload.logDate),
    userId,
    domain: "hydration",
    action: "hydration-upsert",
    label: `Idratazione ${payload.logDate}`,
    payload,
    push: () => pushHydrationLog(payload),
  })
}
