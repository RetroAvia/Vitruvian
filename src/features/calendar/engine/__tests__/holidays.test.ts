import { describe, expect, it } from "vitest"

import type { CalendarPeriod } from "@/types/domain"

import { easterDate, getActivePeriodContext, italianHolidays } from "../holidays"

describe("festività italiane e periodi personali", () => {
  it("calcola correttamente Pasqua per 2025, 2026 e 2027", () => {
    expect(easterDate(2025)).toBe("2025-04-20")
    expect(easterDate(2026)).toBe("2026-04-05")
    expect(easterDate(2027)).toBe("2027-03-28")
    const h2026 = italianHolidays(2026)
    expect(h2026.some((x) => x.label === "Pasquetta" && x.start_date === "2026-04-06")).toBe(true)
    expect(h2026.some((x) => x.label === "Natale" && x.start_date === "2026-12-25")).toBe(true)
  })

  it("attiva la protezione streak sulle festività e sui periodi personali (esami/vacanza)", () => {
    const periods: CalendarPeriod[] = [
      {
        id: "p1",
        user_id: "u",
        label: "Sessione esami",
        kind: "exams",
        start_date: "2026-06-10",
        end_date: "2026-06-20",
        pause_streaks: true,
        calorie_mode: "maintenance",
        training_mode: "reduced",
        notes: null,
        created_at: "",
        updated_at: "",
      },
    ]

    const during = getActivePeriodContext("2026-06-15", periods)
    expect(during.pauseStreaks).toBe(true)
    expect(during.calorieMode).toBe("maintenance")
    expect(during.trainingMode).toBe("reduced")
    expect(during.pausedDates.has("2026-06-15")).toBe(true)

    const beforeHoliday = getActivePeriodContext("2026-12-23", [])
    expect(beforeHoliday.upcoming[0]?.label).toBe("Vigilia di Natale")

    const afterHoliday = getActivePeriodContext("2026-12-27", [])
    expect(afterHoliday.justEnded?.label).toBe("Santo Stefano")
  })
})
