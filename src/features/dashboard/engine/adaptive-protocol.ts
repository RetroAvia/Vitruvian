/** Pure deterministic Adaptive Daily Protocol engine for Vitruvian <-> Personal OS & Google Calendar sync. */

export type AdaptiveMode = "peak" | "balanced" | "recovery" | "winddown"

export interface AdaptiveCalendarContext {
  nowTitle?: string | null
  nowCategory?: string | null
  workoutEventTitle?: string | null
  workoutEventTime?: string | null
  busyHoursToday?: number | null
  bestFreeSlotLabel?: string | null
  bestFreeSlotMinutes?: number | null
}

export interface AdaptiveProtocolInput {
  readinessScore: number | null
  physicalScore?: number | null
  mentalScore?: number | null
  sleepHours?: number | null
  hrvDeltaPct?: number | null
  hour?: number
  hasActiveWorkout?: boolean
  calendar?: AdaptiveCalendarContext | null
}

export interface AdaptiveProtocol {
  mode: AdaptiveMode
  label: string
  accent: string
  trainingDirective: string
  studyBlockMin: 50 | 35 | 25
  breakMin: 10 | 7 | 5
  caffeineCutoff: string
  recommendedRoomMacro: "study-sprint" | "cinema-relax" | "night-stealth"
  roomLightingHint: string
  calendarDirective: string | null
  suggestedWorkoutWindow: string | null
}

function resolveCalendarGuidance(cal?: AdaptiveCalendarContext | null): {
  calendarDirective: string | null
  suggestedWorkoutWindow: string | null
} {
  if (!cal) return { calendarDirective: null, suggestedWorkoutWindow: null }

  if (cal.workoutEventTitle) {
    return {
      suggestedWorkoutWindow: cal.workoutEventTime ?? null,
      calendarDirective: `In agenda Google Calendar: ${cal.workoutEventTitle}${cal.workoutEventTime ? ` (${cal.workoutEventTime})` : ""}`,
    }
  }
  if (cal.bestFreeSlotLabel && (cal.bestFreeSlotMinutes ?? 0) >= 45) {
    return {
      suggestedWorkoutWindow: cal.bestFreeSlotLabel,
      calendarDirective: `Miglior finestra libera oggi: ${cal.bestFreeSlotLabel} (${cal.bestFreeSlotMinutes}m)`,
    }
  }
  if ((cal.busyHoursToday ?? 0) >= 7) {
    return {
      suggestedWorkoutWindow: null,
      calendarDirective: `Giornata densa (${cal.busyHoursToday}h impegnate): sessione compatta 35–40m ad alta resa.`,
    }
  }
  return { calendarDirective: null, suggestedWorkoutWindow: null }
}

export function computeAdaptiveProtocol(input: AdaptiveProtocolInput): AdaptiveProtocol {
  const hour = typeof input.hour === "number" ? input.hour : new Date().getHours()
  const score = typeof input.readinessScore === "number" ? input.readinessScore : null
  const lowSleep = typeof input.sleepHours === "number" && input.sleepHours > 0 && input.sleepHours < 6.0
  const lowHrv = typeof input.hrvDeltaPct === "number" && input.hrvDeltaPct <= -12
  const calGuide = resolveCalendarGuidance(input.calendar)

  if (hour >= 22 || hour < 5) {
    return {
      mode: "winddown",
      label: "Wind-Down Notturno",
      accent: "#a855f7",
      trainingDirective: input.hasActiveWorkout
        ? "Chiudi la sessione e fai 5m di respirazione."
        : "Stop allenamento intenso, stretching leggero.",
      studyBlockMin: 25,
      breakMin: 10,
      caffeineCutoff: "Stop caffeina ora",
      recommendedRoomMacro: "night-stealth",
      roomLightingHint: "Luci ambra basse & monitor 35%",
      ...calGuide,
    }
  }

  if ((score !== null && score < 55) || lowSleep || lowHrv) {
    return {
      mode: "recovery",
      label: "Modalità Recupero",
      accent: "#f2bc52",
      trainingDirective: "Tecnica / mobilità / deload (-20% volume).",
      studyBlockMin: 25,
      breakMin: 7,
      caffeineCutoff: "Entro le 13:30",
      recommendedRoomMacro: "cinema-relax",
      roomLightingHint: "Luce calda morbida anti-affaticamento",
      ...calGuide,
    }
  }

  if (score !== null && score >= 78) {
    return {
      mode: "peak",
      label: "Finestra Peak",
      accent: "#34d399",
      trainingDirective: "Spinta piena: progressione carichi o volume target.",
      studyBlockMin: 50,
      breakMin: 10,
      caffeineCutoff: "Entro le 15:00",
      recommendedRoomMacro: "study-sprint",
      roomLightingHint: "Luce nitida 5000K per massima lucidità",
      ...calGuide,
    }
  }

  return {
    mode: "balanced",
    label: "Ritmo Bilanciato",
    accent: "#22d3ee",
    trainingDirective: "Allenamento standard con RPE controllato (7–8).",
    studyBlockMin: 35,
    breakMin: 7,
    caffeineCutoff: "Entro le 14:30",
    recommendedRoomMacro: "study-sprint",
    roomLightingHint: "Luce neutra bilanciata scrivania + Govee",
    ...calGuide,
  }
}

function toGcalStamp(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  )
}

export function buildGoogleCalendarWorkoutUrl(params: {
  title: string
  details?: string
  startDate?: Date
  durationMin?: number
}): string {
  const start = params.startDate ?? new Date(Date.now() + 20 * 60_000)
  const end = new Date(start.getTime() + Math.max(20, params.durationMin ?? 60) * 60_000)
  const url = new URL("https://calendar.google.com/calendar/render")
  url.searchParams.set("action", "TEMPLATE")
  url.searchParams.set("text", params.title)
  url.searchParams.set("dates", `${toGcalStamp(start)}/${toGcalStamp(end)}`)
  if (params.details) url.searchParams.set("details", params.details)
  return url.toString()
}
