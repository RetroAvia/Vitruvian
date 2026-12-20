/**
 * Pure Mind-Body Readiness Engine.
 * Combines physiological recovery (sleep, HRV, RHR), mental wellness check-in
 * (mood, anxiety, rumination, clarity, stress), training fatigue, and cognitive
 * study load from ArachnoForge into one actionable daily score and policy.
 */

export type ReadinessBand = "peak" | "steady" | "caution" | "overload"

export interface MindBodyInput {
  sleepHours7d?: number | null
  sleepHoursToday?: number | null
  hrv7d?: number | null
  hrv28d?: number | null
  rhr7d?: number | null
  rhr28d?: number | null
  trainingFatigueIndex?: number | null
  mentalLog?: {
    mood_score: number | null
    anxiety_score: number | null
    rumination_score: number | null
    mental_clarity: number | null
    energy_score: number | null
    stress_score: number | null
    caffeine_mg: number | null
    dominant_state?: string | null
  } | null
  cognitiveLoad?: {
    study_minutes?: number | null
    next_exam_days?: number | null
    exam_pressure_index?: number | null
    recovery_day_active?: boolean | null
    rumination_events?: number | null
  } | null
}

export interface MindBodyReadiness {
  score: number
  band: ReadinessBand
  physicalScore: number
  mentalScore: number
  recommendedTrainingMode: "push" | "normal" | "reduced" | "deload"
  recommendedStudyCapPct: number
  signals: string[]
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

export function computeMindBodyReadiness(input: MindBodyInput): MindBodyReadiness {
  const signals: string[] = []

  // --- Physical component (0..100, baseline 75 when partial) ---
  let phys = 78
  const sleep = input.sleepHoursToday ?? input.sleepHours7d
  if (typeof sleep === "number" && Number.isFinite(sleep) && sleep > 0) {
    if (sleep >= 7.5) phys += 14
    else if (sleep >= 7.0) phys += 6
    else if (sleep >= 6.2) {
      phys -= 10
      signals.push(`Sonno sotto target (${sleep.toFixed(1)} h)`)
    } else {
      phys -= 24
      signals.push(`Deficit di sonno (${sleep.toFixed(1)} h)`)
    }
  }

  if (typeof input.hrv7d === "number" && typeof input.hrv28d === "number" && input.hrv28d > 0) {
    const ratio = input.hrv7d / input.hrv28d
    if (ratio >= 1.05) phys += 8
    else if (ratio < 0.85) {
      phys -= 18
      signals.push(`HRV in calo (-${Math.round((1 - ratio) * 100)}% vs baseline)`)
    } else if (ratio < 0.92) {
      phys -= 8
    }
  }

  if (typeof input.rhr7d === "number" && typeof input.rhr28d === "number") {
    const delta = input.rhr7d - input.rhr28d
    if (delta >= 5) {
      phys -= 14
      signals.push(`FC a riposo +${Math.round(delta)} bpm`)
    } else if (delta >= 3) {
      phys -= 6
    }
  }

  if (typeof input.trainingFatigueIndex === "number" && Number.isFinite(input.trainingFatigueIndex)) {
    if (input.trainingFatigueIndex >= 70) {
      phys -= 20
      signals.push(`Fatica allenamento elevata (${Math.round(input.trainingFatigueIndex)}/100)`)
    } else if (input.trainingFatigueIndex >= 50) {
      phys -= 10
    }
  }
  phys = clamp(Math.round(phys), 15, 100)

  // --- Mental component (0..100, baseline 75 when no check-in today) ---
  let ment = 75
  const m = input.mentalLog
  if (m) {
    const parts: number[] = []
    if (typeof m.mood_score === "number") parts.push((m.mood_score - 1) * 25)
    if (typeof m.mental_clarity === "number") parts.push((m.mental_clarity - 1) * 25)
    if (typeof m.energy_score === "number") parts.push((m.energy_score - 1) * 25)
    if (typeof m.anxiety_score === "number") parts.push((5 - m.anxiety_score) * 25)
    if (typeof m.rumination_score === "number") parts.push((5 - m.rumination_score) * 25)
    if (typeof m.stress_score === "number") parts.push((5 - m.stress_score) * 25)
    if (parts.length > 0) {
      ment = parts.reduce((a, b) => a + b, 0) / parts.length
    }
    if ((m.rumination_score ?? 0) >= 4) {
      ment -= 8
      signals.push(`Rimuginio elevato (${m.rumination_score}/5)`)
    }
    if ((m.anxiety_score ?? 0) >= 4) {
      ment -= 8
      signals.push(`Ansia elevata (${m.anxiety_score}/5)`)
    }
    if ((m.caffeine_mg ?? 0) >= 400) {
      ment -= 5
      signals.push(`Caffeina alta (${m.caffeine_mg} mg)`)
    }
  }

  const cog = input.cognitiveLoad
  if (cog) {
    if (cog.recovery_day_active) {
      ment -= 10
      signals.push("Recovery Day cognitivo attivo")
    } else if (typeof cog.next_exam_days === "number" && cog.next_exam_days >= 0 && cog.next_exam_days <= 7) {
      ment -= 6
      signals.push(`Pressione esame (fra ${cog.next_exam_days} gg)`)
    }
    if ((cog.rumination_events ?? 0) >= 3) {
      ment -= 6
      signals.push(`${cog.rumination_events} pensieri parcheggiati durante lo studio`)
    }
  }
  ment = clamp(Math.round(ment), 10, 100)

  const score = clamp(Math.round(phys * 0.5 + ment * 0.5), 10, 100)
  const band: ReadinessBand =
    score >= 80 ? "peak" : score >= 62 ? "steady" : score >= 45 ? "caution" : "overload"

  const highRumination = (m?.rumination_score ?? 0) >= 4 || (m?.anxiety_score ?? 0) >= 4
  let recommendedTrainingMode: MindBodyReadiness["recommendedTrainingMode"] = "normal"
  if (band === "overload" || (input.trainingFatigueIndex ?? 0) >= 75) recommendedTrainingMode = "deload"
  else if (band === "caution") recommendedTrainingMode = "reduced"
  else if (band === "peak" && !highRumination) recommendedTrainingMode = "push"

  let recommendedStudyCapPct = 0
  if (band === "overload") recommendedStudyCapPct = -35
  else if (band === "caution" && highRumination) recommendedStudyCapPct = -25
  else if (band === "caution") recommendedStudyCapPct = -15
  else if (highRumination) recommendedStudyCapPct = -20

  return {
    score,
    band,
    physicalScore: phys,
    mentalScore: ment,
    recommendedTrainingMode,
    recommendedStudyCapPct,
    signals,
  }
}
