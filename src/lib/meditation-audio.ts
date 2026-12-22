"use client"

/**
 * Motore audio da studio anti-sobbalzo per Meditazione e Respiro (100% locale/offline):
 *  - Campane tibetane ammorbidite (attacco lento, picco contenuto)
 *  - Segnale morbido di rientro pre-voce (chime armonico soffuso prima del rientro dopo pausa)
 *  - 5 soundscape continui con fondo caldo opzionale + ducking morbido automatico sotto la voce
 *  - Motore sonoro sincronizzato al respiro (sale sull'inspiro, scende sull'espiro)
 *  - Voce guida italiana studio (Aura, Gemini TTS femminile coerente) con fade-in/fade-out
 *    morbidi su ogni frase e riproduzione in sequenza senza tagli o sobbalzi
 */
import type { MeditationSoundscapeId } from "@/features/mental/engine/meditation"

export type MeditationVoiceId = "aura" | "enea"
export type MeditationEyeAudioMode = "open_soft" | "closed"

export const DEFAULT_MEDITATION_VOICE: MeditationVoiceId = "aura"
export const AUDIO_ASSET_VERSION = "v2"

export interface MeditationVoiceMeta {
  id: MeditationVoiceId
  label: string
  subtitle: string
  description: string
  status: "studio" | "upcoming"
}

export const MEDITATION_VOICES: MeditationVoiceMeta[] = [
  {
    id: "aura",
    label: "Aura",
    subtitle: "Voce Studio IT · Femminile",
    description: "Voce calda, costante e realistica (Gemini 3.8 TTS), priorità assoluta per tutti i livelli.",
    status: "studio",
  },
  {
    id: "enea",
    label: "Enea",
    subtitle: "Maschile · In preparazione",
    description: "Voce secondaria in attesa del completamento completo di Aura su tutti e 3 i livelli.",
    status: "upcoming",
  },
]

export const BREATHING_CLIP_IDS = [
  "breath_inhale",
  "breath_double_inhale",
  "breath_exhale_long",
  "breath_exhale",
  "breath_hold",
  "breath_pause",
  "breath_done",
] as const

export const SHARED_MEDITATION_CLIPS = [
  "prep_eyes_open",
  "prep_eyes_closed",
  "reentry_calm_1",
  "reentry_calm_2",
  "reentry_calm_3",
  "anchor_room_1",
  "anchor_room_2",
  "mid_presence_gentle",
  "close_eyes_open",
  "close_eyes_closed",
  "voice_preview",
] as const

export function getPrepClipId(eyeMode: MeditationEyeAudioMode): string {
  return eyeMode === "open_soft" ? "prep_eyes_open" : "prep_eyes_closed"
}

export function getCloseClipId(eyeMode: MeditationEyeAudioMode): string {
  return eyeMode === "open_soft" ? "close_eyes_open" : "close_eyes_closed"
}

export function getReentryClipId(stepIndex: number): string {
  const pool = ["reentry_calm_1", "reentry_calm_2", "reentry_calm_3"] as const
  const safe = Math.abs(Math.floor(stepIndex))
  return pool[safe % pool.length] ?? "reentry_calm_1"
}

export function getMeditationCueClipId(programId: string, stepIndex: number): string {
  return `${programId}_${stepIndex}`
}

export function getMeditationClipUrl(voiceId: MeditationVoiceId, clipId: string): string {
  return `/audio/meditation/${voiceId}/${clipId}.mp3?v=${AUDIO_ASSET_VERSION}`
}

export function getBreathingClipId(phaseLabel: string): string | null {
  const normalized = phaseLabel.trim().toLowerCase()
  if (normalized === "inspira") return "breath_inhale"
  if (normalized.includes("doppio inspiro")) return "breath_double_inhale"
  if (normalized.includes("espira lungo")) return "breath_exhale_long"
  if (normalized === "espira") return "breath_exhale"
  if (normalized.includes("trattieni")) return "breath_hold"
  if (normalized.includes("pausa")) return "breath_pause"
  if (normalized.includes("completato")) return "breath_done"
  return null
}

let sharedCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  sharedCtx ??= new Ctor()
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume().catch(() => undefined)
  }
  return sharedCtx
}

/** Da chiamare dentro un gesto utente (tap/click) per sbloccare l'audio su iOS Safari. */
export function unlockMeditationAudio(): void {
  const ac = getAudioContext()
  if (!ac) return
  if (ac.state === "suspended") {
    void ac.resume().catch(() => undefined)
  }
}

/* ── Ducking automatico morbido quando parla o sta per parlare la voce ───── */

type DuckListener = (ducked: boolean) => void
const duckListeners = new Set<DuckListener>()
let isVoiceCurrentlyPlaying = false

function setVoiceDucking(ducked: boolean) {
  if (isVoiceCurrentlyPlaying === ducked) return
  isVoiceCurrentlyPlaying = ducked
  for (const listener of duckListeners) listener(ducked)
}

/* ── Campane tibetane ammorbidite (zero attacchi secchi) ─────────────────── */

