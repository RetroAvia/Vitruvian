import { describe, expect, it } from "vitest"

import type { Profile } from "@/types/domain"

import type { Workout, WorkoutSummary } from "../../types"
import { bestSetInPlan, lastPerformanceInPlan } from "../analysis"
import { detectTrainingPhase, evaluateExerciseProgression, exerciseHistoryInPlan } from "../phase"
import { roundLoadForEquipment } from "../techniques"

const workout = (
  id: string,
  date: string,
  planId: string | null,
  planDayId: string | null,
  sets: Workout["exercises"][number]["s"],
): Workout => ({
  id,
  user_id: "u",
  workout_date: date,
  plan_day_id: planDayId,
  plan_id: planId,
  title: "Push",
  duration_min: 60,
  session_rpe: 8,
  notes: null,
  source: "manual",
  total_sets: sets?.length ?? 0,
  total_volume: 1000,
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
      sets: sets?.length ?? 0,
      reps: 24,
      vol: 1000,
      e1rm: 100,
      top: [80, 8],
      maxr: 8,
    },
  ],
})

describe("isolamento per scheda (lastPerformanceInPlan & bestSetInPlan)", () => {
  it("prefilla i carichi reali della stessa scheda e non mescola schede diverse", () => {
    const oldPlanW = workout("w-old", "2026-10-01", "plan-A", "day-A1", [
      [5, 100, 9, 0],
      [5, 100, 9, 0],
    ])
    const newPlanW = workout("w-new", "2026-10-10", "plan-B", "day-B1", [
      [10, 70, 7, 0],
      [10, 70, 8, 0],
      [9, 65, 9, 0],
    ])
    const list = [newPlanW, oldPlanW]

    const lastB = lastPerformanceInPlan("bench_press", list, list as WorkoutSummary[], {
      planId: "plan-B",
      planDayId: "day-B1",
      planDayIds: new Set(["day-B1"]),
    })
    expect(lastB?.fromSamePlan).toBe(true)
    expect(lastB?.sets.map((s) => s[1])).toEqual([70, 70, 65])

    // Record sulla scheda B deve ignorare i 100 kg della vecchia scheda A
    const bestB = bestSetInPlan("bench_press", list, list as WorkoutSummary[], {
      planId: "plan-B",
      planDayIds: new Set(["day-B1"]),
    })
    expect(bestB?.weight).toBe(70)
    expect(bestB?.reps).toBe(10)

    // Prima volta su una scheda nuova C -> nessun dato dalla scheda A o B
    const lastC = lastPerformanceInPlan("bench_press", list, list as WorkoutSummary[], {
      planId: "plan-C",
      planDayId: "day-C1",
      planDayIds: new Set(["day-C1"]),
    })
    expect(lastC).toBeNull()
  })
})

