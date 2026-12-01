import { describe, expect, it } from "vitest"

import type { Checkup, ProgressPhoto, WellbeingCheckin } from "@/types/domain"
import { buildProgressTimeline } from "../build-timeline"

describe("buildProgressTimeline", () => {
  it("raggruppa visite, foto e check-in per mese in ordine cronologico inverso", () => {
    const checkups = [
      { id: "c1", checkup_date: "2026-09-10", visit_number: 1, weight_kg: 72.4, fat_mass_pct: 15.2, waist_cm: 80, protocol_name: "BIA" },
      { id: "c2", checkup_date: "2026-10-12", visit_number: 2, weight_kg: 71.8, fat_mass_pct: 14.4, waist_cm: 79, protocol_name: "BIA" },
    ] as Checkup[]

    const photos = [
      { id: "p1", photo_date: "2026-10-12", category: "physique", angle: "front", storage_path: "u/1.webp", thumb_path: null, notes: "Mattino" },
    ] as ProgressPhoto[]

    const checkins = [
      { id: "k1", checkin_date: "2026-10-18", mood_trend: "good", diet_score: 4, training_score: 5, energy_score: 4 },
    ] as WellbeingCheckin[]

    const res = buildProgressTimeline({ checkups, photos, prs: [], checkins })
    expect(res.map((g) => g.monthKey)).toEqual(["2026-10", "2026-09"])
    expect(res[0]?.label).toBe("Ottobre 2026")
    expect(res[0]?.events.map((e) => e.kind)).toEqual(["checkin", "checkup", "photo"])
    expect(res[1]?.events).toHaveLength(1)
  })
})
