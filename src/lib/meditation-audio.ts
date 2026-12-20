"use client"

/**
 * Motore audio procedurale Web Audio per la Meditazione (zero MP3 esterni):
 *  - Campane tibetane multi-parziali (inizio, intervallo, chiusura tripla)
 *  - 4 soundscape continui (Pioggia morbida, Onde lente, Bordone 136 Hz, Theta 6 Hz)
 *  - Guida vocale italiana opzionale via Web Speech API
 */
import type { MeditationSoundscapeId } from "@/features/mental/engine/meditation"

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

function strikeTibetanBowl(ac: AudioContext, startAt: number, baseFreq: number, peakGain: number, duration: number) {
  // Parziali inarmoniche tipiche di una campana tibetana battuta con percussore morbido
  const partials: Array<{ ratio: number; gain: number; decay: number }> = [
    { ratio: 1, gain: 1, decay: duration },
    { ratio: 2.71, gain: 0.34, decay: duration * 0.72 },
    { ratio: 5.09, gain: 0.14, decay: duration * 0.45 },
    { ratio: 1.003, gain: 0.35, decay: duration * 0.92 }, // lieve battimento caldo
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
      // Triplo rintocco morbido di chiusura
      strikeTibetanBowl(ac, t, 216, 0.14, 4.4)
      strikeTibetanBowl(ac, t + 1.15, 216, 0.12, 4.4)
      strikeTibetanBowl(ac, t + 2.35, 192, 0.16, 6.2)
    }
  } catch {
    /* audio non disponibile */
  }
}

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
  let cleanupNodes: Array<() => void> = []
  let activeId: MeditationSoundscapeId | null = null

  const stop = () => {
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
    masterGain = null
    activeId = null
    window.setTimeout(() => {
      for (const fn of toClean) fn()
      try {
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
    const clamped = Math.max(0, Math.min(1, volume))
    gain.gain.setValueAtTime(0.0001, ac.currentTime)
    gain.connect(ac.destination)
    gain.gain.setTargetAtTime(Math.max(0.0001, clamped * 0.45), ac.currentTime, 0.35)

    masterGain = gain
    activeId = id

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

      src.connect(hp).connect(lp).connect(gain)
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
      lfo.frequency.value = 0.11 // ciclo onda ~9 secondi
      lfoGain.gain.value = 0.4
      lfo.connect(lfoGain).connect(waveGain.gain)

      const freqLfoGain = ac.createGain()
      freqLfoGain.gain.value = 240
      lfo.connect(freqLfoGain).connect(lp.frequency)

      src.connect(lp).connect(waveGain).connect(gain)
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
      lp.connect(gain)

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
      right.frequency.value = 206 // 6 Hz Theta beat
      gL.gain.value = 0.16
      gR.gain.value = 0.16

      if (typeof ac.createStereoPanner === "function") {
        const panL = ac.createStereoPanner()
        const panR = ac.createStereoPanner()
        panL.pan.value = -0.95
        panR.pan.value = 0.95
        left.connect(gL).connect(panL).connect(gain)
        right.connect(gR).connect(panR).connect(gain)
      } else {
        const merger = ac.createChannelMerger(2)
        left.connect(gL).connect(merger, 0, 0)
        right.connect(gR).connect(merger, 0, 1)
        merger.connect(gain)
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

export function stopSpeaking() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    /* ignore */
  }
}

export function speakItalianCue(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return
  try {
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
    window.speechSynthesis.speak(utter)
  } catch {
    /* speech synthesis non disponibile */
  }
}
