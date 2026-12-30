/**
 * Motore olistico deterministico "Vitruvian State 0–100".
 * Unifica i 5 pilastri giornalieri (Sonno & HRV, Fatica Muscolare, Nutrizione & Caffeina,
 * Mente & Stress, Carico Cognitivo / Studio) con re-weighting automatico se mancano dati
 * e breakdown causale trasparente (fattori positivi e negativi reali).
 * Funzioni pure: zero dipendenze React/DOM/Supabase, €0/mese.
 */
import type { HealthMetric, MetricSummary } from "@/features/health/engine/health"
import type { CognitiveDailyLoad, MentalDailyLog } from "@/features/mental/api/mental"
import { computeMuscleRecovery, sortMusclesByFatigue, type MuscleRecoveryMap } from "@/features/training/engine/muscle-fatigue"
import { MUSCLES } from "@/features/training/engine/catalog"
import type { Workout, WorkoutSummary } from "@/features/training/types"
import { isNum, shiftISO } from "@/lib/format"
import type { CalendarPeriod } from "@/types/domain"

export type VitruvianStateBand = "peak" | "solid" | "caution" | "recovery"
export type VitruvianPillarId = "sleep_hrv" | "muscle" | "nutrition" | "mental" | "cognitive"

export interface VitruvianPillarResult {
  id: VitruvianPillarId
  label: string
  baseWeight: number
  effectiveWeight: number
  score: number | null
  available: boolean
  summary: string
  status: "good" | "warn" | "low" | "missing"
}

export interface VitruvianDriver {
  pillar: VitruvianPillarId
  label: string
  detail: string
  impact: number
}

export interface VitruvianAction {
  label: string
  detail: string
  href: string
}

export interface VitruvianStateResult {
  score: number | null
  band: VitruvianStateBand | null
  bandLabel: string
  headline: string
  confidence: "high" | "medium" | "low"
  coverageCount: number
  totalPillars: number
  pillars: VitruvianPillarResult[]
  positiveDrivers: VitruvianDriver[]
  negativeDrivers: VitruvianDriver[]
  recommendedAction: VitruvianAction
}

export interface VitruvianStateInput {
  today: string
  health?: Record<HealthMetric, MetricSummary> | null
  workouts?: WorkoutSummary[]
  recentWorkouts?: Workout[]
  deloadPeriods?: CalendarPeriod[]
  precomputedRecovery?: MuscleRecoveryMap | null
  mealAdherencePct?: number | null
  mentalLogs?: MentalDailyLog[]
  cognitiveLogs?: CognitiveDailyLoad[]
}