function strikeTibetanBowl(ac: AudioContext, startAt: number, baseFreq: number, peakGain: number, duration: number) {
  const partials: Array<{ ratio: number; gain: number; decay: number }> = [
    { ratio: 1, gain: 1, decay: duration },
    { ratio: 2.01, gain: 0.24, decay: duration * 0.78 },
    { ratio: 3.98, gain: 0.08, decay: duration * 0.5 },
    { ratio: 1.003, gain: 0.28, decay: duration * 0.94 },
  ]

  for (const p of partials) {
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.type = "sine"
    osc.frequency.setValueAtTime(baseFreq * p.ratio, startAt)
    g.gain.setValueAtTime(0.0001, startAt)
    // Attacco morbido (0.08s) così nessuna campana fa sobbalzare
    g.gain.linearRampToValueAtTime(peakGain * p.gain, startAt + 0.08)
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + p.decay)
    osc.connect(g).connect(ac.destination)
    osc.start(startAt)
    osc.stop(startAt + p.decay + 0.08)
  }
}

export function playMeditationBell(kind: "start" | "interval" | "end") {
  const ac = getAudioContext()
  if (!ac) return
  try {
    const t = ac.currentTime + 0.04
    if (kind === "start") {
      strikeTibetanBowl(ac, t, 216, 0.085, 5.4)
    } else if (kind === "interval") {
      strikeTibetanBowl(ac, t, 264, 0.055, 3.8)
    } else {
      strikeTibetanBowl(ac, t, 216, 0.075, 4.6)
      strikeTibetanBowl(ac, t + 1.4, 216, 0.065, 4.6)
      strikeTibetanBowl(ac, t + 2.8, 192, 0.08, 6.2)
    }
  } catch {
    /* audio non disponibile */
  }
}

/**
 * Segnale armonico ultra-soffuso che avvisa l'orecchio 1.35s prima che la voce
 * rientri dopo una pausa di silenzio. Nessuno shock, zero attacchi bruschi.
 */
function playSoftPreEntryCue(ac: AudioContext, peakMultiplier = 1): void {
  try {
    const t = ac.currentTime + 0.02
    const partials = [
      { hz: 264, peak: 0.022 * peakMultiplier, attack: 0.45, decay: 2.15 },
      { hz: 396, peak: 0.01 * peakMultiplier, attack: 0.55, decay: 1.85 },
    ]
    for (const p of partials) {
      const osc = ac.createOscillator()
      const g = ac.createGain()
      osc.type = "sine"
      osc.frequency.setValueAtTime(p.hz, t)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(Math.max(0.0002, p.peak), t + p.attack)
      g.gain.exponentialRampToValueAtTime(0.0001, t + p.attack + p.decay)
      osc.connect(g).connect(ac.destination)
      osc.start(t)
      osc.stop(t + p.attack + p.decay + 0.1)
    }
  } catch {
    /* ignore */
  }
}

/* ── Rumori calibrati & Soundscape continui con fondo caldo anti-vuoto ──── */

function createNoiseBuffer(ac: AudioContext, seconds: number, kind: "pink" | "brown"): AudioBuffer {
  const length = Math.max(1, Math.floor(ac.sampleRate * seconds))
  const buffer = ac.createBuffer(1, length, ac.sampleRate)
  const data = buffer.getChannelData(0)

  if (kind === "pink") {
    let b0 = 0
    let b1 = 0
    let b2 = 0
    let b3 = 0
    let b4 = 0
    let b5 = 0
    let b6 = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.969 * b2 + white * 0.153852
      b3 = 0.8665 * b3 + white * 0.3104856
      b4 = 0.55 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.016898
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05
      b6 = white * 0.115926
    }
  } else {
    let last = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      data[i] = (last + 0.02 * white) / 1.02
      last = data[i]
      data[i] *= 0.82
    }
  }
  return buffer
}

export interface SoundscapeController {
  start: (id: MeditationSoundscapeId, volume: number, opts?: { keepWarmFloor?: boolean }) => void
  setVolume: (volume: number) => void
  stop: (fadeOutSec?: number) => void
}

const MAX_AMBIENT_CEILING = 0.28
const DUCK_TARGET = 0.28

