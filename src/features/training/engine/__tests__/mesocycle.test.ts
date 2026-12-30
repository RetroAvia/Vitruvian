import { describe, expect, it } from "vitest"

import type { WorkoutSummary } from "../../types"
import { buildMesocycleWeeks, computeMesocycleProgress, computeMesocycleReport, type TrainingMesocycle } from "../mesocycle"

function w(id: string, date: string, volume: number, e1rm: number, rpe = 8, isDeload = false): WorkoutSummary {
  return {
    id,
    user_id: "u1",
    workout_date: date,
    plan_day_id: null,
    plan_id: null,
    title: "Upper",
    duration_min: 60,
    session_rpe: rpe,
    notes: null,
    source: "manual",
    total_sets: 12,
    total_volume: volume,
    summary: [{ c: "bench_press", n: "Panca piana bilanciere", sets: 4, vol: volume / 2, e1rm }],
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

const meso: TrainingMesocycle = {
  id: "m1",
  plan_id: null,
  name: "Ipertrofia Inverno",
  goal: "hypertrophy",
  weeks_total: 6,
  deload_week: 6,
  start_date: "2026-12-01",
  end_date: null,
  status: "active",
  notes: null,
}

describe("mesocycle engine", () => {
  it("builds accumulation -> intensification -> peak -> deload progression", () => {
    const weeks = buildMesocycleWeeks(6, 6, "hypertrophy")
    expect(weeks).toHaveLength(6)
    expect(weeks[0]?.phase).toBe("accumulation")
    expect(weeks[3]?.phase).toBe("intensification")
    expect(weeks[4]?.phase).toBe("peak")
    expect(weeks[5]?.isDeload).toBe(true)
    expect(weeks[5]?.phase).toBe("deload")
  })

  it("computes active progress accurately", () => {
    const workouts = [w("1", "2026-12-02", 4000, 100), w("2", "2026-12-05", 4200, 102), w("3", "2026-12-10", 4500, 104)]
    const prog = computeMesocycleProgress(meso, workouts, "2026-12-11", 3)
    expect(prog.currentWeek).toBe(2)
    expect(prog.sessionsDone).toBe(3)
    expect(prog.totalTonnageKg).toBe(12700)
    expect(prog.isFinished).toBe(false)
  })

  it("generates end-of-block report with e1RM delta and previous comparison", () => {
    const prev: TrainingMesocycle = {
      ...meso,
      id: "m0",
      name: "Blocco Base",
      start_date: "2026-10-15",
      end_date: "2026-11-25",
      status: "completed",
    }
    const workouts = [
      w("p1", "2026-10-20", 3000, 95),
      w("1", "2026-12-02", 4000, 100),
      w("2", "2026-12-15", 4500, 105),
      w("3", "2026-12-28", 5000, 108),
      w("4", "2027-01-08", 2500, 90, 6, true),
    ]
    const rep = computeMesocycleReport(meso, workouts, 3, prev)
    expect(rep.sessionsCount).toBe(4)
    expect(rep.totalTonnageKg).toBe(16000)
    expect(rep.topProgressions[0]?.deltaKg).toBe(8)
    expect(rep.vsPrevious?.prevName).toBe("Blocco Base")
    expect(rep.vsPrevious?.sessionsDelta).toBe(3)
  })
})
