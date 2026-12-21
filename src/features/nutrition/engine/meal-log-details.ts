/**
 * Gestione dettagli reali dei log pasto (quantità modificate, alimenti omessi,
 * opzioni "oppure" scelte, extra aggiunti e sostituzioni reali dal catalogo).
 *
 * Serializzato in `meal_logs.notes` con prefisso versionato `VITRUVIAN_MEAL_V1:`
 * per mantenere piena compatibilità con lo schema Supabase e con eventuali note testuali.
 */
import { formatNumber, isNum } from "@/lib/format"

import type { MealItem, MealLog, MealWithItems } from "../types"
import { type CatalogFood, computeFoodMacros } from "./food-catalog"
import { type Macros, mealStructure, mealTotals, ZERO } from "./totals"

export const MEAL_LOG_DETAILS_PREFIX = "VITRUVIAN_MEAL_V1:"

export interface PlannedItemOverride {
  itemId: string
  omitted?: boolean
  quantity?: number
  ratio?: number
}

export interface CustomFoodEntry {
  id: string
  catalogId: string | null
  name: string
  quantity: number
  unit: string
  grams?: number
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  fiber_g?: number
}

export interface MealLogDetails {
  overrides?: Record<string, PlannedItemOverride>
  chosenOptions?: Record<number, string>
  addedItems?: CustomFoodEntry[]
  swappedItems?: CustomFoodEntry[]
  alternativeTitle?: string | null
  note?: string | null
}

export interface EffectiveMealResult {
  macros: Macros
  planned: Macros
  isModified: boolean
  omittedCount: number
  editedCount: number
  swappedCount: number
  addedCount: number
  chosenGroupChanged: boolean
}

const r1 = (n: number) => Math.round(n * 10) / 10

function isValidNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0
}

export function parseMealLogDetails(notes: string | null | undefined): MealLogDetails | null {
  if (!notes?.trim()) return null
  if (!notes.startsWith(MEAL_LOG_DETAILS_PREFIX)) {
    return { note: notes }
  }
  const raw = notes.slice(MEAL_LOG_DETAILS_PREFIX.length)
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object") return null
    const obj = parsed as Record<string, unknown>
    const out: MealLogDetails = {}

    if (obj.overrides && typeof obj.overrides === "object") {
      const overrides: Record<string, PlannedItemOverride> = {}
      for (const [k, v] of Object.entries(obj.overrides as Record<string, unknown>)) {
        if (!v || typeof v !== "object") continue
        const ov = v as Record<string, unknown>
        const entry: PlannedItemOverride = { itemId: typeof ov.itemId === "string" ? ov.itemId : k }
        if (ov.omitted === true) entry.omitted = true
        if (isValidNumber(ov.quantity)) entry.quantity = ov.quantity
        if (isValidNumber(ov.ratio)) entry.ratio = ov.ratio
        if (entry.omitted || entry.quantity !== undefined || entry.ratio !== undefined) {
          overrides[k] = entry
        }
      }
      if (Object.keys(overrides).length > 0) out.overrides = overrides
    }

    if (obj.chosenOptions && typeof obj.chosenOptions === "object") {
      const chosenOptions: Record<number, string> = {}
      for (const [k, v] of Object.entries(obj.chosenOptions as Record<string, unknown>)) {
        const gNum = Number(k)
        if (Number.isFinite(gNum) && typeof v === "string" && v.length > 0) {
          chosenOptions[gNum] = v
        }
      }
      if (Object.keys(chosenOptions).length > 0) out.chosenOptions = chosenOptions
    }

    const cleanEntries = (arr: unknown): CustomFoodEntry[] => {
      if (!Array.isArray(arr)) return []
      const res: CustomFoodEntry[] = []
      for (const rawItem of arr) {
        if (!rawItem || typeof rawItem !== "object") continue
        const it = rawItem as Record<string, unknown>
        if (typeof it.name !== "string" || !it.name.trim()) continue
        res.push({
          id: typeof it.id === "string" && it.id ? it.id : `c-${res.length}`,
          catalogId: typeof it.catalogId === "string" ? it.catalogId : null,
          name: it.name.trim(),
          quantity: isValidNumber(it.quantity) ? it.quantity : 1,
          unit: typeof it.unit === "string" && it.unit ? it.unit : "porzione",
          ...(isValidNumber(it.grams) ? { grams: it.grams } : {}),
          kcal: isValidNumber(it.kcal) ? it.kcal : 0,
          protein_g: isValidNumber(it.protein_g) ? it.protein_g : 0,
          carbs_g: isValidNumber(it.carbs_g) ? it.carbs_g : 0,
          fat_g: isValidNumber(it.fat_g) ? it.fat_g : 0,
          ...(isValidNumber(it.fiber_g) ? { fiber_g: it.fiber_g } : {}),
        })
      }
      return res
    }

    const added = cleanEntries(obj.addedItems)
    if (added.length > 0) out.addedItems = added

    const swapped = cleanEntries(obj.swappedItems)
    if (swapped.length > 0) out.swappedItems = swapped

    if (typeof obj.alternativeTitle === "string" && obj.alternativeTitle.trim()) {
      out.alternativeTitle = obj.alternativeTitle.trim()
    }
    if (typeof obj.note === "string" && obj.note.trim()) {
      out.note = obj.note.trim()
    }

    return Object.keys(out).length > 0 ? out : null
  } catch {
    return { note: notes }
  }
}