export function createSoundscapeController(): SoundscapeController {
  let masterGain: GainNode | null = null
  let duckGain: GainNode | null = null
  let cleanupNodes: Array<() => void> = []
  let activeKey: string | null = null

  const applyDuck = (ducked: boolean) => {
    const ac = sharedCtx
    if (!duckGain || !ac) return
    try {
      const now = ac.currentTime
      duckGain.gain.cancelScheduledValues(now)
      duckGain.gain.setTargetAtTime(ducked ? DUCK_TARGET : 1.0, now, ducked ? 0.35 : 0.65)
    } catch {
      /* ignore */
    }
  }

  const stop = (fadeOutSec = 1.8) => {
    duckListeners.delete(applyDuck)
    const ac = sharedCtx
    const tc = Math.max(0.18, fadeOutSec / 3.2)
    if (masterGain && ac) {
      try {
        const now = ac.currentTime
        masterGain.gain.cancelScheduledValues(now)
        masterGain.gain.setTargetAtTime(0.0001, now, tc)
      } catch {
        /* ignore */
      }
    }
    const toClean = cleanupNodes
    cleanupNodes = []
    const prevGain = masterGain
    const prevDuck = duckGain
    masterGain = null
    duckGain = null
    activeKey = null
    const delayMs = Math.round(Math.max(700, fadeOutSec * 1150))
    window.setTimeout(() => {
      for (const fn of toClean) fn()
      try {
        prevDuck?.disconnect()
        prevGain?.disconnect()
      } catch {
        /* ignore */
      }
    }, delayMs)
  }

  const targetGainFor = (id: MeditationSoundscapeId, volume: number, keepWarmFloor: boolean) => {
    const clamped = Math.max(0, Math.min(1, volume))
    if (id === "silence") {
      return keepWarmFloor ? 0.014 : 0.0001
    }
    return Math.max(0.0001, clamped * MAX_AMBIENT_CEILING)
  }

  const start = (id: MeditationSoundscapeId, volume: number, opts?: { keepWarmFloor?: boolean }) => {
    const keepWarmFloor = Boolean(opts?.keepWarmFloor)
    const key = `${id}:${keepWarmFloor ? "floor" : "pure"}`

    if (id === "silence" && !keepWarmFloor) {
      stop(1.4)
      return
    }
    if (activeKey === key && masterGain) {
      const ac = sharedCtx
      if (ac) {
        try {
          masterGain.gain.setTargetAtTime(targetGainFor(id, volume, keepWarmFloor), ac.currentTime, 0.3)
        } catch {
          /* ignore */
        }
      }
      return
    }
    stop(0.9)
    const ac = getAudioContext()
    if (!ac) return

    const gain = ac.createGain()
    const duck = ac.createGain()
    gain.gain.setValueAtTime(0.0001, ac.currentTime)
    duck.gain.setValueAtTime(isVoiceCurrentlyPlaying ? DUCK_TARGET : 1.0, ac.currentTime)
    duck.connect(gain).connect(ac.destination)
    // Fade-in lento 1.8s: il fondo entra come un respiro morbido
    gain.gain.setTargetAtTime(targetGainFor(id, volume, keepWarmFloor), ac.currentTime, 0.6)

    masterGain = gain
    duckGain = duck
    activeKey = key
    duckListeners.add(applyDuck)

    if (id === "silence" && keepWarmFloor) {
      // Cuscinetto di stanza caldissimo e bassissimo (mai vuoto tecnico)
      const src = ac.createBufferSource()
      src.buffer = createNoiseBuffer(ac, 8, "brown")
      src.loop = true
      const lp = ac.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 220
      src.connect(lp).connect(duck)
      src.start()
      cleanupNodes.push(() => {
        try {
          src.stop()
          src.disconnect()
          lp.disconnect()
        } catch {
          /* ignore */
        }
      })
    } else if (id === "breath_harmony") {
      // Pad armonico dolce sincronizzato a un ciclo 4s inspiro ↑ / 6s espiro ↓ (10s totali)
      const lp = ac.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 340
      lp.Q.value = 0.6

      const swellGain = ac.createGain()
      swellGain.gain.value = 0.55
      lp.connect(swellGain).connect(duck)

      const freqs = [
        { hz: 174, vol: 0.34 },
        { hz: 261, vol: 0.18 },
        { hz: 348, vol: 0.08 },
      ]
      const oscs: OscillatorNode[] = []
      const oscGains: GainNode[] = []
      for (const f of freqs) {
        const o = ac.createOscillator()
        const g = ac.createGain()
        o.type = "sine"
        o.frequency.value = f.hz
        g.gain.value = f.vol
        o.connect(g).connect(lp)
        o.start()
        oscs.push(o)
        oscGains.push(g)
      }

      const air = ac.createBufferSource()
      air.buffer = createNoiseBuffer(ac, 10, "pink")
      air.loop = true
      const airGain = ac.createGain()
      airGain.gain.value = 0.2
      air.connect(airGain).connect(lp)
      air.start()

      const runCycle = () => {
        const now = ac.currentTime
        // Inspirazione 4s: apre filtro, alza dolcemente armonica e volume
        lp.frequency.cancelScheduledValues(now)
        lp.frequency.setValueAtTime(lp.frequency.value, now)
        lp.frequency.linearRampToValueAtTime(760, now + 4.0)
        lp.frequency.linearRampToValueAtTime(260, now + 10.0)

        swellGain.gain.cancelScheduledValues(now)
        swellGain.gain.setValueAtTime(swellGain.gain.value, now)
        swellGain.gain.linearRampToValueAtTime(0.88, now + 4.0)
        swellGain.gain.linearRampToValueAtTime(0.42, now + 10.0)

        oscs.forEach((o, idx) => {
          const base = freqs[idx]?.hz ?? 174
          o.frequency.cancelScheduledValues(now)
          o.frequency.setValueAtTime(o.frequency.value, now)
          o.frequency.linearRampToValueAtTime(base * 1.12, now + 4.0)
          o.frequency.linearRampToValueAtTime(base, now + 10.0)
        })
      }

      runCycle()
      const timerId = window.setInterval(runCycle, 10_000)

      cleanupNodes.push(() => {
        window.clearInterval(timerId)
        for (const o of oscs) {
          try {
            o.stop()
            o.disconnect()
          } catch {
            /* ignore */
          }
        }
        for (const g of oscGains) {
          try {
            g.disconnect()
          } catch {
            /* ignore */
          }
        }
        try {
          air.stop()
          air.disconnect()
          airGain.disconnect()
          lp.disconnect()
          swellGain.disconnect()
        } catch {
          /* ignore */
        }
      })
    } else if (id === "warm_rain") {
      const src = ac.createBufferSource()
      src.buffer = createNoiseBuffer(ac, 6, "pink")
      src.loop = true

      const lp = ac.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 1050

      const hp = ac.createBiquadFilter()
      hp.type = "highpass"
      hp.frequency.value = 165

      const lfo = ac.createOscillator()
      const lfoGain = ac.createGain()
      lfo.frequency.value = 0.08
      lfoGain.gain.value = 110
      lfo.connect(lfoGain).connect(lp.frequency)

      src.connect(hp).connect(lp).connect(duck)
      src.start()
      lfo.start()

      cleanupNodes.push(() => {
        try {
          src.stop()
          lfo.stop()
          src.disconnect()
          lfo.disconnect()
          hp.disconnect()
          lp.disconnect()
        } catch {
          /* ignore */
        }
      })
    } else if (id === "ocean_waves") {
      const src = ac.createBufferSource()
      src.buffer = createNoiseBuffer(ac, 10, "brown")
      src.loop = true

      const lp = ac.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 380

      const waveGain = ac.createGain()
      waveGain.gain.value = 0.56

      // Ciclo lento 10s (0.10 Hz) sincronizzato al respiro lento
      const lfo = ac.createOscillator()
      const lfoGain = ac.createGain()
      lfo.frequency.value = 0.1
      lfoGain.gain.value = 0.28
      lfo.connect(lfoGain).connect(waveGain.gain)

      const freqLfoGain = ac.createGain()
      freqLfoGain.gain.value = 190
      lfo.connect(freqLfoGain).connect(lp.frequency)

      src.connect(lp).connect(waveGain).connect(duck)
      src.start()
      lfo.start()

      cleanupNodes.push(() => {
        try {
          src.stop()
          lfo.stop()
          src.disconnect()
          lfo.disconnect()
          lp.disconnect()
          waveGain.disconnect()
        } catch {
          /* ignore */
        }
      })
    } else if (id === "om_drone") {
      const freqs = [
        { hz: 136.1, vol: 0.28 },
        { hz: 204.15, vol: 0.12 },
        { hz: 272.2, vol: 0.06 },
      ]
      const lp = ac.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 420
      lp.connect(duck)

      const oscs: OscillatorNode[] = []
      for (const f of freqs) {
        const o = ac.createOscillator()
        const g = ac.createGain()
        o.type = "sine"
        o.frequency.value = f.hz
        g.gain.value = f.vol
        o.connect(g).connect(lp)
        o.start()
        oscs.push(o)
      }

      cleanupNodes.push(() => {
        for (const o of oscs) {
          try {
            o.stop()
            o.disconnect()
          } catch {
            /* ignore */
          }
        }
        try {
          lp.disconnect()
        } catch {
          /* ignore */
        }
      })
    } else if (id === "binaural_theta") {
      const left = ac.createOscillator()
      const right = ac.createOscillator()
      const gL = ac.createGain()
      const gR = ac.createGain()
      left.type = "sine"
      right.type = "sine"
      left.frequency.value = 200
      right.frequency.value = 206
      gL.gain.value = 0.15
      gR.gain.value = 0.15

      if (typeof ac.createStereoPanner === "function") {
        const panL = ac.createStereoPanner()
        const panR = ac.createStereoPanner()
        panL.pan.value = -0.92
        panR.pan.value = 0.92
        left.connect(gL).connect(panL).connect(duck)
        right.connect(gR).connect(panR).connect(duck)
      } else {
        const merger = ac.createChannelMerger(2)
        left.connect(gL).connect(merger, 0, 0)
        right.connect(gR).connect(merger, 0, 1)
        merger.connect(duck)
      }

      left.start()
      right.start()

      cleanupNodes.push(() => {
        try {
          left.stop()
          right.stop()
          left.disconnect()
          right.disconnect()
          gL.disconnect()
          gR.disconnect()
        } catch {
          /* ignore */
        }
      })
    }
  }

  const setVolume = (volume: number) => {
    const ac = sharedCtx
    if (!masterGain || !ac || !activeKey) return
    if (activeKey.startsWith("silence:")) return
    const clamped = Math.max(0, Math.min(1, volume))
    try {
      masterGain.gain.setTargetAtTime(Math.max(0.0001, clamped * MAX_AMBIENT_CEILING), ac.currentTime, 0.2)
    } catch {
      /* ignore */
    }
  }

  return { start, setVolume, stop }
}

