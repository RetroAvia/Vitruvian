/**
 * Motore deterministico di recupero e fatica muscolare per gruppo.
 * Calcola la % di recupero residuo (0–100%) usando:
 *  - serie allenanti effettive (1.0 primario, 0.5 secondario) degli ultimi 7 giorni
 *  - intensità della sessione (RPE sessione e flag scarico)
 *  - decadimento temporale calibrato sulla dimensione del muscolo (40–68 ore)
 *  - modificatore sistemico opzionale da sonno e HRV (Apple Salute)
 * Funzioni pure: zero side effect, zero API esterne.
 */
import type { HealthMetric, MetricSummary } from "@/features/health/engine/health"
import { isNum, shiftISO } from "@/lib/format"
import type { CalendarPeriod } from "@/types/domain"

import type { Workout, WorkoutSummary } from "../types"
import { resolveExercise } from "./analysis"
import { MUSCLE_KEYS, MUSCLES, type Muscle } from "./catalog"
import { isDeloadWorkout } from "./deload"

export type MuscleRecoveryStatus = "fresh" | "recovering" | "fatigued" | "overworked"

export interface MuscleRecoveryItem {
  muscle: Muscle
  recoveryPct: number
  status: MuscleRecoveryStatus
  recentSets72h: number
  recentSets7d: number
  lastTrainedDate: string | null
  hoursSinceLast: number | null
  /** Ore stimate per tornare almeno all'80% (pronto). 0 se già fresco. */
  estimatedReadyHours: number
  /** Finestra di recupero base del muscolo in ore. */
  recoveryWindowHours: number
}

export type MuscleRecoveryMap = Record<Muscle, MuscleRecoveryItem>

export interface SessionReadinessAdvice {
  level: "green" | "amber" | "red"
  headline: string
  detail: string
  suggestedLoadDropPct: number | null
  suggestedSetDelta: number | null
  fatiguedMuscles: Muscle[]
  systemicNote: string | null
}

/** Ore base necessarie per il pieno recupero di un carico standard (6 serie allenanti ~RPE 8). */
export const MUSCLE_RECOVERY_HOURS: Record<Muscle, number> = {
  // Grandi gruppi
  quads: 68,
  hamstrings: 68,
  glutes: 68,
  lats: 68,
  lower_back: 68,
  chest: 64,
  // Medi gruppi
  upper_back: 52,
  front_delts: 52,
  triceps: 52,
  biceps: 52,
  adductors: 52,
  // Piccoli gruppi
  side_delts: 40,
  rear_delts: 40,
  calves: 40,
  abs: 40,
  forearms: 40,
}

const DEFAULT_SETS_REF = 6

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function classifyRecovery(pct: number): MuscleRecoveryStatus {
  if (pct >= 80) return "fresh"
  if (pct >= 55) return "recovering"
  if (pct >= 30) return "fatigued"
  return "overworked"
}

function workoutTimestampMs(w: WorkoutSummary): number {
  if (w.ended_at) {
    const t = Date.parse(w.ended_at)
    if (Number.isFinite(t)) return t
  }
  if (w.started_at) {
    const t = Date.parse(w.started_at)
    if (Number.isFinite(t)) return t
  }
  // Default: mezzogiorno locale UTC-neutro per la data sessione
  return Date.parse(`${w.workout_date}T12:00:00Z`)
}

function referenceNowMs(today: string, nowIso?: string): number {
  if (nowIso) {
    const t = Date.parse(nowIso)
    if (Number.isFinite(t)) return t
  }
  return Date.parse(`${today}T20:00:00Z`)
}

function systemicModifier(health?: Record<HealthMetric, MetricSummary> | null): {
  factor: number
  note: string | null
} {
  if (!health) return { factor: 1, note: null }
  let factor = 1
  const notes: string[] = []

  const sleepHours = health.sleep_min?.latest ?? null
  if (isNum(sleepHours)) {
    if (sleepHours < 6) {
      factor += 0.14
      notes.push(`sonno basso (${sleepHours.toFixed(1)} h)`)
    } else if (sleepHours < 6.5) {
      factor += 0.08
      notes.push(`sonno corto (${sleepHours.toFixed(1)} h)`)
    } else if (sleepHours >= 7.5) {
      factor -= 0.05
    }
  }

  const hrvCur = health.hrv_ms?.avg7 ?? health.hrv_ms?.latest ?? null
  const hrvBase = health.hrv_ms?.avg28 ?? null
  if (isNum(hrvCur) && isNum(hrvBase) && hrvBase > 0) {
    const ratio = hrvCur / hrvBase
    if (ratio < 0.85) {
      factor += 0.1
      notes.push(`HRV −${Math.round((1 - ratio) * 100)}% vs baseline`)
    } else if (ratio < 0.92) {
      factor += 0.05
      notes.push(`HRV leggermente sotto media`)
    }
  }

  return {
    factor: clamp(factor, 0.9, 1.2),
    note: notes.length > 0 ? notes.join(" · ") : null,
  }
}

