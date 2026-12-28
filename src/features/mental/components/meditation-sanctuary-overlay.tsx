"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import { AudioLines, CheckCircle2, LoaderCircle, Pause, Play, Square, Volume2, VolumeX, X } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useWakeLock } from "@/features/training/components/player-timers"
import {
  createSoundscapeController,
  getPrepClipId,
  getReentryClipId,
  isMeditationVoiceActive,
  playMeditationBell,
  playMeditationVoiceClip,
  playMeditationVoiceSequence,
  stopSpeaking,
  unlockMeditationAudio,
  type MeditationVoiceId,
  type SoundscapeController,
  type VoiceSequenceItem,
} from "@/lib/meditation-audio"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"

import { useLogMeditationSession } from "../api/mental"
import {
  computeIntervalBellSeconds,
  getActiveMeditationStep,
  mapStress10To5,
  MEDITATION_LEVELS,
  resolveMeditationTimeline,
  SHARED_MEDITATION_TEXTS,
  type MeditationEyeMode,
  type MeditationIntervalBell,
  type MeditationProgram,
  type MeditationSoundscapeId,
} from "../engine/meditation"
import { ACCENT_RING, EyeModeSelector, formatClock, Scale10Picker } from "./meditation-shared"

export interface MeditationSanctuaryOverlayProps {
  program: MeditationProgram
  durationMin: number
  soundscape: MeditationSoundscapeId
  volume: number
  intervalBell: MeditationIntervalBell
  bellsEnabled: boolean
  prepEnabled: boolean
  voiceId: MeditationVoiceId
  voicePrefEnabled: boolean
  voiceVolume: number
  eyeMode: MeditationEyeMode
  stressBefore: number
  focusBefore: number
  sleepBefore: number
  onChangeEyeMode: (next: MeditationEyeMode) => void
  onToggleVoicePref: (next: boolean) => void
  onClose: () => void
}