/* ── Motore sonoro sincronizzato al respiro guidato (sale ↑ / scende ↓) ─── */

export type BreathSoundPhaseKind = "inhale" | "double_inhale" | "hold" | "exhale" | "pause"

export interface BreathSoundController {
  start: (volume?: number) => void
  setPhase: (kind: BreathSoundPhaseKind, durationSec: number) => void
  setVolume: (volume: number) => void
  stop: () => void
}

export function createBreathSoundController(): BreathSoundController {
  let masterGain: GainNode | null = null
  let duckGain: GainNode | null = null
  let phaseGain: GainNode | null = null
  let lpFilter: BiquadFilterNode | null = null
  let oscs: OscillatorNode[] = []
  let baseFreqs: number[] = []
  let cleanupNodes: Array<() => void> = []
  let active = false

  const applyDuck = (ducked: boolean) => {
    const ac = sharedCtx
    if (!duckGain || !ac) return
    try {
      const now = ac.currentTime
      duckGain.gain.cancelScheduledValues(now)
      duckGain.gain.setTargetAtTime(ducked ? 0.3 : 1.0, now, ducked ? 0.22 : 0.45)
    } catch {
      /* ignore */
    }
  }

  const stop = () => {
    duckListeners.delete(applyDuck)
    const ac = sharedCtx
    if (masterGain && ac) {
      try {
        const now = ac.currentTime
        masterGain.gain.cancelScheduledValues(now)
        masterGain.gain.setTargetAtTime(0.0001, now, 0.35)
      } catch {
        /* ignore */
      }
    }
    const toClean = cleanupNodes
    cleanupNodes = []
    oscs = []
    baseFreqs = []
    const prevMaster = masterGain
    const prevDuck = duckGain
    const prevPhase = phaseGain
    const prevLp = lpFilter
    masterGain = null
    duckGain = null
    phaseGain = null
    lpFilter = null
    active = false
    window.setTimeout(() => {
      for (const fn of toClean) fn()
      try {
        prevLp?.disconnect()
        prevPhase?.disconnect()
        prevDuck?.disconnect()
        prevMaster?.disconnect()
      } catch {
        /* ignore */
      }
    }, 1350)
  }

  const start = (volume = 0.5) => {
    if (active && masterGain) {
      setVolume(volume)
      return
    }
    stop()
    const ac = getAudioContext()
    if (!ac) return

    const mGain = ac.createGain()
    const dGain = ac.createGain()
    const pGain = ac.createGain()
    const lp = ac.createBiquadFilter()

    lp.type = "lowpass"
    lp.frequency.value = 300
    lp.Q.value = 0.5

    pGain.gain.value = 0.55
    dGain.gain.setValueAtTime(isVoiceCurrentlyPlaying ? 0.3 : 1.0, ac.currentTime)
    mGain.gain.setValueAtTime(0.0001, ac.currentTime)

    lp.connect(pGain).connect(dGain).connect(mGain).connect(ac.destination)

    const clamped = Math.max(0.05, Math.min(1, volume))
    mGain.gain.setTargetAtTime(clamped * 0.22, ac.currentTime, 0.32)

    const harmonics = [
      { hz: 164.81, vol: 0.38 },
      { hz: 247.21, vol: 0.18 },
      { hz: 329.63, vol: 0.1 },
    ]
    const createdOscs: OscillatorNode[] = []
    for (const h of harmonics) {
      const o = ac.createOscillator()
      const g = ac.createGain()
      o.type = "sine"
      o.frequency.value = h.hz
      g.gain.value = h.vol
      o.connect(g).connect(lp)
      o.start()
      createdOscs.push(o)
      cleanupNodes.push(() => {
        try {
          o.stop()
          o.disconnect()
          g.disconnect()
        } catch {
          /* ignore */
        }
      })
    }

    const air = ac.createBufferSource()
    air.buffer = createNoiseBuffer(ac, 8, "pink")
    air.loop = true
    const airGain = ac.createGain()
    airGain.gain.value = 0.16
    air.connect(airGain).connect(lp)
    air.start()
    cleanupNodes.push(() => {
      try {
        air.stop()
        air.disconnect()
        airGain.disconnect()
      } catch {
        /* ignore */
      }
    })

    masterGain = mGain
    duckGain = dGain
    phaseGain = pGain
    lpFilter = lp
    oscs = createdOscs
    baseFreqs = harmonics.map((h) => h.hz)
    active = true
    duckListeners.add(applyDuck)
  }

  const setPhase = (kind: BreathSoundPhaseKind, durationSec: number) => {
    const ac = sharedCtx
    if (!active || !ac || !phaseGain || !lpFilter) return
    const dur = Math.max(0.4, durationSec)
    const now = ac.currentTime

    let targetRatio = 1.0
    let targetFreq = 280
    let targetGain = 0.55

    if (kind === "inhale") {
      targetRatio = 1.333 // Quarta giusta: salita calda e luminosa
      targetFreq = 860
      targetGain = 0.96
    } else if (kind === "double_inhale") {
      targetRatio = 1.45
      targetFreq = 980
      targetGain = 1.0
    } else if (kind === "hold") {
      targetRatio = 1.333
      targetFreq = 720
      targetGain = 0.78
    } else if (kind === "exhale") {
      targetRatio = 1.0 // Ritorno morbido alla tonica
      targetFreq = 260
      targetGain = 0.48
    } else if (kind === "pause") {
      targetRatio = 1.0
      targetFreq = 240
      targetGain = 0.4
    }

    try {
      lpFilter.frequency.cancelScheduledValues(now)
      lpFilter.frequency.setValueAtTime(lpFilter.frequency.value, now)
      lpFilter.frequency.linearRampToValueAtTime(targetFreq, now + dur)

      phaseGain.gain.cancelScheduledValues(now)
      phaseGain.gain.setValueAtTime(phaseGain.gain.value, now)
      phaseGain.gain.linearRampToValueAtTime(targetGain, now + dur)

      oscs.forEach((o, i) => {
        const base = baseFreqs[i] ?? 164.81
        o.frequency.cancelScheduledValues(now)
        o.frequency.setValueAtTime(o.frequency.value, now)
        o.frequency.linearRampToValueAtTime(base * targetRatio, now + dur)
      })
    } catch {
      /* ignore */
    }
  }

  const setVolume = (volume: number) => {
    const ac = sharedCtx
    if (!masterGain || !ac) return
    const clamped = Math.max(0.05, Math.min(1, volume))
    try {
      masterGain.gain.setTargetAtTime(clamped * 0.22, ac.currentTime, 0.18)
    } catch {
      /* ignore */
    }
  }

  return { start, setPhase, setVolume, stop }
}

