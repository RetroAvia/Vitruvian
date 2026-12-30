import { describe, expect, it } from "vitest"

import { computeExecutionScore } from "@/features/dashboard/engine/execution-score"
import { supplementAdherence } from "@/features/supplements/engine/analysis"
import type { CalendarPeriod, Supplement, SupplementLog } from "@/types/domain"

import type { TrainingTree, WorkoutSummary } from "../../types"
import { streakWeeks } from "../analysis"
import { analyzeTraining } from "../report"

const mkPeriod = (over: Partial<CalendarPeriod> = {}): CalendarPeriod => ({
  id: "per-1",
  user_id: "u1",
  label: "Influenza",
  kind: "illness",
  start_date: "2026-11-09",
  end_date: "2026-11-15",
  pause_streaks: true,
  calorie_mode: "maintenance",
  training_mode: "pause",
  notes: null,
  created_at: "",
  updated_at: "",
  ...over,
})

const mkWorkoutSummary = (id: string, date: string): WorkoutSummary => ({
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
  total_sets: 12,
  total_volume: 4800,
  started_at: null,
  ended_at: null,
  activity_type: "strength",
  est_active_kcal: 300,
  apple_health_synced_at: null,
  is_deload: false,
  created_at: "",
  updated_at: "",
  summary: [],
})

const mkTree = (): TrainingTree => ({
  plan: {
    id: "plan-1",
    user_id: "u1",
    name: "PPL 3g",
    goal: "hypertrophy",
    split: "PPL",
    coach: null,
    days_per_week: 3,
    valid_from: null,
    valid_to: null,
    notes: null,
    is_active: true,
    source: "manual",
    raw_payload: null,
    created_at: "",
    updated_at: "",
  },
  days: [
    {
      id: "day-1",
      user_id: "u1",
      plan_id: "plan-1",
      label: "Push A",
      day_of_week: 1,
      focus: "Petto",
      sort_order: 1,
      created_at: "",
      updated_at: "",
      exercises: [],
    },
    {
      id: "day-2",
      user_id: "u1",
      plan_id: "plan-1",
      label: "Pull A",
      day_of_week: 3,
      focus: "Dorso",
      sort_order: 2,
      created_at: "",
      updated_at: "",
      exercises: [],
    },
    {
      id: "day-3",
      user_id: "u1",
      plan_id: "plan-1",
      label: "Legs A",
      day_of_week: 5,
      focus: "Gambe",
      sort_order: 3,
      created_at: "",
      updated_at: "",
      exercises: [],
    },
  ],
})

