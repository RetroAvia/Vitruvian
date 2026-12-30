import { describe, expect, it } from "vitest"

import type { CalendarPeriod, WellbeingCheckin } from "@/types/domain"

import type { Workout, WorkoutSummary } from "../../types"
import { bestSetInPlan, exerciseProgress, lastPerformanceInPlan, streakWeeks } from "../analysis"
import { DELOAD_NOTE_TAG, deloadWeight, evaluateDeloadNeed, isDeloadWorkout, stripDeloadTag } from "../deload"
import { resolveRepsOnCheck, suggestedRepsPlaceholder } from "../techniques"

const mkPeriod = (over: Partial<CalendarPeriod> = {}): CalendarPeriod => ({
  id: "per-1",
  user_id: "u1",
  label: "Settimana di scarico",
  kind: "deload",
  start_date: "2026-11-16",
  end_date: "2026-11-22",
  pause_streaks: true,
  calorie_mode: "maintenance",
  training_mode: "deload",
  notes: "[preset:standard]",
  created_at: "",
  updated_at: "",
  ...over,
})

const mkWorkout = (
  id: string,
  date: string,
  sets: NonNullable<Workout["exercises"][number]["s"]>,
  opts: Partial<Workout> = {},
): Workout => {
  const working = sets.filter((s) => s[3] !== 1)
  const top = working.reduce<[number, number] | undefined>((best, s) => {
    const kg = s[1] ?? 0
    const reps = s[0] ?? 0
    if (!best) return [kg, reps]
    const eBest = best[0] * (1 + Math.min(best[1], 12) / 30)
    const eCur = kg * (1 + Math.min(reps, 12) / 30)
    return eCur > eBest ? [kg, reps] : best
  }, undefined)
  const e1rm = top ? Math.round(top[0] * (1 + Math.min(top[1], 12) / 30) * 10) / 10 : undefined
  const vol = working.reduce((sum, s) => sum + (s[1] ?? 0) * s[0], 0)
  return {
    id,
    user_id: "u1",
    workout_date: date,
    plan_day_id: "day-1",
    plan_id: "plan-1",
    title: "Push A",
    duration_min: 55,
    session_rpe: 8,
    notes: null,
    source: "manual",
    total_sets: working.length,
    total_volume: vol,
    started_at: null,
    ended_at: null,
    activity_type: "traditional_strength_training",
    est_active_kcal: null,
    apple_health_synced_at: null,
    is_deload: false,
    created_at: "",
    updated_at: "",
    exercises: [{ c: "bench_press", n: "Panca piana", s: sets }],
    summary: [
      {
        c: "bench_press",
        n: "Panca piana",
        sets: working.length,
        reps: working.reduce((n, s) => n + s[0], 0),
        vol,
        e1rm,
        top,
        maxr: Math.max(0, ...working.map((s) => s[0])),
      },
    ],
    ...opts,
  }
}