/* ── Cache AudioBuffer & riproduzione voce anti-sobbalzo ────────────────── */

const MAX_BUFFER_CACHE = 64
const bufferCache = new Map<string, AudioBuffer>()
const inflightFetches = new Map<string, Promise<AudioBuffer | null>>()

let playbackToken = 0
let activeSource: AudioBufferSourceNode | null = null
let activeVoiceGain: GainNode | null = null
let activeFallbackAudio: HTMLAudioElement | null = null
let activeSequenceTimer: number | null = null
let isSequenceActive = false

/** Ritorna true se una clip vocale o sequenza di rientro è attualmente in riproduzione. */
export function isMeditationVoiceActive(): boolean {
  return isVoiceCurrentlyPlaying || isSequenceActive || activeSource != null || activeFallbackAudio != null
}

function clearSequenceTimer() {
  if (activeSequenceTimer != null) {
    window.clearTimeout(activeSequenceTimer)
    activeSequenceTimer = null
  }
}

async function loadVoiceBuffer(url: string, ac: AudioContext): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(url)
  if (cached) {
    bufferCache.delete(url)
    bufferCache.set(url, cached)
    return cached
  }
  const existing = inflightFetches.get(url)
  if (existing) return existing

  const promise = (async () => {
    try {
      const res = await fetch(url, { cache: "default" })
      if (!res.ok) return null
      const arrayBuf = await res.arrayBuffer()
      const decoded = await ac.decodeAudioData(arrayBuf.slice(0))
      if (bufferCache.size >= MAX_BUFFER_CACHE) {
        const oldestKey = bufferCache.keys().next().value
        if (oldestKey) bufferCache.delete(oldestKey)
      }
      bufferCache.set(url, decoded)
      return decoded
    } catch {
      return null
    } finally {
      inflightFetches.delete(url)
    }
  })()

  inflightFetches.set(url, promise)
  return promise
}