describe("protezione streak (malattia, palestra chiusa, vacanza)", () => {
  // Finestra di 4 settimane fino a domenica 2026-11-22:
  // sett 3 (26 ott - 1 nov): 3 allenamenti
  // sett 2 (2 nov - 8 nov): 3 allenamenti
  // sett 1 (9 nov - 15 nov): 0 allenamenti (protetta da malattia/vacanza)
  // sett 0 (16 nov - 22 nov): 3 allenamenti
  const workouts3Weeks: WorkoutSummary[] = [
    mkWorkoutSummary("w1", "2026-10-27"),
    mkWorkoutSummary("w2", "2026-10-29"),
    mkWorkoutSummary("w3", "2026-10-31"),
    mkWorkoutSummary("w4", "2026-11-03"),
    mkWorkoutSummary("w5", "2026-11-05"),
    mkWorkoutSummary("w6", "2026-11-07"),
    mkWorkoutSummary("w7", "2026-11-17"),
    mkWorkoutSummary("w8", "2026-11-19"),
    mkWorkoutSummary("w9", "2026-11-21"),
  ]

  it("congela la streak settimanale (non la azzera) durante malattia o vacanza con 0 allenamenti", () => {
    const illness = mkPeriod({ kind: "illness", label: "Influenza", start_date: "2026-11-09", end_date: "2026-11-15" })
    const vacation = mkPeriod({ kind: "vacation", label: "Vacanza", start_date: "2026-11-09", end_date: "2026-11-15", calorie_mode: "pause" })

    expect(streakWeeks(workouts3Weeks, "2026-11-22", 3, [illness])).toBe(3)
    expect(streakWeeks(workouts3Weeks, "2026-11-22", 3, [vacation])).toBe(3)
  })

  it("continua ad incrementare la streak se la palestra è chiusa 2-3 giorni e fai comunque 2/3 sedute", () => {
    const closed = mkPeriod({
      kind: "holiday",
      label: "Palestra chiusa",
      start_date: "2026-11-09",
      end_date: "2026-11-11",
      calorie_mode: "normal",
    })
    const wsWithTwoInClosedWeek: WorkoutSummary[] = [
      ...workouts3Weeks,
      mkWorkoutSummary("w10", "2026-11-13"),
      mkWorkoutSummary("w11", "2026-11-15"),
    ]
    expect(streakWeeks(wsWithTwoInClosedWeek, "2026-11-22", 3, [closed])).toBe(4)
  })

  it("azzera comunque la streak se manca una settimana senza alcun periodo protetto", () => {
    expect(streakWeeks(workouts3Weeks, "2026-11-22", 3, [])).toBe(1)
  })

  it("preserva aderenza e imposta streakProtected / streakProtectionLabel in analyzeTraining", () => {
    const activeIllness = mkPeriod({
      kind: "illness",
      label: "Influenza",
      start_date: "2026-11-16",
      end_date: "2026-11-22",
    })
    const pastPause = mkPeriod({
      id: "per-2",
      kind: "vacation",
      label: "Vacanza",
      start_date: "2026-11-09",
      end_date: "2026-11-15",
    })

    const rep = analyzeTraining({
      tree: mkTree(),
      workouts: workouts3Weeks,
      chronological: [],
      today: "2026-11-22",
      deloadPeriods: [pastPause, activeIllness],
    })

    expect(rep.adherence).toBe(100)
    expect(rep.streakProtected).toBe(true)
    expect(rep.streakProtectionLabel).toBe("Influenza")
  })

  it("congela streak e non penalizza l'aderenza integratori nei giorni protetti", () => {
    const sup: Supplement = {
      id: "s1",
      user_id: "u1",
      name: "Creatina",
      brand: null,
      form: "powder",
      frequency: "daily",
      days_per_week: null,
      timing: ["with_meal"],
      dose_label: "5 g",
      servings_per_day: 1,
      servings_per_pack: null,
      servings_remaining: null,
      ingredients: [],
      purpose: null,
      start_date: "2026-11-10",
      end_date: null,
      is_active: true,
      sort_order: 1,
      source: "manual",
      raw_payload: null,
      notes: null,
      created_at: "2026-11-10T08:00:00Z",
      updated_at: "2026-11-10T08:00:00Z",
    }
    const logs: SupplementLog[] = [
      { id: "l1", user_id: "u1", supplement_id: "s1", log_date: "2026-11-10", taken: true, created_at: "", updated_at: "" },
      { id: "l2", user_id: "u1", supplement_id: "s1", log_date: "2026-11-11", taken: true, created_at: "", updated_at: "" },
      // 2026-11-12 saltato ma protetto
      { id: "l3", user_id: "u1", supplement_id: "s1", log_date: "2026-11-13", taken: true, created_at: "", updated_at: "" },
      { id: "l4", user_id: "u1", supplement_id: "s1", log_date: "2026-11-14", taken: true, created_at: "", updated_at: "" },
    ]
    const paused = new Set(["2026-11-12"])
    const res = supplementAdherence([sup], logs, "2026-11-14", 5, paused)
    expect(res.streak).toBe(4)
    expect(res.pct).toBe(100)
  })

  it("protegge il pilastro Allenamento in computeExecutionScore durante una pausa", () => {
    const res = computeExecutionScore({
      today: "2026-11-20",
      workouts7d: 0,
      hasTrainingPlan: true,
      plannedDaysPerWeek: 4,
      workouts14d: 4,
      isTrainingPaused: true,
      pausedPeriodLabel: "Palestra chiusa",
      hasDietPlan: false,
      nutritionAdherence7dPct: null,
      healthDays: [],
      skincareProducts: [],
      skincareRoutines: [],
      skincareLogs: [],
      supplements: [],
      supplementLogs: [],
      checkins: [],
      checkinCadenceDays: 14,
      hasAnyCheckup: false,
    })

    expect(res.score).toBe(85)
    expect(res.activePillars[0]?.detail).toContain("Palestra chiusa")
    expect(res.activePillars[0]?.detail).toContain("streak protetta")
  })
})