describe("settimana di scarico (deload) e protezione progressi", () => {
  it("riconosce lo scarico da flag DB, periodo calendario o tag [SCARICO] e pulisce le note", () => {
    const period = mkPeriod({ start_date: "2026-11-16", end_date: "2026-11-22" })
    const wFlag = mkWorkout("w1", "2026-11-10", [[8, 60, 6, 0]], { is_deload: true })
    const wPeriod = mkWorkout("w2", "2026-11-18", [[8, 60, 6, 0]])
    const wTag = mkWorkout("w3", "2026-11-25", [[8, 60, 6, 0]], { notes: `${DELOAD_NOTE_TAG} Gomito leggero` })
    const wNormal = mkWorkout("w4", "2026-11-28", [[8, 80, 8, 0]])

    expect(isDeloadWorkout(wFlag, [])).toBe(true)
    expect(isDeloadWorkout(wPeriod, [period])).toBe(true)
    expect(isDeloadWorkout(wTag, [])).toBe(true)
    expect(isDeloadWorkout(wNormal, [period])).toBe(false)
    expect(stripDeloadTag(`${DELOAD_NOTE_TAG} [preset:standard] Gomito leggero`)).toBe("Gomito leggero")
    expect(deloadWeight(80, "standard", "Panca piana")).toBe(67.5)
  })

  it("esclude le sessioni di scarico da exerciseProgress, lastPerformanceInPlan e bestSetInPlan", () => {
    const period = mkPeriod({ start_date: "2026-11-16", end_date: "2026-11-22" })
    const w1 = mkWorkout("w1", "2026-11-02", [
      [10, 70, 7.5, 0],
      [8, 80, 8.5, 0],
      [8, 75, 8.5, 0],
    ])
    const w2 = mkWorkout("w2", "2026-11-09", [
      [10, 72.5, 7.5, 0],
      [8, 82.5, 8.5, 0],
      [8, 77.5, 8.5, 0],
    ])
    const wDeload = mkWorkout("w3", "2026-11-18", [
      [8, 65, 6, 0],
      [8, 65, 6, 0],
    ])
    const list = [wDeload, w2, w1]

    // I progressi NON vedono il calo del 18 novembre
    const prog = exerciseProgress(list, "2026-11-25", { deloadPeriods: [period] })
    expect(prog).toHaveLength(1)
    expect(prog[0]!.sessions).toBe(2)
    expect(prog[0]!.last.date).toBe("2026-11-09")
    expect(prog[0]!.last.best.weight).toBe(82.5)
    expect(prog[0]!.status).not.toBe("regress")

    // Al rientro dopo lo scarico, i carichi precompilati tornano a quelli reali pre-scarico
    const last = lastPerformanceInPlan("bench_press", list, list as WorkoutSummary[], {
      planId: "plan-1",
      planDayId: "day-1",
      planDayIds: new Set(["day-1"]),
      deloadPeriods: [period],
    })
    expect(last?.date).toBe("2026-11-09")
    expect(last?.sets.map((s) => s[1])).toEqual([72.5, 82.5, 77.5])

    // bestSetInPlan restituisce esattamente la serie migliore (Serie 2 · 82.5 × 8) + tutte le serie della seduta
    const best = bestSetInPlan("bench_press", list, list as WorkoutSummary[], {
      planId: "plan-1",
      planDayIds: new Set(["day-1"]),
      deloadPeriods: [period],
    })
    expect(best?.weight).toBe(82.5)
    expect(best?.reps).toBe(8)
    expect(best?.setNumber).toBe(2)
    expect(best?.sessionSets).toHaveLength(3)
  })

  it("protegge la streak settimanale durante una settimana di scarico", () => {
    const period = mkPeriod({ start_date: "2026-11-09", end_date: "2026-11-15" })
    const ws: WorkoutSummary[] = [
      mkWorkout("w1", "2026-10-27", [[8, 80, 8, 0]]),
      mkWorkout("w2", "2026-10-29", [[8, 80, 8, 0]]),
      mkWorkout("w3", "2026-10-31", [[8, 80, 8, 0]]),
      mkWorkout("w4", "2026-11-03", [[8, 80, 8, 0]]),
      mkWorkout("w5", "2026-11-05", [[8, 80, 8, 0]]),
      mkWorkout("w6", "2026-11-07", [[8, 80, 8, 0]]),
      // Settimana 09-15 Nov: solo 1 sessione leggera in scarico
      mkWorkout("w7", "2026-11-11", [[8, 60, 6, 0]]),
      mkWorkout("w8", "2026-11-17", [[8, 80, 8, 0]]),
      mkWorkout("w9", "2026-11-19", [[8, 80, 8, 0]]),
      mkWorkout("w10", "2026-11-21", [[8, 80, 8, 0]]),
    ]
    expect(streakWeeks(ws, "2026-11-22", 3, [period])).toBe(4)
  })

  it("valuta automaticamente la necessità di scarico in base a fatica, RPE, cali e recupero", () => {
    const fresh = evaluateDeloadNeed({
      today: "2026-11-20",
      workouts: [mkWorkout("w1", "2026-11-18", [[8, 80, 7.5, 0]], { session_rpe: 7.5 })],
    })
    expect(fresh.level).toBe("fresh")
    expect(fresh.score).toBeLessThan(35)

    // 6 settimane di accumulo + RPE alto + 2 esercizi in calo + sonno scarso -> almeno recommended
    const heavyWorkouts: Workout[] = []
    for (let w = 0; w < 6; w++) {
      const baseDay = 1 + w * 7
      const dateStr = `2026-10-${String(baseDay).padStart(2, "0")}`
      // Usa date valide tra ottobre e novembre
      const dt = new Date(Date.UTC(2026, 9, 1 + w * 7)).toISOString().slice(0, 10)
      const dt2 = new Date(Date.UTC(2026, 9, 3 + w * 7)).toISOString().slice(0, 10)
      void dateStr
      heavyWorkouts.push(mkWorkout(`a-${w}`, dt, [[8, 80, 9, 0]], { session_rpe: w >= 4 ? 9.2 : 8.2 }))
      heavyWorkouts.push(mkWorkout(`b-${w}`, dt2, [[8, 80, 9, 0]], { session_rpe: w >= 4 ? 9.1 : 8.3 }))
    }
    const today = "2026-11-14"
    const checkin: WellbeingCheckin = {
      id: "ck1",
      user_id: "u1",
      checkin_date: "2026-11-12",
      diet_score: 4,
      training_score: 2,
      energy_score: 2,
      stress_score: 4,
      sleep_score: 2,
      mood_trend: "tough",
      context_tags: [],
      notes: null,
      created_at: "",
      updated_at: "",
    }
    const need = evaluateDeloadNeed({
      today,
      workouts: heavyWorkouts,
      recent: heavyWorkouts,
      progress: [
        { code: "bench_press", name: "Panca piana", status: "regress", sessions: 5 },
        { code: "back_squat", name: "Squat", status: "regress", sessions: 5 },
      ],
      checkins: [checkin],
      phase: "cut",
    })
    expect(need.score).toBeGreaterThanOrEqual(60)
    expect(need.level === "recommended" || need.level === "urgent").toBe(true)
    expect(need.factors.length).toBeGreaterThanOrEqual(3)
  })
})

describe("ripetizioni suggerite dalla scheda nel player", () => {
  it("dà priorità assoluta a target e plannedReps della scheda rispetto allo storico precedente", () => {
    expect(suggestedRepsPlaceholder({ target: "8–10", plannedReps: 8 }, [12, 70, 8, 0])).toBe("8–10")
    expect(suggestedRepsPlaceholder({ target: "12", plannedReps: 12 }, [8, 70, 8, 0])).toBe("12")
    expect(suggestedRepsPlaceholder({ target: "3+3+3", plannedReps: 9 }, [6, 70, 8, 0])).toBe("9")
    expect(suggestedRepsPlaceholder({ target: "", plannedReps: null }, [11, 70, 8, 0])).toBe("11")

    expect(resolveRepsOnCheck({ target: "8–10", plannedReps: 8 }, [12, 70, 8, 0])).toBe("8")
    expect(resolveRepsOnCheck({ target: "3+3+3", plannedReps: 9 }, [6, 70, 8, 0])).toBe("9")
    expect(resolveRepsOnCheck({ target: "", plannedReps: null }, [11, 70, 8, 0])).toBe("11")
  })
})