export function preloadMeditationVoiceClips(voiceId: MeditationVoiceId, clipIds: string[]): void {
  const ac = getAudioContext()
  if (!ac) return
  for (const clipId of clipIds) {
    const url = getMeditationClipUrl(voiceId, clipId)
    if (!bufferCache.has(url)) {
      void loadVoiceBuffer(url, ac)
    }
  }
}

function stopActiveVoiceNodes(fadeOutSec = 0.28) {
  clearSequenceTimer()
  const prevSrc = activeSource
  const prevGain = activeVoiceGain
  activeSource = null
  activeVoiceGain = null

  if (prevSrc && prevGain && sharedCtx) {
    try {
      const now = sharedCtx.currentTime
      prevGain.gain.cancelScheduledValues(now)
      prevGain.gain.setTargetAtTime(0.0001, now, Math.max(0.04, fadeOutSec / 3))
      prevSrc.stop(now + fadeOutSec + 0.06)
    } catch {
      try {
        prevSrc.stop()
      } catch {
        /* ignore */
      }
    }
    window.setTimeout(() => {
      try {
        prevSrc.disconnect()
        prevGain.disconnect()
      } catch {
        /* ignore */
      }
    }, Math.round((fadeOutSec + 0.16) * 1000))
  } else if (prevSrc) {
    try {
      prevSrc.stop()
      prevSrc.disconnect()
    } catch {
      /* ignore */
    }
  }

  if (activeFallbackAudio) {
    try {
      activeFallbackAudio.pause()
      activeFallbackAudio.currentTime = 0
    } catch {
      /* ignore */
    }
    activeFallbackAudio = null
  }
}

function sleepWithToken(ms: number, token: number): Promise<boolean> {
  if (ms <= 0) return Promise.resolve(token === playbackToken)
  return new Promise((resolve) => {
    clearSequenceTimer()
    activeSequenceTimer = window.setTimeout(() => {
      activeSequenceTimer = null
      resolve(token === playbackToken)
    }, ms)
  })
}

function playHtmlAudioFallback(
  url: string,
  volume: number,
  fadeInSec: number,
  token: number,
  keepDuckingOnEnd: boolean,
  onStart?: () => void,
  onEnd?: () => void,
): Promise<boolean> {
  if (typeof window === "undefined" || typeof Audio === "undefined") return Promise.resolve(false)
  return new Promise((resolve) => {
    try {
      const audio = new Audio(url)
      const targetVol = Math.max(0.05, Math.min(1, volume))
      audio.volume = Math.max(0.01, targetVol * 0.2)
      audio.preload = "auto"
      activeFallbackAudio = audio

      let fadeTimer: number | null = null
      const finish = (ok: boolean) => {
        if (fadeTimer != null) window.clearInterval(fadeTimer)
        if (activeFallbackAudio === audio) activeFallbackAudio = null
        if (token === playbackToken) {
          if (!keepDuckingOnEnd) setVoiceDucking(false)
          onEnd?.()
        }
        resolve(ok)
      }

      audio.addEventListener("ended", () => finish(true), { once: true })
      audio.addEventListener("error", () => finish(false), { once: true })
      audio
        .play()
        .then(() => {
          if (token !== playbackToken) {
            audio.pause()
            resolve(false)
            return
          }
          setVoiceDucking(true)
          onStart?.()
          const steps = Math.max(4, Math.round(fadeInSec * 12))
          let step = 0
          fadeTimer = window.setInterval(() => {
            step += 1
            const p = Math.min(1, step / steps)
            audio.volume = Math.max(0.01, targetVol * (0.2 + 0.8 * p))
            if (p >= 1 && fadeTimer != null) {
              window.clearInterval(fadeTimer)
              fadeTimer = null
            }
          }, Math.max(30, Math.round((fadeInSec * 1000) / steps)))
        })
        .catch(() => finish(false))
    } catch {
      resolve(false)
    }
  })
}

