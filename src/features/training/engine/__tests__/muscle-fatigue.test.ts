import { describe, expect, it } from "vitest"

import type { WorkoutSummary } from "../../types"
import { computeMuscleRecovery, evaluateSessionReadiness, sortMusclesByFatigue } from "../muscle-fatigue"

function makeWorkout(overrides: Partial<WorkoutSummary> & { id: string; workout_date: string }): WorkoutSummary {
  return {
    user_id: "u1",
    plan_day_id: null,
    plan_id: null,
    title: "Push",
    duration_min: 60,
    session_rpe: 8,
    notes: null,
    source: "manual",
    total_sets: 10,
    total_volume: 4000,
    summary: [],
    started_at: null,
    ended_at: null,
    activity_type: "traditional_strength_training",
    est_active_kcal: null,
    is_deload: false,
    apple_health_synced_at: null,
    created_at: `${overrides.workout_date}T12:00:00Z`,
    updated_at: `${overrides.workout_date}T12:00:00Z`,
    ...overrides,
  }
}

describe("muscle-fatigue engine", () => {
  it("returns 100% fresh for all muscles with no recent workouts", () => {
    const rec = computeMuscleRecovery({ workouts: [], today: "2026-12-30" })
    expect(rec.chest.recoveryPct).toBe(100)
    expect(rec.chest.status).toBe("fresh")
    expect(rec.quads.estimatedReadyHours).toBe(0)
  })

  it("fatigues primary more than secondary and recovers over time", () => {
    const w = makeWorkout({
      id: "w1",
      workout_date: "2026-12-30",
      ended_at: "2026-12-30T10:00:00Z",
      summary: [{ c: "bench_press", n: "Panca piana bilanciere", sets: 6, vol: 4800, e1rm: 100 }],
    })
    const freshAfter4h = computeMuscleRecovery({
      workouts: [w],
      today: "2026-12-30",
      nowIso: "2026-12-30T14:00:00Z",
    })
    expect(freshAfter4h.chest.recoveryPct).toBeLessThan(freshAfter4h.triceps.recoveryPct)
    expect(freshAfter4h.chest.recentSets72h).toBe(6)
    expect(freshAfter4h.triceps.recentSets72h).toBe(3)
    expect(freshAfter4h.chest.estimatedReadyHours).toBeGreaterThan(0)

    const later = computeMuscleRecovery({
      workouts: [w],
      today: "2027-01-02",
      nowIso: "2027-01-02T14:00:00Z",
    })
    expect(later.chest.recoveryPct).toBeGreaterThan(freshAfter4h.chest.recoveryPct)
    expect(later.chest.status).toBe("fresh")
  })

  it("significantly reduces fatigue contribution for deload workouts", () => {
    const base = makeWorkout({
      id: "w1",
      workout_date: "2026-12-30",
      ended_at: "2026-12-30T10:00:00Z",
      summary: [{ c: "squat", n: "Squat", sets: 6, vol: 5000, e1rm: 140 }],
    })
    const normal = computeMuscleRecovery({ workouts: [base], today: "2026-12-30", nowIso: "2026-12-30T16:00:00Z" })
    const deload = computeMuscleRecovery({
      workouts: [{ ...base, is_deload: true }],
      today: "2026-12-30",
      nowIso: "2026-12-30T16:00:00Z",
    })
    expect(deload.quads.recoveryPct).toBeGreaterThan(normal.quads.recoveryPct)
  })

  it("produces opt-in readiness advice without auto-overriding deload", () => {
    const w = makeWorkout({
      id: "w1",
      workout_date: "2026-12-30",
      ended_at: "2026-12-30T10:00:00Z",
      session_rpe: 9.5,
      summary: [{ c: "bench_press", n: "Panca piana bilanciere", sets: 8, vol: 6000, e1rm: 100 }],
    })
    const rec = computeMuscleRecovery({ workouts: [w], today: "2026-12-30", nowIso: "2026-12-30T12:00:00Z" })
    const advice = evaluateSessionReadiness({ targetMuscles: ["chest", "triceps"], recovery: rec })
    expect(advice.level).toBe("red")
    expect(advice.suggestedLoadDropPct).toBe(10)

    const sorted = sortMusclesByFatigue(rec)
    expect(sorted[0]?.muscle).toBe("chest")

    const deloadAdvice = evaluateSessionReadiness({ targetMuscles: ["chest"], recovery: rec, isDeload: true })
    expect(deloadAdvice.level).toBe("green")
    expect(deloadAdvice.suggestedLoadDropPct).toBeNull()
  })
})
