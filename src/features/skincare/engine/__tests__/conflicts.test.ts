import { describe, expect, it } from "vitest"

import type { SkincareLog, SkincareProduct } from "@/types/domain"

import { analyzeSkincare, computePaoStatuses, type RoutineWithSteps } from "../conflicts"

const prod = (over: Partial<SkincareProduct>): SkincareProduct => ({
  id: "p1",
  user_id: "u",
  name: "Prodotto",
  brand: null,
  category: "serum",
  actives: [],
  pao_months: 12,
  opened_at: null,
  is_active: true,
  notes: null,
  created_at: "",
  updated_at: "",
  ...over,
})

describe("motore conflitti skincare & PAO", () => {
  it("rileva conflitto retinoide + AHA nella stessa routine e mancanza di SPF AM", () => {
    const ret = prod({ id: "ret", name: "Retinolo", category: "treatment", actives: ["retinol"] })
    const acid = prod({ id: "aha", name: "Acido glicolico", category: "exfoliant", actives: ["glycolic_acid"] })
    const cleanser = prod({ id: "cl", name: "Detergente", category: "cleanser", actives: [] })

    const routines: RoutineWithSteps[] = [
      {
        id: "r-am",
        user_id: "u",
        slot: "am",
        name: "Mattina",
        is_active: true,
        notes: null,
        created_at: "",
        updated_at: "",
        steps: [{ id: "s1", user_id: "u", routine_id: "r-am", product_id: "cl", step_order: 1, custom_label: null, frequency: "daily", notes: null, created_at: "", product: cleanser }],
      },
      {
        id: "r-pm",
        user_id: "u",
        slot: "pm",
        name: "Sera",
        is_active: true,
        notes: null,
        created_at: "",
        updated_at: "",
        steps: [
          { id: "s2", user_id: "u", routine_id: "r-pm", product_id: "ret", step_order: 1, custom_label: null, frequency: "daily", notes: null, created_at: "", product: ret },
          { id: "s3", user_id: "u", routine_id: "r-pm", product_id: "aha", step_order: 2, custom_label: null, frequency: "daily", notes: null, created_at: "", product: acid },
        ],
      },
    ]

    const logs: SkincareLog[] = [
      { id: "l1", user_id: "u", log_date: "2026-10-14", am_done: true, pm_done: true, skin_feel: 2, irritation: true, breakout: false, notes: null, created_at: "", updated_at: "" },
      { id: "l2", user_id: "u", log_date: "2026-10-12", am_done: true, pm_done: true, skin_feel: 2, irritation: true, breakout: false, notes: null, created_at: "", updated_at: "" },
    ]

    const res = analyzeSkincare({ products: [ret, acid, cleanser], routines, logs, today: "2026-10-15" })
    expect(res.alerts.some((a) => a.id === "conflict-ret-acid-pm")).toBe(true)
    expect(res.alerts.some((a) => a.id === "missing-spf")).toBe(true)
    expect(res.alerts.some((a) => a.id === "irritation-streak")).toBe(true)
  })

  it("calcola correttamente PAO scaduti e in scadenza", () => {
    const expired = prod({ id: "e1", name: "Vit C", opened_at: "2026-01-01", pao_months: 6 })
    const soon = prod({ id: "e2", name: "Crema", opened_at: "2026-05-01", pao_months: 6 })
    const pao = computePaoStatuses([expired, soon], "2026-10-15")
    expect(pao.find((x) => x.product.id === "e1")?.state).toBe("expired")
    expect(pao.find((x) => x.product.id === "e2")?.state).toBe("expiring")
  })
})