export function stopSpeaking() {
  playbackToken += 1
  isSequenceActive = false
  stopActiveVoiceNodes(0.32)
  setVoiceDucking(false)
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    /* ignore */
  }
}

function playSingleClipWithToken(opts: {
  clipId: string
  voiceId: MeditationVoiceId
  volume: number
  fadeInSec: number
  fadeOutSec: number
  startGainRatio: number
  token: number
  keepDuckingOnEnd: boolean
  fallbackText?: string
  onStart?: () => void
}): Promise<boolean> {
  return new Promise((resolve) => {
    void (async () => {
      if (opts.token !== playbackToken) {
        resolve(false)
        return
      }
      const url = getMeditationClipUrl(opts.voiceId, opts.clipId)
      const ac = getAudioContext()
      if (ac) {
        const buffer = await loadVoiceBuffer(url, ac)
        if (opts.token !== playbackToken) {
          resolve(false)
          return
        }
        if (buffer) {
          try {
            if (ac.state === "suspended") {
              await ac.resume().catch(() => undefined)
            }
            if (opts.token !== playbackToken) {
              resolve(false)
              return
            }

            const src = ac.createBufferSource()
            const gain = ac.createGain()
            src.buffer = buffer

            const now = ac.currentTime
            const dur = Math.max(0.15, buffer.duration)
            const safeFadeIn = Math.min(opts.fadeInSec, dur * 0.45)
            const safeFadeOut = Math.min(opts.fadeOutSec, dur * 0.45)
            const startVol = Math.max(0.0001, opts.volume * Math.max(0.05, Math.min(0.6, opts.startGainRatio)))

            // Inviluppo anti-sobbalzo: attacco morbido + coda morbida
            gain.gain.setValueAtTime(0.0001, now)
            gain.gain.linearRampToValueAtTime(startVol, now + 0.04)
            gain.gain.linearRampToValueAtTime(opts.volume, now + Math.max(0.06, safeFadeIn))

            const fadeOutStart = now + Math.max(safeFadeIn + 0.02, dur - safeFadeOut)
            if (fadeOutStart < now + dur) {
              gain.gain.setValueAtTime(opts.volume, fadeOutStart)
              gain.gain.linearRampToValueAtTime(0.0001, now + dur)
            }

            src.connect(gain).connect(ac.destination)
            activeSource = src
            activeVoiceGain = gain
            setVoiceDucking(true)
            opts.onStart?.()

            src.onended = () => {
              if (activeSource === src) {
                activeSource = null
                activeVoiceGain = null
              }
              try {
                src.disconnect()
                gain.disconnect()
              } catch {
                /* ignore */
              }
              if (opts.token === playbackToken && !opts.keepDuckingOnEnd) {
                setVoiceDucking(false)
              }
              resolve(true)
            }
            src.start(now)
            return
          } catch {
            /* fallback sotto */
          }
        }
      }

      if (opts.token !== playbackToken) {
        resolve(false)
        return
      }
      const playedFallback = await playHtmlAudioFallback(
        url,
        opts.volume,
        opts.fadeInSec,
        opts.token,
        opts.keepDuckingOnEnd,
        opts.onStart,
      )
      if (playedFallback || opts.token !== playbackToken) {
        resolve(playedFallback)
        return
      }

      if (opts.fallbackText) {
        await new Promise<void>((res) => {
          speakItalianCue(opts.fallbackText!, {
            keepToken: opts.token,
            keepDuckingOnEnd: opts.keepDuckingOnEnd,
            volume: opts.volume,
            onStart: opts.onStart,
            onEnd: res,
          })
        })
        resolve(true)
        return
      }
      if (!opts.keepDuckingOnEnd && opts.token === playbackToken) {
        setVoiceDucking(false)
      }
      resolve(false)
    })()
  })
}

export async function playMeditationVoiceClip(opts: {
  clipId: string
  voiceId?: MeditationVoiceId
  volume?: number
  fadeInSec?: number
  fadeOutSec?: number
  startGainRatio?: number
  preEntryCue?: boolean
  fallbackText?: string
  onStart?: () => void
  onEnd?: () => void
}): Promise<void> {
  if (typeof window === "undefined") return
  const voiceId = opts.voiceId ?? DEFAULT_MEDITATION_VOICE
  const volume = Math.max(0.15, Math.min(1, opts.volume ?? 0.85))
  const isBreathCue = opts.clipId.startsWith("breath_") && opts.clipId !== "breath_done"
  const fadeInSec = opts.fadeInSec ?? (isBreathCue ? 0.18 : 1.2)
  const fadeOutSec = opts.fadeOutSec ?? (isBreathCue ? 0.15 : 0.75)
  const startGainRatio = opts.startGainRatio ?? (isBreathCue ? 0.35 : 0.2)

  const token = ++playbackToken
  stopActiveVoiceNodes(isBreathCue ? 0.1 : 0.25)
  if ("speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      /* ignore */
    }
  }

  if (opts.preEntryCue) {
    setVoiceDucking(true)
    const ac = getAudioContext()
    if (ac) playSoftPreEntryCue(ac, volume)
    const ok = await sleepWithToken(1350, token)
    if (!ok) return
  }

  await playSingleClipWithToken({
    clipId: opts.clipId,
    voiceId,
    volume,
    fadeInSec,
    fadeOutSec,
    startGainRatio,
    token,
    keepDuckingOnEnd: false,
    fallbackText: opts.fallbackText,
    onStart: opts.onStart,
  })
  if (token === playbackToken) {
    setVoiceDucking(false)
    opts.onEnd?.()
  }
}