export function computeMuscleRecovery(input: {
  workouts: WorkoutSummary[]
  recent?: Workout[]
  today: string
  nowIso?: string
  health?: Record<HealthMetric, MetricSummary> | null
  deloadPeriods?: CalendarPeriod[]
}): MuscleRecoveryMap {
  const { workouts, recent = [], today, nowIso, health = null, deloadPeriods = [] } = input
  const cutoffDate = shiftISO(today, -7)
  const nowMs = referenceNowMs(today, nowIso)
  const recentById = new Map(recent.map((r) => [r.id, r]))
  const sys = systemicModifier(health)

  const fatigueAcc = Object.fromEntries(MUSCLE_KEYS.map((m) => [m, 0])) as Record<Muscle, number>
  const sets72h = Object.fromEntries(MUSCLE_KEYS.map((m) => [m, 0])) as Record<Muscle, number>
  const sets7d = Object.fromEntries(MUSCLE_KEYS.map((m) => [m, 0])) as Record<Muscle, number>
  const lastDate = Object.fromEntries(MUSCLE_KEYS.map((m) => [m, null as string | null])) as Record<Muscle, string | null>
  const lastHours = Object.fromEntries(MUSCLE_KEYS.map((m) => [m, null as number | null])) as Record<Muscle, number | null>

  const windowWorkouts = workouts.filter((w) => w.workout_date >= cutoffDate && w.workout_date <= today)

  for (const w of windowWorkouts) {
    const hoursAgo = Math.max(0.5, (nowMs - workoutTimestampMs(w)) / 3_600_000)
    if (hoursAgo > 7 * 24 + 12) continue

    const isDeload = isDeloadWorkout(w, deloadPeriods)
    const rpe = w.session_rpe
    const intensityMult = isDeload ? 0.45 : isNum(rpe) && rpe >= 9 ? 1.15 : isNum(rpe) && rpe <= 6.5 ? 0.8 : 1

    const detailed = recentById.get(w.id)
    const perMuscleSets = Object.fromEntries(MUSCLE_KEYS.map((m) => [m, 0])) as Record<Muscle, number>

    if (detailed && detailed.exercises.length > 0) {
      for (const ex of detailed.exercises) {
        const resolved = resolveExercise(ex.c, ex.n)
        if (resolved.pattern === "cardio") continue
        const workingSets = (ex.s ?? []).filter((s) => s[3] !== 1).length
        if (workingSets <= 0) continue
        if (resolved.primary) perMuscleSets[resolved.primary] += workingSets
        for (const sec of resolved.secondary) {
          if (sec !== resolved.primary) perMuscleSets[sec] += workingSets * 0.5
        }
      }
    } else {
      for (const s of w.summary) {
        const resolved = resolveExercise(s.c, s.n)
        if (resolved.pattern === "cardio") continue
        const workingSets = s.sets ?? 0
        if (workingSets <= 0) continue
        if (resolved.primary) perMuscleSets[resolved.primary] += workingSets
        for (const sec of resolved.secondary) {
          if (sec !== resolved.primary) perMuscleSets[sec] += workingSets * 0.5
        }
      }
    }

    for (const m of MUSCLE_KEYS) {
      const sets = perMuscleSets[m]
      if (sets <= 0) continue

      sets7d[m] += sets
      if (hoursAgo <= 72) sets72h[m] += sets
      if (!lastDate[m] || w.workout_date > lastDate[m]!) {
        lastDate[m] = w.workout_date
      }
      if (lastHours[m] === null || hoursAgo < lastHours[m]!) {
        lastHours[m] = hoursAgo
      }

      const baseWindow = MUSCLE_RECOVERY_HOURS[m] * sys.factor
      // Dose di fatica iniziale: 6 serie RPE 8 ≈ 60 punti di fatica, fino a 95 per sessioni molto pesanti
      const loadFactor = clamp(sets / DEFAULT_SETS_REF, 0.25, 1.85)
      const peakFatigue = 58 * loadFactor * intensityMult
      // Decadimento esponenziale calibrato: a `baseWindow` ore residua ~15% (85% recuperato)
      const decayRate = Math.log(1 / 0.15) / baseWindow
      const remaining = peakFatigue * Math.exp(-decayRate * hoursAgo)
      fatigueAcc[m] += remaining
    }
  }

  const out = {} as MuscleRecoveryMap
  for (const m of MUSCLE_KEYS) {
    const windowHours = Math.round(MUSCLE_RECOVERY_HOURS[m] * sys.factor)
    const fatigue = clamp(fatigueAcc[m], 0, 100)
    const recoveryPct = Math.round(clamp(100 - fatigue, 0, 100))
    const status = classifyRecovery(recoveryPct)

    let estimatedReadyHours = 0
    if (fatigue > 20) {
      const decayRate = Math.log(1 / 0.15) / windowHours
      estimatedReadyHours = Math.max(1, Math.ceil(Math.log(fatigue / 20) / decayRate))
    }

    out[m] = {
      muscle: m,
      recoveryPct,
      status,
      recentSets72h: Math.round(sets72h[m] * 10) / 10,
      recentSets7d: Math.round(sets7d[m] * 10) / 10,
      lastTrainedDate: lastDate[m],
      hoursSinceLast: lastHours[m] !== null ? Math.round(lastHours[m]!) : null,
      estimatedReadyHours,
      recoveryWindowHours: windowHours,
    }
  }

  return out
}