describe("motore stallo fase-consapevole", () => {
  const baseProfile = { id: "u", sex: "male", height_cm: 178, training_phase: "auto" } as Profile

  it("rileva automaticamente cut/bulk e distingue tenuta in cut vs stallo in bulk vs stallo da fatica", () => {
    const cutPhase = detectTrainingPhase({
      profile: { ...baseProfile, target_weight_kg: 72 },
      latestCheckup: { weight_kg: 78 } as never,
      balance: { delta: -400 } as never,
      today: "2026-10-15",
    })
    expect(cutPhase.phase).toBe("cut")

    const bulkPhase = detectTrainingPhase({
      profile: { ...baseProfile, target_weight_kg: 84 },
      latestCheckup: { weight_kg: 78 } as never,
      balance: { delta: 300 } as never,
      today: "2026-10-15",
    })
    expect(bulkPhase.phase).toBe("bulk")

    const w1 = workout("w1", "2026-10-01", "p1", "d1", [
      [8, 80, 8, 0],
      [8, 80, 8.5, 0],
    ])
    const w2 = workout("w2", "2026-10-08", "p1", "d1", [
      [8, 80, 8.5, 0],
      [8, 80, 9, 0],
    ])
    const w3 = workout("w3", "2026-10-15", "p1", "d1", [
      [8, 80, 8.5, 0],
      [8, 80, 8.5, 0],
    ])
    const hist = exerciseHistoryInPlan("bench_press", [w3, w2, w1], [w3, w2, w1], { planId: "p1" })

    const inCut = evaluateExerciseProgression({
      name: "Panca piana",
      strength: true,
      repsMin: 6,
      repsMax: 10,
      historyInPlan: hist,
      phaseInfo: cutPhase,
    })
    expect(inCut.status).toBe("maintain")

    const inBulk = evaluateExerciseProgression({
      name: "Panca piana",
      strength: true,
      repsMin: 6,
      repsMax: 10,
      historyInPlan: hist,
      phaseInfo: bulkPhase,
    })
    expect(inBulk.status).toBe("stall_plateau")

    const fatiguedPhase = detectTrainingPhase({
      profile: { ...baseProfile, training_phase: "bulk" },
      health: {
        steps: { avg7: 8000, avg28: 8000 },
        active_kcal: { avg7: 400, avg28: 400 },
        resting_hr: { avg7: 62, avg28: 55 },
        sleep_min: { avg7: 5.8, avg28: 7.3 },
        hrv_ms: { avg7: 40, avg28: 60 },
        weight_kg: { avg7: 78, avg28: 78 },
      } as never,
      today: "2026-10-15",
    })
    expect(fatiguedPhase.recoveryStatus).toBe("fatigued")

    const inFatigue = evaluateExerciseProgression({
      name: "Panca piana",
      strength: true,
      repsMin: 6,
      repsMax: 10,
      historyInPlan: hist,
      phaseInfo: fatiguedPhase,
    })
    expect(inFatigue.status).toBe("stall_fatigue")
    expect(inFatigue.suggestedWeight).toBeLessThan(80)
  })

  it("arrotonda i carichi in base all'attrezzo (manubri 2 kg, bilanciere 2.5 kg, <12 kg 1 kg)", () => {
    expect(roundLoadForEquipment(17, "Spinte con manubri")).toBe(18)
    expect(roundLoadForEquipment(7.3, "Alzate laterali")).toBe(7)
    expect(roundLoadForEquipment(81.8, "Panca piana bilanciere")).toBe(82.5)
  })

  it("rileva carenza di vitamina D usando il codice canonico vitamin_d", () => {
    const phase = detectTrainingPhase({
      profile: { ...baseProfile, training_phase: "bulk" },
      labs: {
        series: [
          {
            code: "vitamin_d",
            name: "Vitamina D",
            latest: { flag: "low" },
          },
        ],
      } as never,
      today: "2026-10-15",
    })
    expect(phase.recoveryStatus).toBe("caution")
    expect(phase.fatigueSignals.some((s) => s.includes("Vitamina D"))).toBe(true)
  })

  it("valuta correttamente la doppia progressione sugli schemi a piramide (es. 10-6-6-10)", () => {
    const bulkPhase = detectTrainingPhase({
      profile: { ...baseProfile, training_phase: "bulk" },
      balance: { delta: 300 } as never,
      today: "2026-10-15",
    })
    const pyramidW = workout("wp1", "2026-10-14", "p1", "d1", [
      [10, 70, 8, 0],
      [6, 85, 8.5, 0],
      [6, 85, 9, 0],
      [10, 70, 8.5, 0],
    ])
    const hist = exerciseHistoryInPlan("bench_press", [pyramidW], [pyramidW], { planId: "p1" })
    const advice = evaluateExerciseProgression({
      name: "Panca piana",
      strength: true,
      repsMin: 6,
      repsMax: 10,
      setScheme: [
        { reps: 10, load_pct: 82 },
        { reps: 6, load_pct: 100 },
        { reps: 6, load_pct: 100 },
        { reps: 10, load_pct: 82 },
      ],
      historyInPlan: hist,
      phaseInfo: bulkPhase,
    })
    expect(advice.status).toBe("ready_to_increase")
    expect(advice.suggestedReps).toContain("10-6-6-10")
  })
})