export interface VoiceSequenceItem {
  clipId: string
  volumeMultiplier?: number
  fadeInSec?: number
  fadeOutSec?: number
  startGainRatio?: number
  pauseAfterMs?: number
  fallbackText?: string
}

/**
 * Riproduce una sequenza fluida sotto un unico token e un unico ducking continuo:
 * es. segnale morbido → frase di rientro calma → pausa naturale → guida principale.
 */
export async function playMeditationVoiceSequence(opts: {
  items: VoiceSequenceItem[]
  voiceId?: MeditationVoiceId
  volume?: number
  preEntryCue?: boolean
  onStart?: () => void
  onEnd?: () => void
}): Promise<void> {
  if (typeof window === "undefined" || opts.items.length === 0) return
  const voiceId = opts.voiceId ?? DEFAULT_MEDITATION_VOICE
  const baseVolume = Math.max(0.15, Math.min(1, opts.volume ?? 0.85))
  const token = ++playbackToken

  stopActiveVoiceNodes(0.28)
  if ("speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      /* ignore */
    }
  }

  // Abbassa il soundscape in anticipo prima ancora del segnale di rientro
  isSequenceActive = true
  setVoiceDucking(true)

  if (opts.preEntryCue) {
    const ac = getAudioContext()
    if (ac) playSoftPreEntryCue(ac, baseVolume)
    const ok = await sleepWithToken(1350, token)
    if (!ok) {
      if (token === playbackToken) isSequenceActive = false
      return
    }
  }

  for (let i = 0; i < opts.items.length; i++) {
    if (token !== playbackToken) return
    const item = opts.items[i]!
    const isLast = i === opts.items.length - 1
    const clipVol = Math.max(0.15, Math.min(1, baseVolume * (item.volumeMultiplier ?? 1)))

    await playSingleClipWithToken({
      clipId: item.clipId,
      voiceId,
      volume: clipVol,
      fadeInSec: item.fadeInSec ?? (i === 0 ? 1.3 : 0.95),
      fadeOutSec: item.fadeOutSec ?? 0.78,
      startGainRatio: item.startGainRatio ?? 0.2,
      token,
      keepDuckingOnEnd: !isLast,
      fallbackText: item.fallbackText,
      onStart: i === 0 ? opts.onStart : undefined,
    })

    if (!isLast && token === playbackToken) {
      const ok = await sleepWithToken(item.pauseAfterMs ?? 650, token)
      if (!ok) {
        if (token === playbackToken) isSequenceActive = false
        return
      }
    }
  }

  if (token === playbackToken) {
    isSequenceActive = false
    setVoiceDucking(false)
    opts.onEnd?.()
  }
}

export function playBreathingVoiceCue(
  phaseLabel: string,
  opts?: { voiceId?: MeditationVoiceId; volume?: number },
): void {
  const clipId = getBreathingClipId(phaseLabel)
  if (!clipId) return
  const isDone = clipId === "breath_done"
  void playMeditationVoiceClip({
    clipId,
    voiceId: opts?.voiceId,
    volume: isDone ? (opts?.volume ?? 0.85) : Math.min(0.88, opts?.volume ?? 0.82),
    fadeInSec: isDone ? 0.85 : 0.18,
    fadeOutSec: isDone ? 0.7 : 0.15,
    startGainRatio: isDone ? 0.22 : 0.38,
  })
}

export function speakItalianCue(
  text: string,
  hooks?: {
    keepToken?: number
    keepDuckingOnEnd?: boolean
    volume?: number
    onStart?: () => void
    onEnd?: () => void
  },
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    hooks?.onEnd?.()
    return
  }
  try {
    const token = hooks?.keepToken ?? ++playbackToken
    if (hooks?.keepToken == null) stopActiveVoiceNodes(0.12)
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = "it-IT"
    utter.rate = 0.84
    utter.pitch = 0.96
    utter.volume = Math.max(0.2, Math.min(1, hooks?.volume ?? 0.82))
    const voices = window.speechSynthesis.getVoices()
    const italian =
      voices.find((v) => v.lang.toLowerCase().startsWith("it") && /premium|enhanced|natural|alice|federica|isabella/i.test(v.name)) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("it"))
    if (italian) utter.voice = italian
    utter.onstart = () => {
      if (token === playbackToken) {
        setVoiceDucking(true)
        hooks?.onStart?.()
      }
    }
    const finish = () => {
      if (token === playbackToken) {
        if (!hooks?.keepDuckingOnEnd) setVoiceDucking(false)
        hooks?.onEnd?.()
      }
    }
    utter.onend = finish
    utter.onerror = finish
    window.speechSynthesis.speak(utter)
  } catch {
    if (!hooks?.keepDuckingOnEnd) setVoiceDucking(false)
    hooks?.onEnd?.()
  }
}
