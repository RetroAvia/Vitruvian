import { describe, expect, it } from "vitest"

import type { Supplement } from "@/types/domain"

import { applyStockDelta, computeLowStockAlerts, evaluateSupplementStock } from "../stock"

function makeSup(partial: Partial<Supplement>): Supplement {
  return {
    id: "s1",
    user_id: "u1",
    name: "Creatina",
    brand: null,
    form: "powder",
    dose_label: "5 g",
    servings_per_day: 1,
    frequency: "daily",
    days_per_week: null,
    timing: ["post_workout"],
    purpose: null,
    ingredients: [],
    is_active: true,
    start_date: null,
    end_date: null,
    sort_order: 0,
    source: "manual",
    notes: null,
    raw_payload: null,
    servings_per_pack: null,
    servings_remaining: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...partial,
  }
}

describe("supplement stock engine", () => {
  it("calcola correttamente giorni residui e alert scorta bassa (<= 7 giorni)", () => {
    const s = makeSup({ servings_per_day: 2, frequency: "daily" })
    const summary = evaluateSupplementStock(s, { servingsRemaining: 10, updatedAt: "2026-12-30T00:00:00Z" })
    expect(summary.daysRemaining).toBe(5)
    expect(summary.status).toBe("low")
  })

  it("considera la frequenza training_days nel calcolo consumo giornaliero", () => {
    const s = makeSup({ servings_per_day: 1, frequency: "training_days", days_per_week: 3 })
    const summary = evaluateSupplementStock(s, { servingsRemaining: 6, updatedAt: "2026-12-30T00:00:00Z" })
    expect(summary.daysRemaining).toBe(14)
    expect(summary.status).toBe("ok")
  })

  it("rileva esaurimento e ordina gli alert dal più urgente", () => {
    const s1 = makeSup({ id: "a", name: "Magnesio" })
    const s2 = makeSup({ id: "b", name: "Omega-3" })
    const s3 = makeSup({ id: "c", name: "Vitamina D" })
    const alerts = computeLowStockAlerts([s1, s2, s3], {
      a: { servingsRemaining: 5, updatedAt: "2026-12-30T00:00:00Z" },
      b: { servingsRemaining: 0, updatedAt: "2026-12-30T00:00:00Z" },
      c: { servingsRemaining: 40, updatedAt: "2026-12-30T00:00:00Z" },
    })
    expect(alerts.map((x) => x.supplementId)).toEqual(["b", "a"])
  })

  it("non scende mai sotto zero con applyStockDelta", () => {
    const next = applyStockDelta({ servingsRemaining: 1, updatedAt: "2026-12-30T00:00:00Z" }, -5)
    expect(next.servingsRemaining).toBe(0)
  })
})
