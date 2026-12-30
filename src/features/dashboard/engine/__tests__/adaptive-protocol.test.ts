import { describe, expect, it } from "vitest"

import { computeAdaptiveProtocol } from "../adaptive-protocol"

describe("computeAdaptiveProtocol", () => {
  it("returns peak mode when readiness is high during daytime", () => {
    const res = computeAdaptiveProtocol({ readinessScore: 86, sleepHours: 7.8, hour: 10 })
    expect(res.mode).toBe("peak")
    expect(res.studyBlockMin).toBe(50)
    expect(res.recommendedRoomMacro).toBe("study-sprint")
  })

  it("returns recovery mode on low sleep even with moderate readiness", () => {
    const res = computeAdaptiveProtocol({ readinessScore: 70, sleepHours: 5.2, hour: 11 })
    expect(res.mode).toBe("recovery")
    expect(res.studyBlockMin).toBe(25)
  })

  it("returns winddown mode late at night", () => {
    const res = computeAdaptiveProtocol({ readinessScore: 85, hour: 23 })
    expect(res.mode).toBe("winddown")
    expect(res.recommendedRoomMacro).toBe("night-stealth")
  })

  it("falls back to balanced mode when biometrics are missing", () => {
    const res = computeAdaptiveProtocol({ readinessScore: null, hour: 14 })
    expect(res.mode).toBe("balanced")
    expect(res.studyBlockMin).toBe(35)
  })
})
