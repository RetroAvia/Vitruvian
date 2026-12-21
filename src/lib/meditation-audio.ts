"use client"

/**
 * Motore audio da studio per la Meditazione e il Respiro (100% locale/offline):
 *  - Campane tibetane multi-parziali (inizio, intervallo, chiusura tripla)
 *  - 4 soundscape continui con ducking automatico morbido durante la voce
 *  - Due voci italiane calme pre-generate (Aura & Enea) riprodotte via Web Audio
 *    con cache AudioBuffer in memoria, preload e fallback graceful
 */
import type { MeditationSoundscapeId } from "@/features/mental/engine/meditation"

export type MeditationVoiceId = "aura" | "enea"

export const DEFAULT_MEDITATION_VOICE: MeditationVoiceId = "aura"

export interface MeditationVoiceMeta {
  id: MeditationVoiceId
  label: string
  subtitle: string
  description: string
}

export const MEDITATION_VOICES: MeditationVoiceMeta[] = [
  {
    id: "aura",
    label: "Aura",
    subtitle: "Calda · Femminile",
    description: "Voce morbida e avvolgente, ideale per mindfulness, body scan e sonno.",
  },
  {
    id: "enea",
    label: "Enea",
    subtitle: "Profonda · Maschile",
    description: "Timbro calmo e radicato, ideale per focus, Samatha e visualizzazione.",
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

export function getMeditationCueClipId(programId: string, stepIndex: number): string {
  return `${programId}_${stepIndex}`
}

export function getMeditationClipUrl(voiceId: MeditationVoiceId, clipId: string): string {
  return `/audio/meditation/${voiceId}/${clipId}.mp3`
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

/* ── Ducking automatico soundscape quando parla la voce guida ───────────── */

type DuckListener = (ducked: boolean) => void
const duckListeners = new Set<DuckListener>()
let isVoiceCurrentlyPlaying = false

function setVoiceDucking(ducked: boolean) {
  if (isVoiceCurrentlyPlaying === ducked) return
  isVoiceCurrentlyPlaying = ducked
  for (const listener of duckListeners) listener(ducked)
}

/* ── Campane tibetane procedurali ───────────────────────────────────────── */

function strikeTibetanBowl(ac: AudioContext, startAt: number, baseFreq: number, peakGain: number, duration: number) {
  const partials: Array<{ ratio: number; gain: number; decay: number }> = [
    { ratio: 1, gain: 1, decay: duration },
    { ratio: 2.71, gain: 0.34, decay: duration * 0.72 },
    { ratio: 5.09, gain: 0.14, decay: duration * 0.45 },
    { ratio: 1.003, gain: 0.35, decay: duration * 0.92 },
  ]

  for (const p of partials) {
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.type = "sine"
    osc.frequency.setValueAtTime(baseFreq * p.ratio, startAt)
    g.gain.setValueAtTime(0.0001, startAt)
    g.gain.exponentialRampToValueAtTime(peakGain * p.gain, startAt + 0.025)
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + p.decay)
    osc.connect(g).connect(ac.destination)
    osc.start(startAt)
    osc.stop(startAt + p.decay + 0.05)
  }
}

export function playMeditationBell(kind: "start" | "interval" | "end") {
  const ac = getAudioContext()
  if (!ac) return
  try {
    const t = ac.currentTime + 0.02
    if (kind === "start") {
      strikeTibetanBowl(ac, t, 216, 0.16, 5.2)
    } else if (kind === "interval") {
      strikeTibetanBowl(ac, t, 288, 0.1, 3.6)
    } else {
      strikeTibetanBowl(ac, t, 216, 0.14, 4.4)
      strikeTibetanBowl(ac, t + 1.15, 216, 0.12, 4.4)
      strikeTibetanBowl(ac, t + 2.35, 192, 0.16, 6.2)
    }
  } catch {
    /* audio non disponibile */
  }
}

/* ── Soundscape continui con duckGain indipendente ──────────────────────── */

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
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055
      b6 = white * 0.115926
    }
  } else {
    let last = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      data[i] = (last + 0.02 * white) / 1.02
      last = data[i]
      data[i] *= 0.85
    }
  }
  return buffer
}

export interface SoundscapeController {
  start: (id: MeditationSoundscapeId, volume: number) => void
  setVolume: (volume: number) => void
  stop: () => void
}

