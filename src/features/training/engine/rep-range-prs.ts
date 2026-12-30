/**
 * Metriche avanzate per esercizio: PR per fascia di ripetizioni (1/3/5/8/10/12RM)
 * e serie temporale volume vs forza (e1RM) per il grafico duale.
 * Funzioni pure: zero side effect.
 */
import { isNum } from "@/lib/format"

import type { Workout, WorkoutSummary } from "../types"
import { e1rm, resolveExercise } from "./analysis"

export const REP_BUCKETS = [1, 3, 5, 8, 10, 12] as const
export type RepBucket = (typeof REP_BUCKETS)[number]

export interface RepBucketPR {
  bucket: RepBucket
  weight: number
  reps: number
  date: string
  e1rm: number
}

export interface ExerciseVolumeStrengthPoint {
  date: string
  e1rm: number | null
  volumeKg: number
  sets: number
  topWeight: number | null
  topReps: number | null
}

export interface ExerciseProMetrics {
  repPrs: Record<RepBucket, RepBucketPR | null>
  series: ExerciseVolumeStrengthPoint[]
}

function matchBucket(reps: number): RepBucket | null {
  if (!Number.isFinite(reps) || reps < 1) return null
  if (reps <= 2) return 1
  if (reps <= 4) return 3
  if (reps <= 6) return 5
  if (reps <= 9) return 8
  if (reps <= 11) return 10
  return 12
}

function updateBucket(map: Record<RepBucket, RepBucketPR | null>, weight: number, reps: number, date: string) {
  if (!isNum(weight) || weight <= 0 || !isNum(reps) || reps <= 0) return
  const bucket = matchBucket(reps)
  if (!bucket) return
  const est = e1rm(weight, reps) ?? weight
  const cur = map[bucket]
  const better = !cur || weight > cur.weight + 0.01 || (Math.abs(weight - cur.weight) <= 0.01 && reps > cur.reps)
  if (better) {
    map[bucket] = {
      bucket,
      weight: Math.round(weight * 10) / 10,
      reps: Math.round(reps),
      date,
      e1rm: Math.round(est * 10) / 10,
    }
  }
}

export function computeExerciseProMetrics(input: {
  code: string
  workouts: WorkoutSummary[]
  recent?: Workout[]
}): ExerciseProMetrics {
  const { code, workouts, recent = [] } = input
  const targetCode = resolveExercise(code, code).code

  const repPrs: Record<RepBucket, RepBucketPR | null> = {
    1: null,
    3: null,
    5: null,
    8: null,
    10: null,
    12: null,
  }

  const byDate = new Map<string, ExerciseVolumeStrengthPoint>()

  // 1. Serie dettagliate recenti (massima precisione per ogni RepBucket)
  for (const w of recent) {
    if (w.is_deload) continue
    for (const ex of w.exercises) {
      if (resolveExercise(ex.c, ex.n).code !== targetCode) continue
      for (const s of ex.s ?? []) {
        if (s[3] === 1) continue // ignora riscaldamento
        const [reps, kg] = s
        if (isNum(kg) && kg > 0 && reps > 0) {
          updateBucket(repPrs, kg, reps, w.workout_date)
        }
      }
    }
  }

  // 2. Tutto lo storico dai riepiloghi (copre anni senza scaricare tutte le serie)
  const chronological = [...workouts].sort((a, b) => a.workout_date.localeCompare(b.workout_date))
  for (const w of chronological) {
    const matches = w.summary.filter((s) => resolveExercise(s.c, s.n).code === targetCode)
    if (matches.length === 0) continue

    let vol = 0
    let sets = 0
    let bestE1rm: number | null = null
    let topW: number | null = null
    let topR: number | null = null

    for (const s of matches) {
      vol += Number(s.vol) || 0
      sets += Number(s.sets) || 0
      if (isNum(s.e1rm) && (bestE1rm === null || s.e1rm > bestE1rm)) {
        bestE1rm = s.e1rm
      }
      if (s.top && isNum(s.top[0]) && isNum(s.top[1])) {
        if (!w.is_deload) updateBucket(repPrs, s.top[0], s.top[1], w.workout_date)
        if (topW === null || s.top[0] > topW) {
          topW = s.top[0]
          topR = s.top[1]
        }
      }
    }

    const existing = byDate.get(w.workout_date)
    if (existing) {
      existing.volumeKg += Math.round(vol)
      existing.sets += sets
      if (isNum(bestE1rm) && (existing.e1rm === null || bestE1rm > existing.e1rm)) {
        existing.e1rm = Math.round(bestE1rm * 10) / 10
      }
      if (isNum(topW) && (existing.topWeight === null || topW > existing.topWeight)) {
        existing.topWeight = topW
        existing.topReps = topR
      }
    } else {
      byDate.set(w.workout_date, {
        date: w.workout_date,
        e1rm: isNum(bestE1rm) ? Math.round(bestE1rm * 10) / 10 : null,
        volumeKg: Math.round(vol),
        sets,
        topWeight: topW,
        topReps: topR,
      })
    }
  }

  const series = Array.from(byDate.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-32)

  return { repPrs, series }
}
