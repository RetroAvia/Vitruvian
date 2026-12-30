import { describe, expect, it } from "vitest"

import { computeExecutionScore } from "../execution-score"

const base = {
  today: "2026-10-20",
  workouts7d: 0,
  hasTrainingPlan: false,
  plannedDaysPerWeek: 0,
  workouts14d: 0,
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
}

describe("computeExecutionScore", () => {
  it("restituisce null con azione di onboarding quando nessun modulo è attivo", () => {
    const res = computeExecutionScore(base)
    expect(res.score).toBeNull()
    expect(res.activePillars).toHaveLength(0)
    expect(res.topAction.href).toBe("/coach")
  })

  it("pesa dinamicamente solo i moduli attivi senza penalizzare quelli non usati", () => {
    const res = computeExecutionScore({
      ...base,
      hasTrainingPlan: true,
      plannedDaysPerWeek: 3,
      workouts7d: 3,
      workouts14d: 6,
      hasDietPlan: true,
      nutritionAdherence7dPct: 100,
    })
    expect(res.activePillars.map((p) => p.id)).toEqual(["training", "nutrition"])
    expect(res.score).toBe(100)
  })

  it("individua il pilastro più debole per l'Azione #1 della Settimana", () => {
    const res = computeExecutionScore({
      ...base,
      hasTrainingPlan: true,
      plannedDaysPerWeek: 4,
      workouts7d: 1,
      workouts14d: 2,
      hasDietPlan: true,
      nutritionAdherence7dPct: 92,
    })
    expect(res.score).toBeLessThan(70)
    expect(res.topAction.href).toBe("/training")
  })

  it("protegge il punteggio allenamento durante una settimana di scarico", () => {
    const res = computeExecutionScore({
      ...base,
      hasTrainingPlan: true,
      plannedDaysPerWeek: 4,
      workouts7d: 1,
      workouts14d: 5,
      isDeloadWeek: true,
    })
    expect(res.score).toBeGreaterThanOrEqual(85)
    expect(res.activePillars[0]?.detail).toContain("scarico")
  })

  it("non gonfia lo score integratori con log al bisogno", () => {
    const supDaily = {
      id: "d1",
      user_id: "u1",
      name: "Creatina",
      brand: null,
      form: "powder" as const,
      dose_label: "3 g",
      servings_per_day: 1,
      timing: ["post_workout"],
      frequency: "daily" as const,
      days_per_week: null,
      ingredients: [],
      purpose: null,
      notes: null,
      start_date: null,
      end_date: null,
      is_active: true,
      sort_order: 1,
      source: "manual" as const,
      raw_payload: null,
      servings_per_pack: null,
      servings_remaining: null,
      created_at: "",
      updated_at: "",
    }
    const supAsNeeded = { ...supDaily, id: "n1", name: "Melatonina", frequency: "as_needed" as const }
    const res = computeExecutionScore({
      ...base,
      supplements: [supDaily, supAsNeeded],
      supplementLogs: [
        { id: "l1", user_id: "u1", supplement_id: "n1", log_date: "2026-10-20", taken: true, created_at: "", updated_at: "" },
      ],
    })
    expect(res.activePillars[0]?.id).toBe("care")
    expect(res.activePillars[0]?.score).toBe(0)
  })
})
