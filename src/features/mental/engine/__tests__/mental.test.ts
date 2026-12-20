import { describe, expect, it } from "vitest"

import { analyzeMindBodyCorrelations } from "../correlations"
import { REGULATION_PROTOCOLS } from "../protocols"
import { computeMindBodyReadiness } from "../readiness"

describe("mental/engine", () => {
  it("computes peak readiness when sleep, HRV, and mood are strong", () => {
    const res = computeMindBodyReadiness({
      sleepHoursToday: 8,
      hrv7d: 70,
      hrv28d: 65,
      rhr7d: 52,
      rhr28d: 53,
      trainingFatigueIndex: 20,
      mentalLog: {
        mood_score: 5,
        anxiety_score: 1,
        rumination_score: 1,
        mental_clarity: 5,
        energy_score: 5,
        stress_score: 1,
        caffeine_mg: 100,
      },
    })
    expect(res.band).toBe("peak")
    expect(res.score).toBeGreaterThanOrEqual(85)
    expect(res.recommendedTrainingMode).toBe("push")
    expect(res.recommendedStudyCapPct).toBe(0)
  })

  it("activates protective study cap and deload on high rumination + poor sleep", () => {
    const res = computeMindBodyReadiness({
      sleepHoursToday: 5.2,
      hrv7d: 42,
      hrv28d: 60,
      trainingFatigueIndex: 74,
      mentalLog: {
        mood_score: 2,
        anxiety_score: 4,
        rumination_score: 5,
        mental_clarity: 2,
        energy_score: 2,
        stress_score: 5,
        caffeine_mg: 450,
      },
      cognitiveLoad: {
        next_exam_days: 4,
        rumination_events: 4,
      },
    })
    expect(res.band).toBe("overload")
    expect(res.recommendedTrainingMode).toBe("deload")
    expect(res.recommendedStudyCapPct).toBe(-35)
    expect(res.signals.length).toBeGreaterThanOrEqual(4)
  })

  it("extracts sleep-rumination, movement-mood, and regulation-effect correlations", () => {
    const insights = analyzeMindBodyCorrelations({
      mentalLogs: [
        { log_date: "2026-12-01", mood_score: 2, anxiety_score: 4, rumination_score: 4, mental_clarity: 2, energy_score: 2, stress_score: 4, caffeine_mg: 350 },
        { log_date: "2026-12-02", mood_score: 2, anxiety_score: 4, rumination_score: 5, mental_clarity: 2, energy_score: 2, stress_score: 4, caffeine_mg: 320 },
        { log_date: "2026-12-03", mood_score: 4, anxiety_score: 2, rumination_score: 2, mental_clarity: 4, energy_score: 4, stress_score: 2, caffeine_mg: 100 },
        { log_date: "2026-12-04", mood_score: 5, anxiety_score: 1, rumination_score: 1, mental_clarity: 5, energy_score: 5, stress_score: 1, caffeine_mg: 80 },
      ],
      healthDays: [
        { day: "2026-12-01", sleep_min: 330, steps: 3000, hrv_ms: 45 },
        { day: "2026-12-02", sleep_min: 350, steps: 4000, hrv_ms: 44 },
        { day: "2026-12-03", sleep_min: 460, steps: 9500, hrv_ms: 65 },
        { day: "2026-12-04", sleep_min: 480, steps: 11000, hrv_ms: 68 },
      ],
      workoutsDates: new Set(["2026-12-03", "2026-12-04"]),
      sessions: [
        { anxiety_before: 4, anxiety_after: 2 },
        { anxiety_before: 5, anxiety_after: 3 },
      ],
    })
    expect(insights.some((i) => i.id === "sleep-rumination")).toBe(true)
    expect(insights.some((i) => i.id === "movement-mood")).toBe(true)
    expect(insights.some((i) => i.id === "caffeine-anxiety")).toBe(true)
    expect(insights.some((i) => i.id === "regulation-effect")).toBe(true)
  })

  it("ships complete breathing protocols with positive durations and guidance metadata", () => {
    expect(REGULATION_PROTOCOLS.length).toBeGreaterThanOrEqual(3)
    for (const p of REGULATION_PROTOCOLS) {
      expect(p.phases.length).toBeGreaterThanOrEqual(3)
      expect(p.whenToUse?.trim().length).toBeGreaterThan(10)
      expect(p.howItWorks?.trim().length).toBeGreaterThan(10)
      for (const ph of p.phases) expect(ph.seconds).toBeGreaterThan(0)
    }
  })

  it("falls back cleanly to 7-day average sleep when today's sleep is null", () => {
    const withAvg = computeMindBodyReadiness({
      sleepHoursToday: null,
      sleepHours7d: 5.8,
    })
    const neutral = computeMindBodyReadiness({
      sleepHoursToday: null,
      sleepHours7d: null,
    })
    expect(withAvg.physicalScore).toBeLessThan(neutral.physicalScore)
    expect(withAvg.signals.some((s) => s.includes("Deficit di sonno"))).toBe(true)
  })
})
