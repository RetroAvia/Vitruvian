import { describe, expect, it } from "vitest"

import { computePlatesPerSide } from "../../components/plate-calculator"

describe("computePlatesPerSide", () => {
  it("calcola esattamente i dischi standard con bilanciere olimpico 20 kg", () => {
    const res = computePlatesPerSide(100, 20)
    expect(res.achievedKg).toBe(100)
    expect(res.remainderKg).toBe(0)
    expect(res.perSide).toEqual([
      { weight: 25, count: 1 },
      { weight: 15, count: 1 },
    ])

    const gymNo25 = computePlatesPerSide(100, 20, [20, 15, 10, 5, 2.5, 1.25])
    expect(gymNo25.perSide).toEqual([{ weight: 20, count: 2 }])
  })

  it("supporta bilanciere donna 15 kg e tagli intermedi da 1.25 kg", () => {
    const res = computePlatesPerSide(42.5, 15)
    expect(res.achievedKg).toBe(42.5)
    expect(res.perSide).toEqual([
      { weight: 10, count: 1 },
      { weight: 2.5, count: 1 },
      { weight: 1.25, count: 1 },
    ])
  })

  it("gestisce carichi uguali o inferiori al bilanciere senza dischi negativi", () => {
    const res = computePlatesPerSide(15, 20)
    expect(res.perSide).toEqual([])
    expect(res.achievedKg).toBe(20)
  })
})
