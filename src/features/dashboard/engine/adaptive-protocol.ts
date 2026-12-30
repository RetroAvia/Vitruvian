/** Pure deterministic Adaptive Daily Protocol engine for Vitruvian <-> Personal OS ecosystem sync. */

export type AdaptiveMode = "peak" | "balanced" | "recovery" | "winddown"

export interface AdaptiveProtocolInput {
  readinessScore: number | null
  physicalScore?: number | null
  mentalScore?: number | null
  sleepHours?: number | null
  hrvDeltaPct?: number | null
  hour?: number
  hasActiveWorkout?: boolean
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
}

export function computeAdaptiveProtocol(input: AdaptiveProtocolInput): AdaptiveProtocol {
  const hour = typeof input.hour === "number" ? input.hour : new Date().getHours()
  const score = typeof input.readinessScore === "number" ? input.readinessScore : null
  const lowSleep = typeof input.sleepHours === "number" && input.sleepHours > 0 && input.sleepHours < 6.0
  const lowHrv = typeof input.hrvDeltaPct === "number" && input.hrvDeltaPct <= -12

  if (hour >= 22 || hour < 5) {
    return {
      mode: "winddown",
      label: "Wind-Down Notturno",
      accent: "#a855f7",
      trainingDirective: input.hasActiveWorkout ? "Chiudi la sessione e fai 5m di respirazione." : "Stop allenamento intenso, stretching leggero.",
      studyBlockMin: 25,
      breakMin: 10,
      caffeineCutoff: "Stop caffeina ora",
      recommendedRoomMacro: "night-stealth",
      roomLightingHint: "Luci ambra basse & monitor 35%",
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
  }
}