export function createSoundscapeController(): SoundscapeController {
  let masterGain: GainNode | null = null
  let duckGain: GainNode | null = null
  let cleanupNodes: Array<() => void> = []
  let activeId: MeditationSoundscapeId | null = null

  const applyDuck = (ducked: boolean) => {
    const ac = sharedCtx
    if (!duckGain || !ac) return
    try {
      const now = ac.currentTime
      duckGain.gain.cancelScheduledValues(now)
      duckGain.gain.setTargetAtTime(ducked ? 0.42 : 1.0, now, ducked ? 0.14 : 0.35)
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
        masterGain.gain.setTargetAtTime(0.0001, now, 0.18)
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
    activeId = null
    window.setTimeout(() => {
      for (const fn of toClean) fn()
      try {
        prevDuck?.disconnect()
        prevGain?.disconnect()
      } catch {
        /* ignore */
      }
    }, 650)
  }

  const start = (id: MeditationSoundscapeId, volume: number) => {
    if (id === "silence") {
      stop()
      return
    }
    if (activeId === id && masterGain) {
      setVolume(volume)
      return
    }
    stop()
    const ac = getAudioContext()
    if (!ac) return

    const gain = ac.createGain()
    const duck = ac.createGain()
    const clamped = Math.max(0, Math.min(1, volume))
    gain.gain.setValueAtTime(0.0001, ac.currentTime)
    duck.gain.setValueAtTime(isVoiceCurrentlyPlaying ? 0.42 : 1.0, ac.currentTime)
    duck.connect(gain).connect(ac.destination)
    gain.gain.setTargetAtTime(Math.max(0.0001, clamped * 0.45), ac.currentTime, 0.35)

    masterGain = gain
    duckGain = duck
    activeId = id
    duckListeners.add(applyDuck)

    if (id === "warm_rain") {
      const src = ac.createBufferSource()
      src.buffer = createNoiseBuffer(ac, 6, "pink")
      src.loop = true

      const lp = ac.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 1150

      const hp = ac.createBiquadFilter()
      hp.type = "highpass"
      hp.frequency.value = 180

      const lfo = ac.createOscillator()
      const lfoGain = ac.createGain()
      lfo.frequency.value = 0.08
      lfoGain.gain.value = 140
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
      src.buffer = createNoiseBuffer(ac, 8, "brown")
      src.loop = true

      const lp = ac.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 420

      const waveGain = ac.createGain()
      waveGain.gain.value = 0.55

      const lfo = ac.createOscillator()
      const lfoGain = ac.createGain()
      lfo.frequency.value = 0.11
      lfoGain.gain.value = 0.4
      lfo.connect(lfoGain).connect(waveGain.gain)

      const freqLfoGain = ac.createGain()
      freqLfoGain.gain.value = 240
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
        { hz: 272.2, vol: 0.08 },
      ]
      const lp = ac.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 460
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
      gL.gain.value = 0.16
      gR.gain.value = 0.16

      if (typeof ac.createStereoPanner === "function") {
        const panL = ac.createStereoPanner()
        const panR = ac.createStereoPanner()
        panL.pan.value = -0.95
        panR.pan.value = 0.95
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
    if (!masterGain || !ac) return
    const clamped = Math.max(0, Math.min(1, volume))
    try {
      masterGain.gain.setTargetAtTime(Math.max(0.0001, clamped * 0.45), ac.currentTime, 0.15)
    } catch {
      /* ignore */
    }
  }

  return { start, setVolume, stop }
}

/* ── Cache AudioBuffer & riproduzione voce studio ───────────────────────── */

const MAX_BUFFER_CACHE = 48
const bufferCache = new Map<string, AudioBuffer>()
const inflightFetches = new Map<string, Promise<AudioBuffer | null>>()

let playbackToken = 0
let activeSource: AudioBufferSourceNode | null = null
let activeVoiceGain: GainNode | null = null
let activeFallbackAudio: HTMLAudioElement | null = null

async function loadVoiceBuffer(url: string, ac: AudioContext): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(url)
  if (cached) {
    // Refresh LRU order
    bufferCache.delete(url)
    bufferCache.set(url, cached)
    return cached
  }
  const existing = inflightFetches.get(url)
  if (existing) return existing

  const promise = (async () => {
    try {
      const res = await fetch(url, { cache: "force-cache" })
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

function stopActiveVoiceNodes(fadeOutSec = 0.12) {
  const prevSrc = activeSource
  const prevGain = activeVoiceGain
  activeSource = null
  activeVoiceGain = null

  if (prevSrc && prevGain && sharedCtx) {
    try {
      const now = sharedCtx.currentTime
      prevGain.gain.cancelScheduledValues(now)
      prevGain.gain.setTargetAtTime(0.0001, now, Math.max(0.02, fadeOutSec / 3))
      prevSrc.stop(now + fadeOutSec + 0.04)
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
    }, Math.round((fadeOutSec + 0.12) * 1000))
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

function playHtmlAudioFallback(
  url: string,
  volume: number,
  token: number,
  onStart?: () => void,
  onEnd?: () => void,
): Promise<boolean> {
  if (typeof window === "undefined" || typeof Audio === "undefined") return Promise.resolve(false)
  return new Promise((resolve) => {
    try {
      const audio = new Audio(url)
      audio.volume = Math.max(0, Math.min(1, volume))
      audio.preload = "auto"
      activeFallbackAudio = audio

      const finish = (ok: boolean) => {
        if (activeFallbackAudio === audio) activeFallbackAudio = null
        if (token === playbackToken) {
          setVoiceDucking(false)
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
        })
        .catch(() => finish(false))
    } catch {
      resolve(false)
    }
  })
}

export function stopSpeaking() {
  playbackToken += 1
  stopActiveVoiceNodes(0.1)
  setVoiceDucking(false)
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    /* ignore */
  }
}

export async function playMeditationVoiceClip(opts: {
  clipId: string
  voiceId?: MeditationVoiceId
  volume?: number
  fallbackText?: string
  onStart?: () => void
  onEnd?: () => void
}): Promise<void> {
  if (typeof window === "undefined") return
  const voiceId = opts.voiceId ?? DEFAULT_MEDITATION_VOICE
  const volume = Math.max(0.05, Math.min(1, opts.volume ?? 0.85))
  const url = getMeditationClipUrl(voiceId, opts.clipId)

  const token = ++playbackToken
  stopActiveVoiceNodes(0.12)
  if ("speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      /* ignore */
    }
  }

  const ac = getAudioContext()
  if (ac) {
    const buffer = await loadVoiceBuffer(url, ac)
    if (token !== playbackToken) return
    if (buffer) {
      try {
        if (ac.state === "suspended") {
          await ac.resume().catch(() => undefined)
        }
        if (token !== playbackToken) return

        const src = ac.createBufferSource()
        const gain = ac.createGain()
        src.buffer = buffer
        gain.gain.setValueAtTime(0.0001, ac.currentTime)
        gain.gain.linearRampToValueAtTime(volume, ac.currentTime + 0.025)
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
          if (token === playbackToken) {
            setVoiceDucking(false)
            opts.onEnd?.()
          }
        }
        src.start()
        return
      } catch {
        /* fallback sotto */
      }
    }
  }

  if (token !== playbackToken) return
  const playedFallback = await playHtmlAudioFallback(url, volume, token, opts.onStart, opts.onEnd)
  if (playedFallback || token !== playbackToken) return

  if (opts.fallbackText) {
    speakItalianCue(opts.fallbackText, { onStart: opts.onStart, onEnd: opts.onEnd })
  } else {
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
  void playMeditationVoiceClip({
    clipId,
    voiceId: opts?.voiceId,
    volume: opts?.volume,
  })
}

export function speakItalianCue(
  text: string,
  hooks?: { onStart?: () => void; onEnd?: () => void },
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    hooks?.onEnd?.()
    return
  }
  try {
    const token = ++playbackToken
    stopActiveVoiceNodes(0.08)
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = "it-IT"
    utter.rate = 0.86
    utter.pitch = 0.96
    utter.volume = 0.85
    const voices = window.speechSynthesis.getVoices()
    const italian =
      voices.find((v) => v.lang.toLowerCase().startsWith("it") && /premium|enhanced|natural|alice|federica|luca/i.test(v.name)) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("it"))
    if (italian) utter.voice = italian
    utter.onstart = () => {
      if (token === playbackToken) {
        setVoiceDucking(true)
        hooks?.onStart?.()
      }
    }
    utter.onend = () => {
      if (token === playbackToken) {
        setVoiceDucking(false)
        hooks?.onEnd?.()
      }
    }
    utter.onerror = () => {
      if (token === playbackToken) {
        setVoiceDucking(false)
        hooks?.onEnd?.()
      }
    }
    window.speechSynthesis.speak(utter)
  } catch {
    setVoiceDucking(false)
    hooks?.onEnd?.()
  }
}
