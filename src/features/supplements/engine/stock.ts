/**
 * Motore puro di gestione scorte integratori (zero side effect).
 * Calcola giorni residui stimati e avvisi di esaurimento (<= 7 giorni).
 */
import type { Supplement } from "@/types/domain"

export interface SupplementStockEntry {
  servingsRemaining: number
  servingsPerPack?: number | null
  updatedAt: string
}

export type SupplementStockMap = Record<string, SupplementStockEntry>

export type StockStatus = "ok" | "low" | "empty" | "untracked"

export interface SupplementStockSummary {
  supplementId: string
  supplementName: string
  servingsRemaining: number
  servingsPerPack: number | null
  effectivePerDay: number
  daysRemaining: number | null
  status: StockStatus
  lowThresholdDays: number
}

export const LOW_STOCK_THRESHOLD_DAYS = 7

/** Stima consumo medio giornaliero reale di porzioni in base alla frequenza. */
export function estimatedServingsPerDay(s: Pick<Supplement, "servings_per_day" | "frequency" | "days_per_week">): number {
  const spd = Math.max(0.1, Number.isFinite(s.servings_per_day) ? s.servings_per_day : 1)
  switch (s.frequency) {
    case "daily":
    case "cycle":
      return spd
    case "training_days":
      return spd * ((s.days_per_week ?? 4) / 7)
    case "weekly":
      return spd * ((s.days_per_week ?? 1) / 7)
    case "as_needed":
      return 0
  }
}

export function evaluateSupplementStock(
  s: Pick<Supplement, "id" | "name" | "servings_per_day" | "frequency" | "days_per_week">,
  entry: SupplementStockEntry | undefined,
  lowThresholdDays = LOW_STOCK_THRESHOLD_DAYS,
): SupplementStockSummary {
  const effectivePerDay = estimatedServingsPerDay(s)
  if (!entry || !Number.isFinite(entry.servingsRemaining)) {
    return {
      supplementId: s.id,
      supplementName: s.name,
      servingsRemaining: 0,
      servingsPerPack: null,
      effectivePerDay,
      daysRemaining: null,
      status: "untracked",
      lowThresholdDays,
    }
  }
  const remaining = Math.max(0, Math.round(entry.servingsRemaining * 10) / 10)
  const daysRemaining = effectivePerDay > 0 ? Math.floor(remaining / effectivePerDay) : null

  let status: StockStatus = "ok"
  if (remaining <= 0) status = "empty"
  else if (daysRemaining !== null && daysRemaining <= lowThresholdDays) status = "low"
  else if (daysRemaining === null && remaining <= 3) status = "low"

  return {
    supplementId: s.id,
    supplementName: s.name,
    servingsRemaining: remaining,
    servingsPerPack: entry.servingsPerPack ?? null,
    effectivePerDay,
    daysRemaining,
    status,
    lowThresholdDays,
  }
}

export function computeLowStockAlerts(
  supplements: Supplement[],
  stockMap: SupplementStockMap,
  lowThresholdDays = LOW_STOCK_THRESHOLD_DAYS,
): SupplementStockSummary[] {
  return supplements
    .filter((s) => s.is_active)
    .map((s) => evaluateSupplementStock(s, stockMap[s.id], lowThresholdDays))
    .filter((item) => item.status === "low" || item.status === "empty")
    .sort((a, b) => (a.daysRemaining ?? -1) - (b.daysRemaining ?? -1) || a.servingsRemaining - b.servingsRemaining)
}

export function applyStockDelta(
  entry: SupplementStockEntry | undefined,
  deltaServings: number,
  nowIso = new Date().toISOString(),
): SupplementStockEntry {
  const cur = entry?.servingsRemaining ?? 0
  return {
    servingsRemaining: Math.max(0, Math.round((cur + deltaServings) * 10) / 10),
    servingsPerPack: entry?.servingsPerPack ?? null,
    updatedAt: nowIso,
  }
}
