/**
 * Helper per la sincronizzazione verso Apple Fitness (Comandi Rapidi iOS):
 *  - Deduce il tipo di attività Apple Salute dagli esercizi della sessione
 *  - Stima le calorie attive (MET × peso × ore scalato su RPE)
 *  - Costruisce il deep-link shortcuts:// per il salvataggio in 1 tap su iPhone
 */
import { isNum } from "@/lib/format"

import { resolveExercise } from "./analysis"

export type AppleActivityType =
  | "traditional_strength_training"
  | "functional_strength_training"
  | "running"
  | "cycling"
  | "walking"
  | "high_intensity_interval_training"

export const APPLE_ACTIVITY_LABELS: Record<AppleActivityType, string> = {
  traditional_strength_training: "Allenamento della forza tradizionale",
  functional_strength_training: "Allenamento funzionale",
  running: "Corsa",
  cycling: "Bici",
  walking: "Camminata",
  high_intensity_interval_training: "HIIT",
}

const MET_BY_ACTIVITY: Record<AppleActivityType, number> = {
  traditional_strength_training: 5.0,
  functional_strength_training: 5.5,
  running: 8.8,
  cycling: 7.2,
  walking: 3.8,
  high_intensity_interval_training: 8.0,
}

export function inferActivityType(
  exercises: Array<{ code: string; name: string; sets: Array<{ type?: string; duration_min?: number | null }> }>,
  title = "",
): AppleActivityType {
  if (!exercises.length) {
    const t = title.toLowerCase()
    if (/corsa|running/.test(t)) return "running"
    if (/bici|cyclette|spinning/.test(t)) return "cycling"
    if (/cammin/.test(t)) return "walking"
    if (/hiit|circuit/.test(t)) return "high_intensity_interval_training"
    return "traditional_strength_training"
  }

  let cardioCount = 0
  let running = 0
  let cycling = 0
  let walking = 0
  let hiit = 0

  for (const e of exercises) {
    const r = resolveExercise(e.code, e.name)
    if (r.pattern === "cardio") {
      cardioCount++
      if (r.code === "running") running++
      else if (r.code === "cycling" || r.code === "air_bike") cycling++
      else if (r.code === "walking" || r.code === "incline_walk") walking++
      else if (r.code === "hiit" || r.code === "burpees" || r.code === "battle_ropes") hiit++
    }
  }

  if (cardioCount === exercises.length) {
    if (running > 0) return "running"
    if (cycling > 0) return "cycling"
    if (walking > 0) return "walking"
    if (hiit > 0) return "high_intensity_interval_training"
    return "high_intensity_interval_training"
  }
  if (/hiit|circuit|metcon/i.test(title)) return "high_intensity_interval_training"
  if (/funzional|kettlebell|full body/i.test(title) && cardioCount > 0) return "functional_strength_training"
  return "traditional_strength_training"
}

export function estimateActiveKcal(opts: {
  durationMin: number | null | undefined
  weightKg?: number | null
  sessionRpe?: number | null
  activityType: AppleActivityType
}): number | null {
  const min = opts.durationMin
  if (!isNum(min) || min <= 0) return null
  const kg = isNum(opts.weightKg) && opts.weightKg > 30 ? opts.weightKg : 68
  const baseMet = MET_BY_ACTIVITY[opts.activityType] ?? 5.0
  // Scala leggermente la stima in base alla fatica percepita (RPE 5–10)
  const rpeFactor = isNum(opts.sessionRpe) ? Math.max(0.8, Math.min(1.25, 0.72 + opts.sessionRpe * 0.04)) : 1
  const kcal = Math.round(baseMet * rpeFactor * kg * (min / 60))
  return Math.max(10, Math.min(kcal, 3500))
}

export interface ShortcutWorkoutInput {
  id: string
  title: string
  startedAt: string
  endedAt: string
  durationMin: number
  activityType: AppleActivityType
  appleActivity: string
  activeKcal: number | null
}

/** Deep-link per eseguire il Comando Rapido "Vitruvian Fitness" su iPhone in 1 tocco. */
export function buildAppleFitnessShortcutUrl(workout: ShortcutWorkoutInput): string {
  const text = JSON.stringify(workout)
  return `shortcuts://run-shortcut?name=${encodeURIComponent("Vitruvian Fitness")}&input=text&text=${encodeURIComponent(text)}`
}
