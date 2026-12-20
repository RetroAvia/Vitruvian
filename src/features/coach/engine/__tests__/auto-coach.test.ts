import { describe, expect, it } from "vitest"

import {
  buildDailyCoachBrief,
  buildNutritionCoachBrief,
  buildWorkoutCoachCue,
  computeSessionTonnage,
  detectLivePr,
} from "../auto-coach"

describe("auto-coach engine", () => {
  it("frames overload readiness as smart recovery even in intense tone", () => {
    const brief = buildDailyCoachBrief({
      firstName: "Marco",
      hour: 9,
      tone: "intense",
      experienceMode: "pro",
      workoutDoneToday: false,
      isRestDay: false,
      hasActiveDraft: false,
      workouts7d: 3,
      plannedDaysPerWeek: 4,
      mealsDoneToday: 0,
      mealsTotalToday: 4,
      readinessScore: 38,
      readinessBand: "overload",
      parkedThoughts: 2,
    })
    expect(brief.accent).toBe("warn")
    expect(brief.headline.toLowerCase()).toContain("scarico")
    expect(brief.tips.some((t) => t.area === "Mente")).toBe(true)
  })

  it("cycles motivational headlines and mantras with sparkIndex", () => {
    const a = buildDailyCoachBrief({
      hour: 10,
      tone: "intense",
      experienceMode: "guided",
      workoutDoneToday: false,
      isRestDay: false,
      hasActiveDraft: false,
      workouts7d: 1,
      plannedDaysPerWeek: 3,
      mealsDoneToday: 1,
      mealsTotalToday: 4,
      parkedThoughts: 0,
      sparkIndex: 0,
    })
    const b = buildDailyCoachBrief({
      hour: 10,
      tone: "intense",
      experienceMode: "guided",
      workoutDoneToday: false,
      isRestDay: false,
      hasActiveDraft: false,
      workouts7d: 1,
      plannedDaysPerWeek: 3,
      mealsDoneToday: 1,
      mealsTotalToday: 4,
      parkedThoughts: 0,
      sparkIndex: 1,
    })
    expect(a.headline).not.toBe(b.headline)
    expect(a.mantra).not.toBe(b.mantra)
  })

  it("computes session tonnage ignoring warmup and unfinished sets", () => {
    const res = computeSessionTonnage([
      {
        name: "Panca piana",
        sets: [
          { weight: "40", reps: "10", done: true, type: 1 }, // warmup
          { weight: "80", reps: "8", done: true, type: 0 }, // 640
          { weight: "80", reps: "7", done: false, type: 0 }, // not done
          { weight: "82,5", reps: "6", done: true, type: 0 }, // 495
        ],
      },
    ])
    expect(res.workingSetsDone).toBe(2)
    expect(res.tonnageKg).toBe(1135)
  })

  it("detects live PR and surfaces celebratory cue in workout player", () => {
    const pr = detectLivePr({
      name: "Squat",
      bestInPlan: { kind: "load", weight: 100, reps: 5, e1rm: 116.7 },
      sets: [{ weight: "105", reps: "5", done: true, type: 0 }],
    })
    expect(pr.beaten).toBe(true)

    const cue = buildWorkoutCoachCue({
      exerciseName: "Squat",
      doneInExercise: 1,
      totalInExercise: 4,
      doneInSession: 1,
      totalInSession: 12,
      sessionTonnageKg: 525,
      isDeload: false,
      isCardio: false,
      prStatus: pr,
      tone: "intense",
      experienceMode: "pro",
    })
    expect(cue.isLivePr).toBe(true)
    expect(cue.accent).toBe("gain")
  })

  it("adapts nutrition coach copy for skipped meal anti-guilt recovery", () => {
    const brief = buildNutritionCoachBrief({
      mealsDone: 2,
      mealsTotal: 4,
      mealsSkipped: 1,
      mealsSubstituted: 0,
      hour: 16,
      adherencePct: 82,
      balanceKind: "deficit",
      proteinPerKg: 1.8,
      tone: "balanced",
      experienceMode: "guided",
    })
    expect(brief.accent).toBe("warn")
    expect(brief.headline.toLowerCase()).toContain("riparti")
    expect(brief.tips.length).toBeGreaterThan(0)
  })
})
