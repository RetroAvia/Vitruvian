import { describe, expect, it } from "vitest"

import { analyzeN1Correlations, pearson, spearman } from "../n1-correlations"

describe("n1-correlations engine", () => {
  it("calcola Pearson e Spearman coerenti su serie lineare perfetta", () => {
    const xs = [1, 2, 3, 4, 5, 6]
    const ys = [2, 4, 6, 8, 10, 12]
    expect(pearson(xs, ys)).toBeCloseTo(1, 5)
    expect(spearman(xs, ys)).toBeCloseTo(1, 5)
  })

  it("blocca correlazioni con campione inferiore a 14 giorni", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({
      date: `2026-12-${String(1 + i).padStart(2, "0")}`,
      sleep_h: 5 + i * 0.3,
      energy: 1 + (i % 5),
    }))
    const res = analyzeN1Correlations(rows)
    expect(res.correlations).toHaveLength(0)
    expect(res.insufficient.length).toBeGreaterThan(0)
  })

  it("promuove una correlazione forte (high confidence) con n >= 21", () => {
    const rows = Array.from({ length: 24 }, (_, i) => ({
      date: `2026-12-${String(1 + i).padStart(2, "0")}`,
      sleep_h: 5.2 + (i % 6) * 0.55,
      energy: 1.5 + (i % 6) * 0.65,
      stress: 5 - (i % 6) * 0.6,
    }))
    const res = analyzeN1Correlations(rows)
    expect(res.correlations.length).toBeGreaterThan(0)
    const sleepEnergy = res.correlations.find((c) => c.x === "sleep_h" && c.y === "energy")
    expect(sleepEnergy).toBeDefined()
    expect(sleepEnergy!.confidence).toBe("high")
    expect(sleepEnergy!.pearsonR).toBeGreaterThan(0.8)
  })
})