export function MeditationSanctuaryOverlay({
  program,
  durationMin,
  soundscape,
  volume,
  intervalBell,
  bellsEnabled,
  prepEnabled,
  voiceId,
  voicePrefEnabled,
  voiceVolume,
  eyeMode,
  stressBefore,
  focusBefore,
  sleepBefore,
  onChangeEyeMode,
  onToggleVoicePref,
  onClose,
}: MeditationSanctuaryOverlayProps) {
  const logMeditation = useLogMeditationSession()

  const voiceEnabled = voicePrefEnabled && !program.isSilentTimer
  const isSleepProgram = Boolean(program.disableEndBellByDefault)

  const [stage, setStage] = useState<"prep" | "running" | "paused" | "reflect">(() =>
    prepEnabled ? "prep" : "running",
  )
  const [prepLeft, setPrepLeft] = useState(() => (voiceEnabled ? 30 : 12))
  const [elapsedSec, setElapsedSec] = useState(0)
  const [soundMuted, setSoundMuted] = useState(false)
  const [reflectionNote, setReflectionNote] = useState("")

  const [stressAfter, setStressAfter] = useState(() => Math.max(1, stressBefore - 2))
  const [focusAfter, setFocusAfter] = useState(() => Math.min(10, focusBefore + 1))
  const [sleepAfter, setSleepAfter] = useState(() => Math.min(10, sleepBefore + (isSleepProgram ? 2 : 1)))

  useWakeLock(stage === "prep" || stage === "running")

  const totalSec = durationMin * 60
  const timeline = useMemo(
    () => resolveMeditationTimeline(program, totalSec, { eyeMode }),
    [program, totalSec, eyeMode],
  )
  const bellTargets = useMemo(() => computeIntervalBellSeconds(totalSec, intervalBell), [totalSec, intervalBell])
  const activeStep = useMemo(() => getActiveMeditationStep(timeline, elapsedSec), [timeline, elapsedSec])

  const soundCtrlRef = useRef<SoundscapeController | null>(null)
  const runStartMsRef = useRef<number>(0)
  const offsetMsRef = useRef<number>(0)
  const firedBellsRef = useRef<Set<number>>(new Set())
  const lastSpokenIdxRef = useRef<number>(-1)
  const lastCueTimestampRef = useRef<number>(0)
  const voiceTimerRef = useRef<number | null>(null)
  const prepTransitionTimerRef = useRef<number | null>(null)
  const prepVoicePlayedRef = useRef<boolean>(false)
  const stageRef = useRef(stage)
  stageRef.current = stage

  const clearVoiceTimer = useCallback(() => {
    if (voiceTimerRef.current != null) {
      window.clearTimeout(voiceTimerRef.current)
      voiceTimerRef.current = null
    }
    if (prepTransitionTimerRef.current != null) {
      window.clearTimeout(prepTransitionTimerRef.current)
      prepTransitionTimerRef.current = null
    }
  }, [])

  const ensureSoundController = useCallback(() => {
    soundCtrlRef.current ??= createSoundscapeController()
    return soundCtrlRef.current
  }, [])

  const stopAllAudio = useCallback(
    (fadeOutSec = 1.8) => {
      clearVoiceTimer()
      soundCtrlRef.current?.stop(fadeOutSec)
      stopSpeaking()
    },
    [clearVoiceTimer],
  )

  useEffect(() => {
    return () => {
      stopAllAudio(0.8)
    }
  }, [stopAllAudio])

  // Fondo sonoro continuo già dalla preparazione: nessuna entrata brusca tra prep e sessione
  useEffect(() => {
    const keepWarmFloor = !program.isSilentTimer
    if (stage === "prep" || stage === "running") {
      ensureSoundController().start(soundMuted ? "silence" : soundscape, soundMuted ? 0 : volume, {
        keepWarmFloor,
      })
    } else if (stage === "paused" || stage === "reflect") {
      soundCtrlRef.current?.stop(isSleepProgram && stage === "reflect" ? 2.6 : 1.6)
    }
  }, [stage, soundscape, volume, soundMuted, program.isSilentTimer, isSleepProgram, ensureSoundController])

  // Fase preparazione
  useEffect(() => {
    if (stage !== "prep") return
    const timer = window.setInterval(() => {
      setPrepLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer)
          offsetMsRef.current = 0
          runStartMsRef.current = performance.now()
          firedBellsRef.current = new Set()
          lastSpokenIdxRef.current = -1
          setElapsedSec(0)
          if (bellsEnabled && !isSleepProgram) playMeditationBell("start")
          setStage("running")
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [stage, bellsEnabled, isSleepProgram])

  // Motore timer di precisione con guardia anti-collisione campana/voce
  useEffect(() => {
    if (stage !== "running") return
    runStartMsRef.current = performance.now()

    const tick = window.setInterval(() => {
      const now = performance.now()
      const currentMs = offsetMsRef.current + (now - runStartMsRef.current)
      const currentSec = currentMs / 1000

      if (currentSec >= totalSec) {
        offsetMsRef.current = totalSec * 1000
        setElapsedSec(totalSec)
        stopAllAudio(isSleepProgram ? 2.6 : 1.8)
        if (bellsEnabled && !isSleepProgram) playMeditationBell("end")
        if (!isSleepProgram && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          navigator.vibrate([35, 70, 35])
        }
        setStressAfter(Math.max(1, stressBefore - 2))
        setFocusAfter(Math.min(10, focusBefore + 1))
        setSleepAfter(Math.min(10, sleepBefore + (isSleepProgram ? 2 : 1)))
        setStage("reflect")
        return
      }

      setElapsedSec(currentSec)

      // Campane d'intervallo: soppresse se una voce ha parlato da poco o sta per iniziare entro 8s
      if (bellsEnabled && !isSleepProgram) {
        for (const target of bellTargets) {
          if (currentSec >= target && !firedBellsRef.current.has(target)) {
            firedBellsRef.current.add(target)
            const tooCloseToStep = timeline.some((st) => Math.abs(st.startSec - currentSec) < 8)
            const recentlySpoke = Date.now() - lastCueTimestampRef.current < 8000
            if (!tooCloseToStep && !recentlySpoke) {
              playMeditationBell("interval")
            }
          }
        }
      }
    }, 100)

    return () => {
      offsetMsRef.current += performance.now() - runStartMsRef.current
      window.clearInterval(tick)
    }
  }, [
    stage,
    totalSec,
    bellsEnabled,
    isSleepProgram,
    bellTargets,
    timeline,
    stopAllAudio,
    stressBefore,
    focusBefore,
    sleepBefore,
  ])

  // Voce calma durante la preparazione rispettando Occhi aperti / Occhi chiusi
  useEffect(() => {
    if (stage !== "prep" || !voiceEnabled || prepVoicePlayedRef.current) return
    prepVoicePlayedRef.current = true
    const prepClip = getPrepClipId(eyeMode)
    const fallbackText =
      eyeMode === "open_soft"
        ? SHARED_MEDITATION_TEXTS.prep_eyes_open.text
        : SHARED_MEDITATION_TEXTS.prep_eyes_closed.text
    const t = window.setTimeout(() => {
      lastCueTimestampRef.current = Date.now()
      void playMeditationVoiceClip({
        clipId: prepClip,
        voiceId,
        volume: voiceVolume,
        fadeInSec: 1.0,
        fadeOutSec: 0.75,
        fallbackText,
        onEnd: () => {
          if (prepTransitionTimerRef.current != null) {
            window.clearTimeout(prepTransitionTimerRef.current)
          }
          prepTransitionTimerRef.current = window.setTimeout(() => {
            prepTransitionTimerRef.current = null
            if (stageRef.current !== "prep") return
            offsetMsRef.current = 0
            runStartMsRef.current = performance.now()
            firedBellsRef.current = new Set()
            lastSpokenIdxRef.current = -1
            setElapsedSec(0)
            if (bellsEnabled && !isSleepProgram) playMeditationBell("start")
            setStage("running")
          }, 1200)
        },
      })
    }, 550)
    return () => window.clearTimeout(t)
  }, [stage, voiceEnabled, eyeMode, voiceId, voiceVolume, bellsEnabled, isSleepProgram])

  // Guida vocale anti-sobbalzo e anti-sovrapposizione al cambio fase
  useEffect(() => {
    if (stage !== "running" || !voiceEnabled) return
    const step = activeStep.current
    if (!step || step.index === lastSpokenIdxRef.current) return
    lastSpokenIdxRef.current = step.index
    clearVoiceTimer()

    const delayMs = step.index === 0 && bellsEnabled && !isSleepProgram ? 1800 : 0

    const fireStepVoice = () => {
      if (step.index > 0 && isMeditationVoiceActive()) {
        voiceTimerRef.current = window.setTimeout(() => {
          voiceTimerRef.current = null
          fireStepVoice()
        }, 1200)
        return
      }
      lastCueTimestampRef.current = Date.now()
      const targetVol = Math.max(0.28, Math.min(1, voiceVolume * step.volumeMultiplier))

      if (step.index > 0 && step.isReentry) {
        const reentryClip = getReentryClipId(step.index)
        const reentryFallback =
          reentryClip === "reentry_calm_2"
            ? SHARED_MEDITATION_TEXTS.reentry_calm_2.text
            : reentryClip === "reentry_calm_3"
              ? SHARED_MEDITATION_TEXTS.reentry_calm_3.text
              : SHARED_MEDITATION_TEXTS.reentry_calm_1.text
        const seq: VoiceSequenceItem[] = [
          {
            clipId: reentryClip,
            volumeMultiplier: 0.84,
            fadeInSec: 1.35,
            fadeOutSec: 0.65,
            pauseAfterMs: 650,
            fallbackText: reentryFallback,
          },
          {
            clipId: step.clipId,
            volumeMultiplier: 1,
            fadeInSec: 0.95,
            fadeOutSec: 0.85,
            fallbackText: step.guidance,
          },
        ]
        void playMeditationVoiceSequence({
          items: seq,
          voiceId,
          volume: targetVol,
          preEntryCue: true,
        })
      } else {
        void playMeditationVoiceClip({
          clipId: step.clipId,
          voiceId,
          volume: targetVol,
          fadeInSec: step.index === 0 ? 1.1 : 1.25,
          fadeOutSec: isSleepProgram && step.index === timeline.length - 1 ? 1.35 : 0.85,
          preEntryCue: step.index > 0,
          fallbackText: step.guidance,
        })
      }
    }

    if (delayMs > 0) {
      voiceTimerRef.current = window.setTimeout(() => {
        voiceTimerRef.current = null
        fireStepVoice()
      }, delayMs)
    } else if (step.index > 0 && isMeditationVoiceActive()) {
      voiceTimerRef.current = window.setTimeout(() => {
        voiceTimerRef.current = null
        fireStepVoice()
      }, 3200)
    } else {
      fireStepVoice()
    }

    return () => clearVoiceTimer()
  }, [
    stage,
    voiceEnabled,
    bellsEnabled,
    isSleepProgram,
    voiceId,
    voiceVolume,
    activeStep.current,
    timeline.length,
    clearVoiceTimer,
  ])

  // Scorciatoia da tastiera Space nel santuario per pausa/riprendi senza usare il mouse
  useEffect(() => {
    if (stage !== "running" && stage !== "paused") return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space") return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return
      e.preventDefault()
      if (stage === "running") {
        clearVoiceTimer()
        stopSpeaking()
        setStage("paused")
      } else {
        unlockMeditationAudio()
        setStage("running")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [stage, clearVoiceTimer])

  const closeSanctuary = () => {
    stopAllAudio(1.2)
    onClose()
  }

  const endEarly = () => {
    stopAllAudio(1.4)
    setStressAfter(Math.max(1, stressBefore - 1))
    setFocusAfter(focusBefore)
    setSleepAfter(sleepBefore)
    setStage("reflect")
  }

  const handleSave = async () => {
    const durationSec = Math.max(15, Math.round(elapsedSec || 30))
    try {
      await logMeditation.mutateAsync({
        level: program.level,
        programId: program.id,
        title: program.title,
        duration_sec: durationSec,
        anxiety_before: mapStress10To5(stressBefore),
        anxiety_after: mapStress10To5(stressAfter),
        stress_before_10: stressBefore,
        stress_after_10: stressAfter,
        focus_before_10: focusBefore,
        focus_after_10: focusAfter,
        sleep_before_10: sleepBefore,
        sleep_after_10: sleepAfter,
        eye_mode: eyeMode,
        userNote: reflectionNote.trim() || null,
      })
      playSound("success")
      toast.success("Meditazione salvata", {
        description:
          stressBefore > stressAfter
            ? `Stress ridotto da ${stressBefore}/10 a ${stressAfter}/10.`
            : `${Math.round(durationSec / 60)} min aggiunti alla tua costanza.`,
      })
      closeSanctuary()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore salvataggio meditazione")
    }
  }

  const overallProgress = totalSec > 0 ? Math.max(0, Math.min(1, elapsedSec / totalSec)) : 0
  const remainingSec = Math.max(0, totalSec - elapsedSec)
  const ringSize = 236
  const ringStroke = 6
  const ringR = (ringSize - ringStroke) / 2
  const ringC = 2 * Math.PI * ringR
  const ringColor = ACCENT_RING[program.accent]
  const stressDelta = stressAfter - stressBefore
  const focusDelta = focusAfter - focusBefore
  const sleepDelta = sleepAfter - sleepBefore

  const cyclePos = elapsedSec % 10
  const isBreathInhaleVisual = cyclePos < 4
  const breathProgressLabel = isBreathInhaleVisual ? "Inspira morbido (4s)" : "Espira lento (6s)"

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && closeSanctuary()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/82 backdrop-blur-xl" />
        <DialogPrimitive.Content className="fixed inset-0 z-50 flex flex-col justify-between bg-[radial-gradient(ellipse_75%_60%_at_50%_35%,color-mix(in_oklab,var(--neon)_11%,transparent),var(--background)_76%)] p-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+1rem)] text-foreground outline-none sm:p-8">
          <DialogPrimitive.Title className="sr-only">Sessione di meditazione: {program.title}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Spazio calmo guidato con rientri morbidi anti-sobbalzo
          </DialogPrimitive.Description>

          {/* Sanctuary Topbar */}
          <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-neon">
                {MEDITATION_LEVELS[program.level].label} · {eyeMode === "open_soft" ? "Sguardo morbido" : "Occhi chiusi"}
              </p>
              <p className="font-display text-sm font-semibold sm:text-base">{program.title}</p>
            </div>
            <button
              type="button"
              onClick={closeSanctuary}
              aria-label="Chiudi santuario"
              className="grid size-10 place-items-center rounded-xl border border-border/70 bg-card/50 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Centerpiece */}
          {stage === "prep" && (
            <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5 text-center">
              <span className="rounded-full border border-bia/40 bg-bia/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-bia">
                Preparazione morbida
              </span>
              <p className="font-display text-7xl font-semibold tabular text-foreground">{prepLeft}</p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {eyeMode === "open_soft"
                  ? "Tieni una luce tenue e appoggia lo sguardo morbido in basso su un punto fermo e tranquillo nella stanza."
                  : "Quando ti senti pronto e a tuo agio, lascia abbassare dolcemente le palpebre."}
              </p>
              <div className="w-full text-left">
                <EyeModeSelector value={eyeMode} onChange={onChangeEyeMode} compact />
              </div>
            </div>
          )}

          {(stage === "running" || stage === "paused") && (
            <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-6 text-center">
              <div className="relative flex size-[236px] items-center justify-center">
                <div
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset transition-all ease-in-out",
                    stage === "running" ? "ring-neon/25 opacity-80" : "ring-border/30 opacity-40",
                  )}
                  style={{
                    transform: stage === "running" ? `scale(${isBreathInhaleVisual ? 1.07 : 0.93})` : "scale(0.96)",
                    transitionDuration: isBreathInhaleVisual ? "3800ms" : "5800ms",
                  }}
                />
                <div
                  className={cn(
                    "absolute inset-4 rounded-full blur-2xl transition-all ease-in-out",
                    stage === "running" ? "opacity-65" : "opacity-25",
                  )}
                  style={{
                    background: `radial-gradient(circle, color-mix(in oklab, ${ringColor} 32%, transparent), transparent 70%)`,
                    transform: stage === "running" ? `scale(${isBreathInhaleVisual ? 1.08 : 0.88})` : "scale(0.92)",
                    transitionDuration: isBreathInhaleVisual ? "3800ms" : "5800ms",
                  }}
                />
                <svg viewBox={`0 0 ${ringSize} ${ringSize}`} className="absolute inset-0 -rotate-90" aria-hidden>
                  <circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={ringR}
                    fill="none"
                    stroke="var(--muted)"
                    strokeWidth={ringStroke}
                    opacity="0.35"
                  />
                  <circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={ringR}
                    fill="none"
                    stroke={ringColor}
                    strokeWidth={ringStroke}
                    strokeLinecap="round"
                    strokeDasharray={ringC}
                    strokeDashoffset={ringC * (1 - overallProgress)}
                    className="transition-[stroke-dashoffset] duration-150 ease-linear"
                  />
                </svg>
                <div className="relative flex flex-col items-center gap-1">
                  <span className="font-mono text-4xl font-semibold tracking-tight tabular text-foreground sm:text-5xl">
                    {formatClock(remainingSec)}
                  </span>
                  <span className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                    {stage === "paused"
                      ? "In pausa"
                      : program.isSilentTimer
                        ? "Silenzio"
                        : `Fase ${(activeStep.current?.index ?? 0) + 1}/${timeline.length}`}
                  </span>
                  {stage === "running" && !program.isSilentTimer && (
                    <span className="mt-1 text-[10.5px] font-medium text-gain/90">{breathProgressLabel}</span>
                  )}
                </div>
              </div>

              {eyeMode === "open_soft" && stage === "running" && (
                <p className="rounded-full border border-gain/30 bg-gain/10 px-3 py-1 text-[11px] text-gain/95">
                  Luce tenue · Sguardo morbido e basso sul tuo punto fermo
                </p>
              )}

              <div className="min-h-[6.5rem] space-y-2.5 px-2">
                <p className="font-display text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                  {activeStep.current?.title ?? program.title}
                </p>
                <p className="mx-auto max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                  {activeStep.current?.guidance}
                </p>
                {activeStep.current?.breathHint && (
                  <span className="inline-block rounded-full border border-neon/35 bg-neon/10 px-3 py-0.5 text-[11px] font-medium text-neon">
                    {activeStep.current.breathHint}
                  </span>
                )}
              </div>
            </div>
          )}

          {stage === "reflect" && (
            <div className="glass-raised mx-auto w-full max-w-md space-y-4 rounded-3xl p-6">
              <div className="space-y-1 text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-gain/15 text-gain ring-1 ring-inset ring-gain/30">
                  <CheckCircle2 className="size-6" />
                </span>
                <h3 className="pt-2 font-display text-xl font-semibold">Sessione conclusa</h3>
                <p className="text-xs text-muted-foreground">
                  {Math.max(1, Math.round(elapsedSec / 60))} minuti di {program.title}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5 font-mono text-[10.5px]">
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-semibold",
                    stressDelta < 0 ? "border-gain/40 bg-gain/12 text-gain" : "border-border text-muted-foreground",
                  )}
                >
                  Stress {stressBefore}→{stressAfter}
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-semibold",
                    focusDelta > 0 ? "border-gain/40 bg-gain/12 text-gain" : "border-border text-muted-foreground",
                  )}
                >
                  Focus {focusBefore}→{focusAfter}
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-semibold",
                    sleepDelta > 0 ? "border-gain/40 bg-gain/12 text-gain" : "border-border text-muted-foreground",
                  )}
                >
                  Sonno {sleepBefore}→{sleepAfter}
                </span>
              </div>

              <div className="surface-inset space-y-3 rounded-2xl p-3.5">
                <Scale10Picker
                  label="Stress dopo"
                  value={stressAfter}
                  onChange={setStressAfter}
                  tone="stress"
                  lowLabel="Calmo"
                  highLabel="Alto"
                />
                <Scale10Picker
                  label="Focus dopo"
                  value={focusAfter}
                  onChange={setFocusAfter}
                  tone="positive"
                  lowLabel="Disperso"
                  highLabel="Nitido"
                />
                <Scale10Picker
                  label="Sonno / Riposo dopo"
                  value={sleepAfter}
                  onChange={setSleepAfter}
                  tone="positive"
                  lowLabel="Stanco"
                  highLabel="Riposato"
                />
              </div>

              <Input
                maxLength={240}
                value={reflectionNote}
                onChange={(e) => setReflectionNote(e.target.value)}
                placeholder="Nota breve (opzionale): come ti senti ora?"
              />

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button variant="ghost" onClick={closeSanctuary} className="h-11 flex-1 rounded-xl">
                  Chiudi senza salvare
                </Button>
                <Button onClick={() => void handleSave()} disabled={logMeditation.isPending} className="h-11 flex-1 gap-2 rounded-xl">
                  {logMeditation.isPending && <LoaderCircle className="size-4 animate-spin" />}
                  Salva sessione
                </Button>
              </div>
            </div>
          )}

          {/* Sanctuary Controls */}
          <div className="mx-auto flex w-full max-w-md items-center justify-center gap-3">
            {(stage === "running" || stage === "paused") && (
              <>
                {soundscape !== "silence" && (
                  <button
                    type="button"
                    onClick={() => setSoundMuted((m) => !m)}
                    aria-label={soundMuted ? "Riattiva ambiente sonoro" : "Silenzia ambiente sonoro"}
                    title={soundMuted ? "Riattiva ambiente sonoro" : "Silenzia ambiente sonoro"}
                    className="grid size-12 place-items-center rounded-2xl border border-border/70 bg-card/60 text-muted-foreground hover:text-foreground"
                  >
                    {soundMuted ? <VolumeX className="size-5" /> : <Volume2 className="size-5 text-neon" />}
                  </button>
                )}
                {!program.isSilentTimer && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !voicePrefEnabled
                      onToggleVoicePref(next)
                      if (!next) {
                        clearVoiceTimer()
                        stopSpeaking()
                      } else if (stage === "running") {
                        const step = activeStep.current
                        if (step) {
                          lastSpokenIdxRef.current = step.index
                          void playMeditationVoiceClip({
                            clipId: step.clipId,
                            voiceId,
                            volume: Math.max(0.28, voiceVolume * step.volumeMultiplier),
                            fadeInSec: 1.2,
                            fadeOutSec: 0.8,
                            preEntryCue: true,
                            fallbackText: step.guidance,
                          })
                        }
                      }
                    }}
                    aria-label={voicePrefEnabled ? "Disattiva voce guida" : "Attiva voce guida"}
                    title={voicePrefEnabled ? "Disattiva voce guida" : "Attiva voce guida"}
                    className={cn(
                      "grid size-12 place-items-center rounded-2xl border bg-card/60 transition-colors",
                      voicePrefEnabled
                        ? "border-gain/45 text-gain hover:border-gain/70"
                        : "border-border/70 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {voicePrefEnabled ? <AudioLines className="size-5" /> : <AudioLines className="size-5 opacity-40" />}
                  </button>
                )}
                <Button
                  size="lg"
                  onClick={() => {
                    if (stage === "running") {
                      clearVoiceTimer()
                      stopSpeaking()
                      setStage("paused")
                    } else {
                      unlockMeditationAudio()
                      setStage("running")
                    }
                  }}
                  className="h-14 min-w-44 gap-2 rounded-2xl text-sm font-semibold"
                >
                  {stage === "running" ? <Pause className="size-5" /> : <Play className="size-5" />}
                  {stage === "running" ? "Pausa" : "Riprendi"}
                </Button>
                <button
                  type="button"
                  onClick={endEarly}
                  aria-label="Termina e registra"
                  title="Termina e registra"
                  className="grid size-12 place-items-center rounded-2xl border border-border/70 bg-card/60 text-muted-foreground hover:border-warn/50 hover:text-warn"
                >
                  <Square className="size-4" />
                </button>
              </>
            )}
            {stage === "prep" && (
              <Button
                variant="outline"
                onClick={() => {
                  unlockMeditationAudio()
                  clearVoiceTimer()
                  stopSpeaking()
                  offsetMsRef.current = 0
                  runStartMsRef.current = performance.now()
                  firedBellsRef.current = new Set()
                  lastSpokenIdxRef.current = -1
                  if (bellsEnabled && !isSleepProgram) playMeditationBell("start")
                  setStage("running")
                }}
                className="rounded-xl"
              >
                Salta preparazione
              </Button>
            )}
          </div>
          {(stage === "running" || stage === "paused") && (
            <p className="mt-2 hidden text-center text-[10.5px] text-muted-foreground/70 sm:block">
              <kbd className="rounded border border-border/70 bg-card/50 px-1.5 py-0.5 font-mono text-[10px]">
                Spazio
              </kbd>{" "}
              pausa / riprendi
            </p>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
