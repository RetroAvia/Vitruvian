import { describe, expect, it } from "vitest"

import { sleepHours } from "../parse"

describe("sleepHours", () => {
  it("normalizes common valid formats to decimal hours", () => {
    expect(sleepHours("7:30")).toBe("7.50")
    expect(sleepHours("7 h 20 min")).toBe("7.33")
    expect(sleepHours("7 ore e 30 minuti")).toBe("7.50")
    expect(sleepHours("440 min")).toBe("7.33")
    expect(sleepHours("7.5")).toBe("7.50")
    expect(sleepHours("7,25")).toBe("7.25")
    expect(sleepHours("450")).toBe("7.50")
    expect(sleepHours("27000")).toBe("7.50")
    expect(sleepHours("27000 sec")).toBe("7.50")
  })

  it("rejects impossible, ambiguous 17-24, zero, negative, or empty values", () => {
    expect(sleepHours("21")).toBeNull()
    expect(sleepHours("17")).toBeNull()
    expect(sleepHours("24")).toBeNull()
    expect(sleepHours("1260")).toBeNull()
    expect(sleepHours("18 h")).toBeNull()
    expect(sleepHours("17:30")).toBeNull()
    expect(sleepHours("7:65")).toBeNull()
    expect(sleepHours("0")).toBeNull()
    expect(sleepHours("-3")).toBeNull()
    expect(sleepHours("")).toBeNull()
    expect(sleepHours("  ")).toBeNull()
    expect(sleepHours(null)).toBeNull()
    expect(sleepHours(undefined)).toBeNull()
    expect(sleepHours("abc")).toBeNull()
  })
})
