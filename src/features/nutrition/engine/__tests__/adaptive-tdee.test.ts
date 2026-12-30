import { describe, expect, it } from "vitest"

import { computeAdaptiveTdee, computeEmaTrendWeight } from "../adaptive-tdee"

describe("adaptive-tdee engine", () => {
  it("smussa oscillazioni giornaliere con EMA trend weight", () => {
    const res = computeEmaTrendWeight(
      [
        { date: "2026-12-01", weightKg: 80.0 },
        { date: "2026-12-02", weightKg: 81.2 },
        { date: "2026-12-03", weightKg: 79.8 },
      ],
      0.2,
    )
    expect(res).toHaveLength(3)
    expect(res[1]!.trendKg).toBeLessThan(81.2)
    expect(res[1]!.trendKg).toBeGreaterThan(80.0)
  })

  it("calcola TDEE reale adattivo quando il peso scende", () => {
    const weights = [
      { date: "2026-12-02", weightKg: 80.0 },
      { date: "2026-12-09", weightKg: 79.4 },
      { date: "2026-12-16", weightKg: 78.8 },
      { date: "2026-12-23", weightKg: 78.2 },
      { date: "2026-12-30", weightKg: 77.6 },
    ]
    const intakes = Array.from({ length: 20 }, (_, i) => ({
      date: `2026-12-${String(10 + i).padStart(2, "0")}`,
      kcal: 2200,
    }))
    const res = computeAdaptiveTdee({
      weights,
      intakes,
      formulaTdee: 2500,
      today: "2026-12-30",
      windowDays: 28,
    })
    expect(res.estimatedTdee).not.toBeNull()
    expect(res.estimatedTdee!).toBeGreaterThan(2200)
    expect(res.weeklyRateKg!).toBeLessThan(0)
    expect(res.confidence).toBe("high")
  })

  it("degrada pulitamente sotto i 7 giorni tracciati", () => {
    const res = computeAdaptiveTdee({
      weights: [
        { date: "2026-12-01", weightKg: 80 },
        { date: "2026-12-20", weightKg: 79 },
      ],
      intakes: [{ date: "2026-12-28", kcal: 2300 }],
      formulaTdee: 2500,
      today: "2026-12-30",
    })
    expect(res.estimatedTdee).toBeNull()
    expect(res.confidence).toBe("low")
    expect(res.trackedIntakeDays).toBe(1)
  })
})
