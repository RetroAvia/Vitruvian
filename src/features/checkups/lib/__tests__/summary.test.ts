import { describe, expect, it } from "vitest"

import type { Checkup } from "@/types/domain"

import { summarizeCheckupsHeader } from "../summary"

function makeCheckup(partial: Partial<Checkup> & { id: string; checkup_date: string }): Checkup {
  return {
    weight_kg: null,
    fat_mass_pct: null,
    fat_mass_kg: null,
    ffm_kg: null,
    ffmi: null,
    bmr_kcal: null,
    total_body_water_pct: null,
    visceral_fat: null,
    waist_to_height: null,
    bmi: null,
    protocol_id: null,
    protocol_name: null,
    notes: null,
    measurements: null,
    ...partial,
  } as Checkup
}

describe("summarizeCheckupsHeader", () => {
  it("restituisce valori nulli per lista vuota", () => {
    expect(summarizeCheckupsHeader([], "2026-12-24")).toEqual({
      totalCount: 0,
      latest: null,
      latestWeight: null,
      weightDelta: null,
      latestFatPct: null,
      latestFatDate: null,
      fatDelta: null,
      daysSinceLatest: null,
    })
  })

  it("usa la visita più recente (non la prima/più vecchia) e calcola i delta corretti", () => {
    const list = [
      makeCheckup({ id: "1", checkup_date: "2026-09-01", weight_kg: 82.0, fat_mass_pct: 19.5, protocol_id: "bia-a" }),
      makeCheckup({ id: "2", checkup_date: "2026-10-15", weight_kg: 80.5, fat_mass_pct: 18.0, protocol_id: "bia-a" }),
      makeCheckup({ id: "3", checkup_date: "2026-12-10", weight_kg: 79.2, fat_mass_pct: null, protocol_id: null }),
    ]

    const res = summarizeCheckupsHeader(list, "2026-12-24")
    expect(res.totalCount).toBe(3)
    expect(res.latest?.id).toBe("3")
    expect(res.latestWeight).toBe(79.2)
    expect(res.weightDelta).toBeCloseTo(-1.3, 5)
    expect(res.latestFatPct).toBe(18.0)
    expect(res.latestFatDate).toBe("2026-10-15")
    expect(res.fatDelta).toBeCloseTo(-1.5, 5)
    expect(res.daysSinceLatest).toBe(14)
  })

  it("non calcola il delta BIA quando lo strumento è cambiato", () => {
    const list = [
      makeCheckup({ id: "1", checkup_date: "2026-10-01", weight_kg: 80, fat_mass_pct: 17.5, protocol_id: "bia-a" }),
      makeCheckup({ id: "2", checkup_date: "2026-12-01", weight_kg: 79, fat_mass_pct: 16.0, protocol_id: "bia-b" }),
    ]

    const res = summarizeCheckupsHeader(list, "2026-12-10")
    expect(res.latestFatPct).toBe(16.0)
    expect(res.fatDelta).toBeNull()
    expect(res.weightDelta).toBeCloseTo(-1.0, 5)
    expect(res.daysSinceLatest).toBe(9)
  })
})
