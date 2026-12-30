import { describe, expect, it } from "vitest"

import { buildGoogleCalendarWorkoutUrl, computeAdaptiveProtocol } from "../adaptive-protocol"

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

  it("detects booked Muse/Palestra workout on Google Calendar", () => {
    const res = computeAdaptiveProtocol({
      readinessScore: 80,
      hour: 10,
      calendar: {
        workoutEventTitle: "Push A",
        workoutEventTime: "18:00",
        busyHoursToday: 4,
      },
    })
    expect(res.suggestedWorkoutWindow).toBe("18:00")
    expect(res.calendarDirective).toContain("Push A")
  })

  it("suggests best free slot >= 45m when no workout is booked", () => {
    const res = computeAdaptiveProtocol({
      readinessScore: 72,
      hour: 12,
      calendar: {
        bestFreeSlotLabel: "17:00–18:30",
        bestFreeSlotMinutes: 90,
        busyHoursToday: 3,
      },
    })
    expect(res.suggestedWorkoutWindow).toBe("17:00–18:30")
    expect(res.calendarDirective).toContain("90m")
  })

  it("warns about compact session on dense days >= 7h", () => {
    const res = computeAdaptiveProtocol({
      readinessScore: 72,
      hour: 12,
      calendar: { busyHoursToday: 8, bestFreeSlotMinutes: 30, bestFreeSlotLabel: "19:00–19:30" },
    })
    expect(res.calendarDirective).toContain("Giornata densa")
  })

  it("builds valid Google Calendar workout deep-link", () => {
    const url = buildGoogleCalendarWorkoutUrl({
      title: "Allenamento · Finestra Peak",
      details: "Spinta piena",
      startDate: new Date("2026-12-31T17:00:00Z"),
      durationMin: 60,
    })
    expect(url).toContain("calendar.google.com/calendar/render")
    expect(url).toContain("20261231T170000Z%2F20261231T180000Z")
  })
})
