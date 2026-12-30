/**
 * Motore statistico puro di correlazioni personali N=1.
 * Calcola Pearson r e Spearman rho tra serie giornaliere allineate (lag-0 e lag-1)
 * con gate rigoroso:
 *  - minimo n >= 14 coppie osservate per validare qualsiasi relazione
 *  - soglia |r| >= 0.30 e p-value stimato <= 0.05
 *  - alta affidabilità solo se n >= 21 e |r| >= 0.40
 * Zero dipendenze esterne. Le associazioni non provano causalità.
 */
import { shiftISO } from "@/lib/format"

export type N1MetricKey =
  | "sleep_h"
  | "hrv_ms"
  | "steps"
  | "active_kcal"
  | "training_sets"
  | "mood"
  | "stress"
  | "energy"
  | "study_min"

export interface N1DailyPoint {
  date: string
  sleep_h?: number | null
  hrv_ms?: number | null
  steps?: number | null
  active_kcal?: number | null
  training_sets?: number | null
  mood?: number | null
  stress?: number | null
  energy?: number | null
  study_min?: number | null
}

export interface N1Correlation {
  id: string
  x: N1MetricKey
  y: N1MetricKey
  xLabel: string
  yLabel: string
  lag: 0 | 1
  n: number
  pearsonR: number
  spearmanRho: number
  pValueApprox: number
  confidence: "high" | "medium"
  direction: "positive" | "negative"
  summary: string
}

export interface N1InsufficientPair {
  xLabel: string
  yLabel: string
  lag: 0 | 1
  n: number
  needed: number
}

export interface N1AnalysisResult {
  correlations: N1Correlation[]
  insufficient: N1InsufficientPair[]
  disclaimer: string
}

export const N1_METRIC_LABELS: Record<N1MetricKey, string> = {
  sleep_h: "Sonno (h)",
  hrv_ms: "HRV (ms)",
  steps: "Passi",
  active_kcal: "Kcal attive",
  training_sets: "Serie palestra",
  mood: "Umore",
  stress: "Stress",
  energy: "Energia",
  study_min: "Studio (min)",
}

const CANDIDATE_PAIRS: Array<{ x: N1MetricKey; y: N1MetricKey; lag: 0 | 1 }> = [
  { x: "sleep_h", y: "energy", lag: 0 },
  { x: "sleep_h", y: "mood", lag: 0 },
  { x: "sleep_h", y: "stress", lag: 0 },
  { x: "sleep_h", y: "training_sets", lag: 0 },
  { x: "sleep_h", y: "hrv_ms", lag: 0 },
  { x: "hrv_ms", y: "stress", lag: 0 },
  { x: "hrv_ms", y: "energy", lag: 0 },
  { x: "steps", y: "sleep_h", lag: 0 },
  { x: "steps", y: "mood", lag: 0 },
  { x: "training_sets", y: "sleep_h", lag: 0 },
  { x: "training_sets", y: "stress", lag: 1 },
  { x: "study_min", y: "stress", lag: 0 },
  { x: "study_min", y: "sleep_h", lag: 0 },
  { x: "study_min", y: "energy", lag: 1 },
  { x: "stress", y: "sleep_h", lag: 0 },
  { x: "stress", y: "hrv_ms", lag: 1 },
  { x: "active_kcal", y: "sleep_h", lag: 0 },
]

export const N1_MIN_SAMPLE = 14
export const N1_HIGH_SAMPLE = 21

export function pearson(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length)
  if (n < 3) return null
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let num = 0
  let dx = 0
  let dy = 0
  for (let i = 0; i < n; i++) {
    const vx = xs[i]! - mx
    const vy = ys[i]! - my
    num += vx * vy
    dx += vx * vx
    dy += vy * vy
  }
  const den = Math.sqrt(dx * dy)
  if (den <= 1e-12) return null
  return num / den
}

function rankArray(values: number[]): number[] {
  const indexed = values.map((v, i) => ({ v, i })).toSorted((a, b) => a.v - b.v)
  const ranks = new Array<number>(values.length).fill(0)
  let i = 0
  while (i < indexed.length) {
    let j = i
    while (j + 1 < indexed.length && indexed[j + 1]!.v === indexed[i]!.v) j++
    const avgRank = (i + j) / 2 + 1
    for (let k = i; k <= j; k++) ranks[indexed[k]!.i] = avgRank
    i = j + 1
  }
  return ranks
}

