import { describe, expect, it } from "vitest"

import { analyzeCyclePhase } from "../cycle"

describe("analyzeCyclePhase", () => {
  it("restituisce null se il tracciamento non è attivo o manca la data", () => {
    expect(analyzeCyclePhase({ enabled: false, lastStart: "2026-10-01", lengthDays: 28, today: "2026-10-15" })).toBeNull()
    expect(analyzeCyclePhase({ enabled: true, lastStart: null, lengthDays: 28, today: "2026-10-15" })).toBeNull()
  })

  it("identifica fase mestruale, follicolare e ritenzione premestruale", () => {
    const mens = analyzeCyclePhase({ enabled: true, lastStart: "2026-10-01", lengthDays: 28, today: "2026-10-03" })
    expect(mens?.phase).toBe("menstrual")
    expect(mens?.dayOfCycle).toBe(3)
    expect(mens?.retentionExpected).toBe(true)

    const foll = analyzeCyclePhase({ enabled: true, lastStart: "2026-10-01", lengthDays: 28, today: "2026-10-09" })
    expect(foll?.phase).toBe("follicular")
    expect(foll?.retentionExpected).toBe(false)

    const lutealLate = analyzeCyclePhase({ enabled: true, lastStart: "2026-10-01", lengthDays: 28, today: "2026-10-26" })
    expect(lutealLate?.phase).toBe("luteal")
    expect(lutealLate?.retentionExpected).toBe(true)
  })
})
