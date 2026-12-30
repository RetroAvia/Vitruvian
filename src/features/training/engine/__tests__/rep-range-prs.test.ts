import { describe, expect, it } from "vitest"

import type { Workout, WorkoutSummary } from "../../types"
import { computeExerciseProMetrics } from "../rep-range-prs"

function makeSummary(id: string, date: string, top: [number, number], vol: number, e1rm: number, isDeload = false): WorkoutSummary {
  return {
    id,
    user_id: "u1",
    workout_date: date,
    plan_day_id: null,
    plan_id: null,
    title: "Push",
    duration_min: 50,
    session_rpe: 8,
    notes: null,
    source: "manual",
    total_sets: 4,
    total_volume: vol,
    summary: [{ c: "bench_press", n: "Panca piana bilanciere", sets: 4, vol, e1rm, top }],
    started_at: null,
    ended_at: null,
    activity_type: "traditional_strength_training",
    est_active_kcal: null,
    is_deload: isDeload,
    apple_health_synced_at: null,
    created_at: `${date}T12:00:00Z`,
    updated_at: `${date}T12:00:00Z`,
  }
}

describe("rep-range-prs engine", () => {
  it("extracts rep-bucket PRs from both summaries and detailed recent workouts", () => {
    const s1 = makeSummary("w1", "2026-11-01", [100, 5], 2000, 116.7)
    const s2 = makeSummary("w2", "2026-12-01", [110, 3], 1800, 121)
    const s3 = makeSummary("w3", "2026-12-10", [85, 10], 2400, 113.3)
    const recent: Workout[] = [
      {
        ...s3,
        exercises: [
          {
            c: "bench_press",
            n: "Panca piana bilanciere",
            s: [
              [8, 60, null, 1], // warmup ignored
              [10, 85, 8, 0],
              [8, 92.5, 9, 0],
            ],
          },
        ],
      },
    ]

    const metrics = computeExerciseProMetrics({ code: "bench_press", workouts: [s1, s2, s3], recent })
    expect(metrics.repPrs[3]?.weight).toBe(110)
    expect(metrics.repPrs[5]?.weight).toBe(100)
    expect(metrics.repPrs[8]?.weight).toBe(92.5)
    expect(metrics.repPrs[10]?.weight).toBe(85)
    expect(metrics.repPrs[1]).toBeNull()
    expect(metrics.series).toHaveLength(3)
    expect(metrics.series[0]?.date).toBe("2026-11-01")
    expect(metrics.series[2]?.volumeKg).toBe(2400)
  })

  it("ignores deload workouts for PR buckets", () => {
    const s1 = makeSummary("w1", "2026-12-01", [120, 1], 1000, 120, true)
    const metrics = computeExerciseProMetrics({ code: "bench_press", workouts: [s1] })
    expect(metrics.repPrs[1]).toBeNull()
  })
})
