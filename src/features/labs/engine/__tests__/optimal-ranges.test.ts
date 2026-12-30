import { describe, expect, it } from "vitest"

import { evaluateOptimalRange, formatOptimalRangeLabel } from "../optimal-ranges"

describe("optimal-ranges engine", () => {
  it("distingue sub-range ottimale atletico da valore clinico normale", () => {
    const ev = evaluateOptimalRange({ code: "vitamin_d", name: "Vitamina D (25-OH)", value: 32, sex: "male" })
    expect(ev).not.toBeNull()
    expect(ev!.status).toBe("suboptimal_low")
    expect(formatOptimalRangeLabel(ev!)).toBe("40–65 ng/mL")
  })

  it("applica soglie differenziate per sesso sulla ferritina", () => {
    const male = evaluateOptimalRange({ code: "ferritin", name: "Ferritina", value: 52, sex: "male" })
    const female = evaluateOptimalRange({ code: "ferritin", name: "Ferritina", value: 52, sex: "female" })
    expect(male!.status).toBe("suboptimal_low")
    expect(female!.status).toBe("optimal")
  })

  it("restituisce null per analiti senza range ottimale mappato", () => {
    expect(evaluateOptimalRange({ code: "unknown_xyz", name: "Test sconosciuto", value: 10 })).toBeNull()
  })
})
