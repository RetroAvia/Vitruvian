import { describe, expect, it } from "vitest"

import type { DayWithMeals } from "../../types"
import { buildMicronutrientBridge } from "../micronutrient-bridge"

const mockDay: DayWithMeals = {
  id: "d1",
  plan_id: "p1",
  user_id: "u1",
  label: "Giorno ON",
  day_of_week: 1,
  sort_order: 0,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  meals: [
    {
      id: "m1",
      day_id: "d1",
      user_id: "u1",
      slot: "lunch",
      label: "Pranzo",
      time_hint: "13:00",
      sort_order: 0,
      notes: null,
      alternatives: [],
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
      items: [
        {
          id: "i1",
          meal_id: "m1",
          user_id: "u1",
          food_name: "Salmone selvaggio",
          quantity: 150,
          unit: "g",
          kcal: 280,
          protein_g: 30,
          carbs_g: 0,
          fat_g: 16,
          fiber_g: 0,
          alternative_group: null,
          sort_order: 0,
          notes: null,
          created_at: "2026-12-01T00:00:00Z",
          updated_at: "2026-12-01T00:00:00Z",
        },
      ],
    },
  ],
}

describe("buildMicronutrientBridge", () => {
  it("rileva correttamente copertura da cibo per vitamina D e omega-3", () => {
    const items = buildMicronutrientBridge({ day: mockDay, supTotals: [], labs: null })
    const vitD = items.find((i) => i.code === "vitamin_d")
    const omega = items.find((i) => i.code === "omega3")
    expect(vitD?.status).toBe("covered")
    expect(omega?.status).toBe("covered")
  })

  it("segnala gap prioritario quando un esame del sangue è basso", () => {
    const items = buildMicronutrientBridge({
      day: mockDay,
      supTotals: [],
      labs: {
        latestDate: "2026-12-20",
        reports: [],
        outOfRange: 1,
        insights: [],
        derived: [],
        series: [
          {
            code: "ferritin",
            name: "Ferritina",
            category: "iron",
            unit: "ng/mL",
            digits: 0,
            points: [],
            latest: {
              date: "2026-12-20",
              value: 18,
              refLow: 30,
              refHigh: 400,
              flag: "low",
            },
          },
        ],
      } as unknown as Parameters<typeof buildMicronutrientBridge>[0]["labs"],
    })
    expect(items[0]?.code).toBe("iron")
    expect(items[0]?.status).toBe("gap")
  })
})
