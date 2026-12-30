import { describe, expect, it } from "vitest"

import { resolveDayContext } from "../day-context"

describe("resolveDayContext", () => {
  it("risolve automaticamente le fasce orarie", () => {
    expect(resolveDayContext("auto", 8)).toBe("morning")
    expect(resolveDayContext("auto", 11)).toBe("morning")
    expect(resolveDayContext("auto", 12)).toBe("training")
    expect(resolveDayContext("auto", 18)).toBe("training")
    expect(resolveDayContext("auto", 19)).toBe("evening")
    expect(resolveDayContext("auto", 23)).toBe("evening")
  })

  it("dà priorità alla sessione di allenamento attiva in modalità auto", () => {
    expect(resolveDayContext("auto", 8, { hasActiveWorkout: true })).toBe("training")
    expect(resolveDayContext("auto", 22, { hasActiveWorkout: true })).toBe("training")
  })

  it("rispetta sempre l'override manuale", () => {
    expect(resolveDayContext("morning", 21, { hasActiveWorkout: true })).toBe("morning")
    expect(resolveDayContext("evening", 9)).toBe("evening")
    expect(resolveDayContext("training", 23)).toBe("training")
  })
})