export function spearman(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 3) return null
  return pearson(rankArray(xs), rankArray(ys))
}

/** Approximation two-tailed p-value from t = r * sqrt((n-2)/(1-r^2)) using normal erf tail. */
function erfcApprox(x: number): number {
  const z = Math.abs(x)
  const t = 1 / (1 + 0.5 * z)
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    )
  return x >= 0 ? ans : 2 - ans
}

export function approxCorrelationPValue(r: number, n: number): number {
  if (n <= 2) return 1
  const clamped = Math.max(-0.999999, Math.min(0.999999, r))
  const t = Math.abs(clamped) * Math.sqrt((n - 2) / (1 - clamped * clamped))
  // Correzione leggera per df finiti (n>=14)
  const df = n - 2
  const zEq = t * (1 - 1 / (4 * df))
  return Math.max(0, Math.min(1, erfcApprox(zEq / Math.SQRT2)))
}

export function analyzeN1Correlations(rows: N1DailyPoint[]): N1AnalysisResult {
  const byDate = new Map(rows.map((r) => [r.date, r]))
  const correlations: N1Correlation[] = []
  const insufficient: N1InsufficientPair[] = []

  for (const pair of CANDIDATE_PAIRS) {
    const xs: number[] = []
    const ys: number[] = []
    for (const row of rows) {
      const xv = row[pair.x]
      if (typeof xv !== "number" || !Number.isFinite(xv)) continue
      const targetRow = pair.lag === 0 ? row : byDate.get(shiftISO(row.date, 1))
      if (!targetRow) continue
      const yv = targetRow[pair.y]
      if (typeof yv !== "number" || !Number.isFinite(yv)) continue
      xs.push(xv)
      ys.push(yv)
    }

    const n = xs.length
    if (n < N1_MIN_SAMPLE) {
      if (n >= 4) {
        insufficient.push({
          xLabel: N1_METRIC_LABELS[pair.x],
          yLabel: N1_METRIC_LABELS[pair.y],
          lag: pair.lag,
          n,
          needed: N1_MIN_SAMPLE,
        })
      }
      continue
    }

    const r = pearson(xs, ys)
    const rho = spearman(xs, ys)
    if (r === null || rho === null) continue
    const strength = Math.max(Math.abs(r), Math.abs(rho))
    const pValue = approxCorrelationPValue(r, n)
    if (strength < 0.3 || pValue > 0.05) continue

    const confidence: "high" | "medium" = n >= N1_HIGH_SAMPLE && Math.abs(r) >= 0.4 ? "high" : "medium"
    const direction: "positive" | "negative" = r >= 0 ? "positive" : "negative"
    const lagLabel = pair.lag === 1 ? " il giorno successivo" : " nello stesso giorno"
    const dirPhrase = direction === "positive" ? "tende ad aumentare" : "tende a diminuire"

    correlations.push({
      id: `${pair.x}-${pair.y}-l${pair.lag}`,
      x: pair.x,
      y: pair.y,
      xLabel: N1_METRIC_LABELS[pair.x],
      yLabel: N1_METRIC_LABELS[pair.y],
      lag: pair.lag,
      n,
      pearsonR: Math.round(r * 100) / 100,
      spearmanRho: Math.round(rho * 100) / 100,
      pValueApprox: Math.round(pValue * 1000) / 1000,
      confidence,
      direction,
      summary: `Quando ${N1_METRIC_LABELS[pair.x].toLowerCase()} sale, ${N1_METRIC_LABELS[pair.y].toLowerCase()} ${dirPhrase}${lagLabel} (n=${n}, r=${r.toFixed(2)}).`,
    })
  }

  return {
    correlations: correlations.toSorted((a, b) => Math.abs(b.pearsonR) - Math.abs(a.pearsonR)).slice(0, 8),
    insufficient: insufficient.toSorted((a, b) => b.n - a.n).slice(0, 4),
    disclaimer: "Correlazioni statistiche personali osservate sui tuoi dati (N=1): descrivono associazioni, non dimostrano causalità.",
  }
}