export function serializeMealLogDetails(details: MealLogDetails | null | undefined): string | null {
  if (!details) return null
  const clean: MealLogDetails = {}

  if (details.overrides) {
    const ov: Record<string, PlannedItemOverride> = {}
    for (const [k, v] of Object.entries(details.overrides)) {
      if (v.omitted || isValidNumber(v.quantity) || isValidNumber(v.ratio)) {
        ov[k] = {
          itemId: v.itemId,
          ...(v.omitted ? { omitted: true } : {}),
          ...(isValidNumber(v.quantity) ? { quantity: v.quantity } : {}),
          ...(isValidNumber(v.ratio) ? { ratio: v.ratio } : {}),
        }
      }
    }
    if (Object.keys(ov).length > 0) clean.overrides = ov
  }

  if (details.chosenOptions && Object.keys(details.chosenOptions).length > 0) {
    clean.chosenOptions = details.chosenOptions
  }
  if (details.addedItems && details.addedItems.length > 0) {
    clean.addedItems = details.addedItems
  }
  if (details.swappedItems && details.swappedItems.length > 0) {
    clean.swappedItems = details.swappedItems
  }
  if (details.alternativeTitle?.trim()) {
    clean.alternativeTitle = details.alternativeTitle.trim()
  }
  if (details.note?.trim()) {
    clean.note = details.note.trim()
  }

  const keys = Object.keys(clean)
  if (keys.length === 0) return null
  if (keys.length === 1 && keys[0] === "note") return clean.note ?? null
  return `${MEAL_LOG_DETAILS_PREFIX}${JSON.stringify(clean)}`
}

export function itemScaleFactor(item: MealItem, override?: PlannedItemOverride): number {
  if (!override) return 1
  if (override.omitted) return 0
  if (isValidNumber(override.quantity) && isNum(item.quantity) && item.quantity > 0) {
    return override.quantity / item.quantity
  }
  if (isValidNumber(override.ratio)) {
    return override.ratio
  }
  return 1
}

export function effectiveItemMacros(item: MealItem, override?: PlannedItemOverride): Macros {
  const scale = itemScaleFactor(item, override)
  if (scale <= 0) return ZERO
  return {
    kcal: Math.round((item.kcal ?? 0) * scale),
    protein_g: r1((item.protein_g ?? 0) * scale),
    carbs_g: r1((item.carbs_g ?? 0) * scale),
    fat_g: r1((item.fat_g ?? 0) * scale),
    fiber_g: r1((item.fiber_g ?? 0) * scale),
    missing: isNum(item.kcal) ? 0 : 1,
  }
}

function addMacros(a: Macros, b: Macros): Macros {
  return {
    kcal: a.kcal + b.kcal,
    protein_g: r1(a.protein_g + b.protein_g),
    carbs_g: r1(a.carbs_g + b.carbs_g),
    fat_g: r1(a.fat_g + b.fat_g),
    fiber_g: r1(a.fiber_g + b.fiber_g),
    missing: a.missing + b.missing,
  }
}

function entryToMacros(e: CustomFoodEntry): Macros {
  return {
    kcal: e.kcal,
    protein_g: e.protein_g,
    carbs_g: e.carbs_g,
    fat_g: e.fat_g,
    fiber_g: e.fiber_g ?? 0,
    missing: 0,
  }
}