const BAND_META: Record<VitruvianStateBand, { label: string; headline: string }> = {
  peak: { label: "Picco", headline: "Sistema allineato: ottimo margine per spingere." },
  solid: { label: "Solido", headline: "Buon equilibrio complessivo: segui il piano." },
  caution: { label: "Cautela", headline: "Alcuni pilastri chiedono margine: ascolta la fatica." },
  recovery: { label: "Recupero", headline: "Priorità al recupero: riduci intensità e proteggi il sonno." },
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const statusOf = (score: number | null): VitruvianPillarResult["status"] =>
  score === null ? "missing" : score >= 75 ? "good" : score >= 50 ? "warn" : "low"

function bandOf(score: number): VitruvianStateBand {
  if (score >= 82) return "peak"
  if (score >= 66) return "solid"
  if (score >= 48) return "caution"
  return "recovery"
}

export function computeVitruvianState(input: VitruvianStateInput): VitruvianStateResult {
  const {
    today,
    health = null,
    workouts = [],
    recentWorkouts = [],
    deloadPeriods = [],
    precomputedRecovery = null,
    mealAdherencePct = null,
    mentalLogs = [],
    cognitiveLogs = [],
  } = input

  const positive: VitruvianDriver[] = []
  const negative: VitruvianDriver[] = []

  // 1. Sonno & HRV (peso base 30)
  let sleepScore: number | null = null
  const sleepParts: string[] = []
  if (health) {
    const subScores: Array<{ val: number; weight: number }> = []
    // Attenzione: sleep_min.latest è già espresso in ore da summarizeHealth()
    const sleepH = health.sleep_min?.latest ?? null
    if (isNum(sleepH)) {
      const s = clamp(Math.round(50 + (sleepH - 5.5) * 25), 10, 100)
      subScores.push({ val: s, weight: 0.55 })
      sleepParts.push(`${sleepH.toFixed(1)} h`)
      if (sleepH >= 7.5) {
        positive.push({ pillar: "sleep_hrv", label: "Sonno pieno", detail: `${sleepH.toFixed(1)} h registrate`, impact: 12 })
      } else if (sleepH < 6.2) {
        negative.push({ pillar: "sleep_hrv", label: "Sonno corto", detail: `Solo ${sleepH.toFixed(1)} h`, impact: -16 })
      }
    }

    const hrvCur = health.hrv_ms?.latest ?? health.hrv_ms?.avg7 ?? null
    const hrvBase = health.hrv_ms?.avg28 ?? null
    if (isNum(hrvCur) && isNum(hrvBase) && hrvBase > 0) {
      const ratio = hrvCur / hrvBase
      const s = clamp(Math.round(75 + (ratio - 1) * 140), 15, 100)
      subScores.push({ val: s, weight: 0.3 })
      const diffPct = Math.round((ratio - 1) * 100)
      sleepParts.push(`HRV ${diffPct >= 0 ? "+" : ""}${diffPct}%`)
      if (ratio >= 1.05) {
        positive.push({ pillar: "sleep_hrv", label: "HRV sopra media", detail: `+${diffPct}% vs baseline 28gg`, impact: 10 })
      } else if (ratio < 0.86) {
        negative.push({ pillar: "sleep_hrv", label: "HRV in calo", detail: `${diffPct}% vs baseline 28gg`, impact: -14 })
      }
    }

    const rhrCur = health.resting_hr?.latest ?? null
    const rhrBase = health.resting_hr?.avg28 ?? null
    if (isNum(rhrCur) && isNum(rhrBase) && rhrBase > 0) {
      const delta = rhrCur - rhrBase
      const s = clamp(Math.round(78 - delta * 6), 20, 100)
      subScores.push({ val: s, weight: 0.15 })
      if (delta <= -3) {
        positive.push({ pillar: "sleep_hrv", label: "FC riposo bassa", detail: `${Math.round(rhrCur)} bpm (${delta.toFixed(0)})`, impact: 6 })
      } else if (delta >= 4) {
        negative.push({ pillar: "sleep_hrv", label: "FC riposo alta", detail: `+${delta.toFixed(0)} bpm vs media`, impact: -9 })
      }
    }

    if (subScores.length > 0) {
      const wSum = subScores.reduce((a, b) => a + b.weight, 0)
      sleepScore = Math.round(subScores.reduce((a, b) => a + b.val * b.weight, 0) / wSum)
    }
  }

  // 2. Fatica Muscolare & Palestra (peso base 25)
  let muscleScore: number | null = null
  let muscleSummary = "Nessuna seduta recente"
  const cutoff7 = shiftISO(today, -7)
  const hasRecentWorkouts = workouts.some((w) => w.workout_date >= cutoff7 && w.workout_date <= today)
  if (precomputedRecovery || hasRecentWorkouts) {
    const rec =
      precomputedRecovery ??
      computeMuscleRecovery({ workouts, recent: recentWorkouts, today, health, deloadPeriods })
    const sorted = sortMusclesByFatigue(rec)
    const trainedRecently = sorted.filter((m) => m.recentSets7d > 0)
    if (trainedRecently.length > 0) {
      const topFatigued = trainedRecently.slice(0, 4)
      const avgTop = topFatigued.reduce((a, b) => a + b.recoveryPct, 0) / topFatigued.length
      const overworkedCount = trainedRecently.filter((m) => m.status === "overworked").length
      muscleScore = clamp(Math.round(avgTop - overworkedCount * 6), 10, 100)
      const worst = trainedRecently[0]
      muscleSummary =
        worst && worst.recoveryPct < 60
          ? `${MUSCLES[worst.muscle]} ${worst.recoveryPct}%`
          : `Media recupero ${Math.round(avgTop)}%`
      if (muscleScore >= 82) {
        positive.push({ pillar: "muscle", label: "Muscoli freschi", detail: muscleSummary, impact: 9 })
      } else if (worst && worst.recoveryPct < 45) {
        negative.push({
          pillar: "muscle",
          label: "Fatica muscolare",
          detail: `${MUSCLES[worst.muscle]} al ${worst.recoveryPct}%`,
          impact: -14,
        })
      }
    } else {
      muscleScore = 90
      muscleSummary = "Nessuna fatica residua"
    }
  }

  // 3. Nutrizione & Caffeina (peso base 15)
  let nutritionScore: number | null = null
  const nutParts: string[] = []
  const recentMental = mentalLogs.find((l) => l.log_date === today || l.log_date === shiftISO(today, -1)) ?? null
  const caffeineMg = recentMental?.caffeine_mg ?? null
  {
    const subScores: Array<{ val: number; weight: number }> = []
    if (isNum(mealAdherencePct)) {
      const s = clamp(Math.round(mealAdherencePct), 15, 100)
      subScores.push({ val: s, weight: 0.75 })
      nutParts.push(`Aderenza ${Math.round(mealAdherencePct)}%`)
      if (mealAdherencePct >= 80) {
        positive.push({ pillar: "nutrition", label: "Aderenza solida", detail: `${Math.round(mealAdherencePct)}% sul piano`, impact: 8 })
      } else if (mealAdherencePct < 55) {
        negative.push({ pillar: "nutrition", label: "Aderenza bassa", detail: `${Math.round(mealAdherencePct)}% negli ultimi 14gg`, impact: -9 })
      }
    }
    if (isNum(caffeineMg)) {
      const s = caffeineMg <= 300 ? 90 : caffeineMg <= 400 ? 70 : 38
      subScores.push({ val: s, weight: 0.25 })
      nutParts.push(`Caffeina ${Math.round(caffeineMg)} mg`)
      if (caffeineMg > 400) {
        negative.push({ pillar: "nutrition", label: "Caffeina elevata", detail: `${Math.round(caffeineMg)} mg (>400 mg)`, impact: -10 })
      }
    }
    if (subScores.length > 0) {
      const wSum = subScores.reduce((a, b) => a + b.weight, 0)
      nutritionScore = Math.round(subScores.reduce((a, b) => a + b.val * b.weight, 0) / wSum)
    }
  }

  // 4. Mente & Stress (peso base 20)
  let mentalScore: number | null = null
  let mentalSummary = "Nessun check-in recente"
  const freshMental = mentalLogs.find((l) => l.log_date >= shiftISO(today, -2)) ?? null
  if (freshMental) {
    const parts: number[] = []
    if (isNum(freshMental.mood_score)) parts.push(clamp((freshMental.mood_score - 1) * 25, 10, 100))
    if (isNum(freshMental.energy_score)) parts.push(clamp((freshMental.energy_score - 1) * 25, 10, 100))
    if (isNum(freshMental.stress_score)) parts.push(clamp((5 - freshMental.stress_score) * 25, 10, 100))
    if (isNum(freshMental.anxiety_score)) parts.push(clamp((5 - freshMental.anxiety_score) * 25, 10, 100))
    if (parts.length > 0) {
      mentalScore = Math.round(parts.reduce((a, b) => a + b, 0) / parts.length)
      const tags: string[] = []
      if (isNum(freshMental.mood_score)) tags.push(`Umore ${freshMental.mood_score}/5`)
      if (isNum(freshMental.stress_score)) tags.push(`Stress ${freshMental.stress_score}/5`)
      mentalSummary = tags.join(" · ") || "Check-in registrato"
      if (isNum(freshMental.stress_score) && freshMental.stress_score >= 4) {
        negative.push({ pillar: "mental", label: "Stress alto", detail: `Livello ${freshMental.stress_score}/5`, impact: -13 })
      } else if (isNum(freshMental.mood_score) && freshMental.mood_score >= 4 && (freshMental.stress_score ?? 0) <= 2) {
        positive.push({ pillar: "mental", label: "Mente lucida", detail: mentalSummary, impact: 9 })
      }
    }
  }

  // 5. Carico Cognitivo / Studio (peso base 10)
  let cognitiveScore: number | null = null
  let cognitiveSummary = "Nessun dato studio"
  const cutoff2 = shiftISO(today, -1)
  const recentCog = cognitiveLogs.filter((c) => c.day >= cutoff2 && c.day <= today)
  if (recentCog.length > 0) {
    const avgMin = recentCog.reduce((a, b) => a + b.study_minutes, 0) / recentCog.length
    const maxExamPressure = recentCog.reduce((m, c) => Math.max(m, c.exam_pressure_index ?? 0), 0)
    const hours = avgMin / 60
    let s = 88
    if (hours > 7) s -= 26
    else if (hours > 5) s -= 12
    else if (hours > 3) s -= 4
    if (maxExamPressure >= 75) s -= 18
    else if (maxExamPressure >= 50) s -= 8
    cognitiveScore = clamp(Math.round(s), 20, 100)
    cognitiveSummary = `${hours.toFixed(1)} h/gg${maxExamPressure >= 50 ? ` · Pressione ${Math.round(maxExamPressure)}` : ""}`
    if (hours > 6 || maxExamPressure >= 75) {
      negative.push({ pillar: "cognitive", label: "Carico studio intenso", detail: cognitiveSummary, impact: -8 })
    } else if (hours <= 4 && maxExamPressure < 40) {
      positive.push({ pillar: "cognitive", label: "Carico mentale gestibile", detail: `${hours.toFixed(1)} h/gg`, impact: 5 })
    }
  }

  const rawPillars: Array<Omit<VitruvianPillarResult, "effectiveWeight" | "available" | "status">> = [
    { id: "sleep_hrv", label: "Sonno & HRV", baseWeight: 30, score: sleepScore, summary: sleepParts.join(" · ") || "Nessun dato Salute" },
    { id: "muscle", label: "Recupero muscolare", baseWeight: 25, score: muscleScore, summary: muscleSummary },
    { id: "mental", label: "Mente & stress", baseWeight: 20, score: mentalScore, summary: mentalSummary },
    { id: "nutrition", label: "Nutrizione & caffeina", baseWeight: 15, score: nutritionScore, summary: nutParts.join(" · ") || "Dati dieta non sufficienti" },
    { id: "cognitive", label: "Carico cognitivo", baseWeight: 10, score: cognitiveScore, summary: cognitiveSummary },
  ]

  const availablePillars = rawPillars.filter((p) => p.score !== null)
  const weightTotal = availablePillars.reduce((a, b) => a + b.baseWeight, 0)

  const pillars: VitruvianPillarResult[] = rawPillars.map((p) => ({
    ...p,
    available: p.score !== null,
    effectiveWeight: p.score !== null && weightTotal > 0 ? Math.round((p.baseWeight / weightTotal) * 100) : 0,
    status: statusOf(p.score),
  }))

  const coverageCount = availablePillars.length
  const confidence: VitruvianStateResult["confidence"] =
    coverageCount >= 4 ? "high" : coverageCount >= 2 ? "medium" : "low"

  const score =
    coverageCount > 0 && weightTotal > 0
      ? Math.round(availablePillars.reduce((a, b) => a + (b.score ?? 0) * b.baseWeight, 0) / weightTotal)
      : null

  const band = score !== null ? bandOf(score) : null
  const positiveDrivers = [...positive].sort((a, b) => b.impact - a.impact).slice(0, 3)
  const negativeDrivers = [...negative].sort((a, b) => a.impact - b.impact).slice(0, 3)

  const recommendedAction = pickRecommendedAction({ score, band, negativeDrivers, coverageCount })

  return {
    score,
    band,
    bandLabel: band ? BAND_META[band].label : "In attesa dati",
    headline: band ? BAND_META[band].headline : "Completa il check-in mentale o collega Apple Salute per il punteggio completo.",
    confidence,
    coverageCount,
    totalPillars: rawPillars.length,
    pillars,
    positiveDrivers,
    negativeDrivers,
    recommendedAction,
  }
}

function pickRecommendedAction(ctx: {
  score: number | null
  band: VitruvianStateBand | null
  negativeDrivers: VitruvianDriver[]
  coverageCount: number
}): VitruvianAction {
  if (ctx.coverageCount === 0 || ctx.score === null) {
    return {
      label: "Fai il check-in di 15s",
      detail: "Aggiungi umore, stress ed energia per attivare la lettura giornaliera.",
      href: "/mind",
    }
  }
  const topNeg = ctx.negativeDrivers[0]
  if (topNeg?.pillar === "mental" || topNeg?.pillar === "cognitive") {
    return {
      label: "Scarico mentale 3 min",
      detail: "Usa una respirazione guidata per abbassare la tensione prima del resto della giornata.",
      href: "/mind?tab=breath",
    }
  }
  if (topNeg?.pillar === "muscle" || ctx.band === "recovery") {
    return {
      label: "Controlla recupero muscolare",
      detail: "Valuta una seduta leggera o uno scarico opzionale in palestra.",
      href: "/training",
    }
  }
  if (topNeg?.pillar === "nutrition") {
    return {
      label: "Riallinea la dieta di oggi",
      detail: "Apri la checklist pasti e tieni sotto controllo la caffeina pomeridiana.",
      href: "/nutrition",
    }
  }
  if (ctx.band === "peak" || ctx.band === "solid") {
    return {
      label: "Inizia l'allenamento",
      detail: "Condizione favorevole: puoi procedere col piano regolare.",
      href: "/training?log=1",
    }
  }
  return {
    label: "Apri consigli mirati",
    detail: "Verifica i dettagli completi di sonno, fatica e nutrizione.",
    href: "/advice",
  }
}
