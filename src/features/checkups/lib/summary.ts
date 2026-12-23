import { daysBetween, isNum, todayISO } from "@/lib/format"
import type { Checkup } from "@/types/domain"

export interface CheckupsHeaderSummary {
  totalCount: number
  latest: Checkup | null
  latestWeight: number | null
  weightDelta: number | null
  latestFatPct: number | null
  latestFatDate: string | null
  fatDelta: number | null
  daysSinceLatest: number | null
}

/**
 * Riassume la lista delle visite (in ordine cronologico crescente, come restituita da useCheckups)
 * per le card KPI in alto nella schermata Visite.
 */
export function summarizeCheckupsHeader(checkups: Checkup[], today = todayISO()): CheckupsHeaderSummary {
  if (checkups.length === 0) {
    return {
      totalCount: 0,
      latest: null,
      latestWeight: null,
      weightDelta: null,
      latestFatPct: null,
      latestFatDate: null,
      fatDelta: null,
      daysSinceLatest: null,
    }
  }

  // Ordina in sicurezza per data crescente in caso un chiamante passi un array non ordinato
  const ordered = [...checkups].sort((a, b) => a.checkup_date.localeCompare(b.checkup_date))
  const latest = ordered[ordered.length - 1] ?? null

  // Peso più recente e confronto con la visita precedente con peso
  let latestWeight: number | null = null
  let weightDelta: number | null = null
  for (let i = ordered.length - 1; i >= 0; i--) {
    const w = ordered[i]?.weight_kg
    if (isNum(w)) {
      if (latestWeight === null) {
        latestWeight = w
      } else {
        weightDelta = latestWeight - w
        break
      }
    }
  }

  // Massa grassa BIA più recente e confronto SOLO con lo stesso strumento (protocol_id)
  let latestFatPct: number | null = null
  let latestFatDate: string | null = null
  let latestFatProtocol: string | null = null
  let fatDelta: number | null = null
  for (let i = ordered.length - 1; i >= 0; i--) {
    const row = ordered[i]
    if (!row || !isNum(row.fat_mass_pct)) continue
    if (latestFatPct === null) {
      latestFatPct = row.fat_mass_pct
      latestFatDate = row.checkup_date
      latestFatProtocol = row.protocol_id
    } else if (row.protocol_id === latestFatProtocol) {
      fatDelta = latestFatPct - row.fat_mass_pct
      break
    } else {
      break
    }
  }

  const daysSinceLatest = latest ? Math.max(0, daysBetween(latest.checkup_date, today)) : null

  return {
    totalCount: ordered.length,
    latest,
    latestWeight,
    weightDelta,
    latestFatPct,
    latestFatDate,
    fatDelta,
    daysSinceLatest,
  }
}