export function effectiveMealTotals(meal: MealWithItems, log?: Pick<MealLog, "status" | "notes"> | null): EffectiveMealResult {
  const planned = mealTotals(meal)
  if (!log) {
    return { macros: planned, planned, isModified: false, omittedCount: 0, editedCount: 0, swappedCount: 0, addedCount: 0, chosenGroupChanged: false }
  }
  if (log.status === "skipped") {
    return { macros: ZERO, planned, isModified: false, omittedCount: 0, editedCount: 0, swappedCount: 0, addedCount: 0, chosenGroupChanged: false }
  }

  const details = parseMealLogDetails(log.notes)

  if (log.status === "swapped") {
    if (details?.swappedItems && details.swappedItems.length > 0) {
      const macros = details.swappedItems.reduce((acc, it) => addMacros(acc, entryToMacros(it)), ZERO)
      return {
        macros,
        planned,
        isModified: true,
        omittedCount: 0,
        editedCount: 0,
        swappedCount: details.swappedItems.length,
        addedCount: 0,
        chosenGroupChanged: false,
      }
    }
    return { macros: planned, planned, isModified: false, omittedCount: 0, editedCount: 0, swappedCount: 0, addedCount: 0, chosenGroupChanged: false }
  }

  // status === "done"
  const s = mealStructure(meal)
  let macros: Macros = ZERO
  let omittedCount = 0
  let editedCount = 0
  let chosenGroupChanged = false

  for (const it of s.fixed) {
    const ov = details?.overrides?.[it.id]
    if (ov?.omitted) {
      omittedCount += 1
      continue
    }
    const factor = itemScaleFactor(it, ov)
    if (Math.abs(factor - 1) > 0.001) editedCount += 1
    macros = addMacros(macros, effectiveItemMacros(it, ov))
  }

  for (const g of s.groups) {
    const chosenId = details?.chosenOptions?.[g.group]
    const defaultOpt = g.options[0]
    const selected = g.options.find((o) => o.id === chosenId) ?? defaultOpt
    if (!selected) continue
    if (defaultOpt && selected.id !== defaultOpt.id) chosenGroupChanged = true
    const ov = details?.overrides?.[selected.id]
    if (ov?.omitted) {
      omittedCount += 1
      continue
    }
    const factor = itemScaleFactor(selected, ov)
    if (Math.abs(factor - 1) > 0.001) editedCount += 1
    macros = addMacros(macros, effectiveItemMacros(selected, ov))
  }

  const addedItems = details?.addedItems ?? []
  for (const extra of addedItems) {
    macros = addMacros(macros, entryToMacros(extra))
  }

  const isModified = omittedCount > 0 || editedCount > 0 || addedItems.length > 0 || chosenGroupChanged
  return {
    macros,
    planned,
    isModified,
    omittedCount,
    editedCount,
    swappedCount: 0,
    addedCount: addedItems.length,
    chosenGroupChanged,
  }
}

export function createCustomFoodEntryFromCatalog(food: CatalogFood, quantity: number, unit: string): CustomFoodEntry {
  const m = computeFoodMacros(food, quantity, unit)
  return {
    id: `${food.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    catalogId: food.id,
    name: food.name,
    quantity: r1(quantity),
    unit,
    grams: m.grams,
    kcal: m.kcal,
    protein_g: m.protein_g,
    carbs_g: m.carbs_g,
    fat_g: m.fat_g,
    fiber_g: m.fiber_g,
  }
}

export function summarizeMealModification(meal: MealWithItems, log?: Pick<MealLog, "status" | "notes"> | null): string | null {
  if (!log) return null
  const eff = effectiveMealTotals(meal, log)
  if (log.status === "swapped" && eff.swappedCount > 0) {
    return `${eff.swappedCount} ${eff.swappedCount === 1 ? "alimento sostituito" : "alimenti sostituiti"}`
  }
  if (!eff.isModified) return null
  const parts: string[] = []
  if (eff.editedCount > 0) parts.push(`${eff.editedCount} ${eff.editedCount === 1 ? "dose modificata" : "dosi modificate"}`)
  if (eff.omittedCount > 0) parts.push(`${eff.omittedCount} ${eff.omittedCount === 1 ? "omesso" : "omessi"}`)
  if (eff.addedCount > 0) parts.push(`+${eff.addedCount} extra`)
  if (eff.chosenGroupChanged) parts.push("opzione scelta")
  return parts.join(" · ") || null
}

export function formatEntryAmount(quantity: number, unit: string): string {
  const digits = Number.isInteger(quantity) ? 0 : 1
  return `${formatNumber(quantity, digits)} ${unit}`
}