export function evaluateSessionReadiness(input: {
  targetMuscles: Muscle[]
  recovery: MuscleRecoveryMap
  health?: Record<HealthMetric, MetricSummary> | null
  isDeload?: boolean
}): SessionReadinessAdvice {
  const { targetMuscles, recovery, health = null, isDeload = false } = input
  if (isDeload) {
    return {
      level: "green",
      headline: "Scarico già attivo",
      detail: "Stai già eseguendo una seduta di scarico: i carichi ridotti non influiscono su 1RM e progressi.",
      suggestedLoadDropPct: null,
      suggestedSetDelta: null,
      fatiguedMuscles: [],
      systemicNote: null,
    }
  }

  const unique = Array.from(new Set(targetMuscles))
  const sys = systemicModifier(health)
  const overworked = unique.filter((m) => recovery[m].recoveryPct < 35)
  const fatigued = unique.filter((m) => recovery[m].recoveryPct < 55)
  const lowest = unique.length > 0 ? Math.min(...unique.map((m) => recovery[m].recoveryPct)) : 100

  if (overworked.length > 0 || (fatigued.length >= 2 && sys.factor > 1.05)) {
    const names = (overworked.length > 0 ? overworked : fatigued).slice(0, 3).map((m) => MUSCLES[m].toLowerCase()).join(", ")
    return {
      level: "red",
      headline: "Fatica alta sui muscoli target",
      detail: `${names} risultano sotto il ${lowest}% di recupero${sys.note ? ` · ${sys.note}` : ""}. Valuta una riduzione opzionale (decidi sempre tu).`,
      suggestedLoadDropPct: 10,
      suggestedSetDelta: -1,
      fatiguedMuscles: overworked.length > 0 ? overworked : fatigued,
      systemicNote: sys.note,
    }
  }

  if (fatigued.length > 0 || sys.factor >= 1.1) {
    const names = fatigued.slice(0, 3).map((m) => MUSCLES[m].toLowerCase()).join(", ")
    const detail =
      fatigued.length > 0
        ? `${names} sono ancora in recupero (${lowest}%)${sys.note ? ` · ${sys.note}` : ""}. Puoi ridurre leggermente il carico o mantenere il piano.`
        : `Recupero sistemico ridotto (${sys.note}). Puoi procedere con margine RIR +1 o ridurre del 5% se senti fatica.`
    return {
      level: "amber",
      headline: "Recupero parziale",
      detail,
      suggestedLoadDropPct: 5,
      suggestedSetDelta: null,
      fatiguedMuscles: fatigued,
      systemicNote: sys.note,
    }
  }

  return {
    level: "green",
    headline: "Pronto a spingere",
    detail: "Tutti i muscoli target sono ben recuperati.",
    suggestedLoadDropPct: null,
    suggestedSetDelta: null,
    fatiguedMuscles: [],
    systemicNote: sys.note,
  }
}

export function sortMusclesByFatigue(recovery: MuscleRecoveryMap): MuscleRecoveryItem[] {
  return [...MUSCLE_KEYS.map((m) => recovery[m])].sort((a, b) => a.recoveryPct - b.recoveryPct || b.recentSets72h - a.recentSets72h)
}
