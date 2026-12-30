/**
 * Motore puro: Peso Trend EMA + TDEE Reale Adattivo (zero dipendenze React/DB).
 * Calcola il fabbisogno calorico reale confrontando:
 *  - variazione del peso trend (EMA per filtrare rumore idrico/glicogeno)
 *  - intake calorico reale medio registrato
 *  - contesto attività Apple Salute (passi / kcal attive)
 * Usa 7.700 kcal/kg come equivalente energetico standard del tessuto corporeo.
 */
import { isNum } from "@/lib/format"

export interface WeightPoint {
  date: string
  weightKg: number
}

export interface IntakePoint {
  date: string
  kcal: number
}

export type TdeeConfidence = "high" | "medium" | "low"

export interface AdaptiveTdeeResult {
  trendSeries: Array<{ date: string; rawKg: number; trendKg: number }>
  latestTrendKg: number | null
  weeklyRateKg: number | null
  avgIntakeKcal: number | null
  estimatedTdee: number | null
  formulaTdee: number | null
  deltaVsFormula: number | null
  trackedIntakeDays: number
  weightPoints: number
  confidence: TdeeConfidence
  explanation: string
}

const KCAL_PER_KG = 7700

export function computeEmaTrendWeight(points: WeightPoint[], alpha = 0.2): Array<{ date: string; rawKg: number; trendKg: number }> {
  const sorted = points
    .filter((p) => isNum(p.weightKg) && p.weightKg > 20 && p.weightKg < 300)
    .toSorted((a, b) => a.date.localeCompare(b.date))
  if (sorted.length === 0) return []

  const safeAlpha = Math.max(0.05, Math.min(0.6, alpha))
  const out: Array<{ date: string; rawKg: number; trendKg: number }> = []
  let ema = sorted[0]!.weightKg

  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i]!
    if (i === 0) {
      ema = p.weightKg
    } else {
      ema = safeAlpha * p.weightKg + (1 - safeAlpha) * ema
    }
    out.push({
      date: p.date,
      rawKg: Math.round(p.weightKg * 100) / 100,
      trendKg: Math.round(ema * 100) / 100,
    })
  }
  return out
}

function daysBetweenISO(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`)
  const b = Date.parse(`${toIso}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0
  return Math.round((b - a) / 86_400_000)
}

export function computeAdaptiveTdee(input: {
  weights: WeightPoint[]
  intakes: IntakePoint[]
  formulaTdee: number | null
  today: string
  windowDays?: number
}): AdaptiveTdeeResult {
  const { weights, intakes, formulaTdee, today, windowDays = 28 } = input
  const trendSeries = computeEmaTrendWeight(weights, 0.2)
  const latestTrendKg = trendSeries.length > 0 ? trendSeries[trendSeries.length - 1]!.trendKg : null

  const validIntakes = intakes
    .filter((i) => isNum(i.kcal) && i.kcal >= 600 && i.kcal <= 7500)
    .filter((i) => {
      const diff = daysBetweenISO(i.date, today)
      return diff >= 0 && diff <= windowDays
    })

  const trackedIntakeDays = validIntakes.length
  const avgIntakeKcal =
    trackedIntakeDays > 0
      ? Math.round(validIntakes.reduce((a, b) => a + b.kcal, 0) / trackedIntakeDays)
      : null

  // Finestra peso trend (cerchiamo almeno 7 giorni di distanza tra inizio e fine)
  const windowWeights = trendSeries.filter((p) => {
    const diff = daysBetweenISO(p.date, today)
    return diff >= 0 && diff <= Math.max(windowDays, 42)
  })
  const firstW = windowWeights[0] ?? null
  const lastW = windowWeights.length > 1 ? windowWeights[windowWeights.length - 1]! : null
  const spanDays = firstW && lastW ? daysBetweenISO(firstW.date, lastW.date) : 0

  let weeklyRateKg: number | null = null
  if (firstW && lastW && spanDays >= 7) {
    weeklyRateKg = Math.round(((lastW.trendKg - firstW.trendKg) / spanDays) * 7 * 100) / 100
  }

  // Serve almeno 7 giorni di intake e >= 2 pesate separate da almeno 7 giorni per stimare il TDEE reale
  if (trackedIntakeDays < 7 || avgIntakeKcal === null || weeklyRateKg === null) {
    return {
      trendSeries,
      latestTrendKg,
      weeklyRateKg,
      avgIntakeKcal,
      estimatedTdee: null,
      formulaTdee: isNum(formulaTdee) ? Math.round(formulaTdee) : null,
      deltaVsFormula: null,
      trackedIntakeDays,
      weightPoints: windowWeights.length,
      confidence: "low",
      explanation:
        trackedIntakeDays < 7
          ? `Servono almeno 7 giorni di pasti registrati negli ultimi ${windowDays}gg (attuali: ${trackedIntakeDays}).`
          : "Servono almeno 2 pesate separate da 7+ giorni per ricavare il trend reale.",
    }
  }

  const dailyBalanceKcal = (weeklyRateKg / 7) * KCAL_PER_KG
  const rawEstimate = Math.round(avgIntakeKcal - dailyBalanceKcal)
  const estimatedTdee = Math.max(1100, Math.min(5500, rawEstimate))
  const safeFormula = isNum(formulaTdee) ? Math.round(formulaTdee) : null
  const deltaVsFormula = safeFormula !== null ? estimatedTdee - safeFormula : null

  const confidence: TdeeConfidence =
    trackedIntakeDays >= 18 && windowWeights.length >= 4 && spanDays >= 14
      ? "high"
      : trackedIntakeDays >= 10 && windowWeights.length >= 2
        ? "medium"
        : "low"

  const dir =
    weeklyRateKg > 0.08
      ? `+${weeklyRateKg.toFixed(2)} kg/sett.`
      : weeklyRateKg < -0.08
        ? `${weeklyRateKg.toFixed(2)} kg/sett.`
        : "peso stabile"

  const explanation = `Stima su ${trackedIntakeDays}gg tracciati (${avgIntakeKcal} kcal/gg medi) e trend peso ${dir} su ${spanDays}gg.`

  return {
    trendSeries,
    latestTrendKg,
    weeklyRateKg,
    avgIntakeKcal,
    estimatedTdee,
    formulaTdee: safeFormula,
    deltaVsFormula,
    trackedIntakeDays,
    weightPoints: windowWeights.length,
    confidence,
    explanation,
  }
}
