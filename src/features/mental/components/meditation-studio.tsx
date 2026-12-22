"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import {
  AlertTriangle,
  ArrowRight,
  AudioLines,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  EyeOff,
  Headphones,
  Info,
  LoaderCircle,
  Pause,
  Play,
  Sparkles,
  Square,
  Target,
  TrendingDown,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useWakeLock } from "@/features/training/components/player-timers"
import { relativeDay } from "@/lib/format"
import {
  createSoundscapeController,
  DEFAULT_MEDITATION_VOICE,
  getCloseClipId,
  getPrepClipId,
  getReentryClipId,
  isMeditationVoiceActive,
  MEDITATION_VOICES,
  playMeditationBell,
  playMeditationVoiceClip,
  playMeditationVoiceSequence,
  preloadMeditationVoiceClips,
  stopSpeaking,
  unlockMeditationAudio,
  type MeditationVoiceId,
  type SoundscapeController,
  type VoiceSequenceItem,
} from "@/lib/meditation-audio"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

import { type MindRegulationSession, useLogMeditationSession } from "../api/mental"
import {
  computeIntervalBellSeconds,
  computePathProgress,
  extractMeditationStats,
  getActiveMeditationStep,
  getMomentRecommendation,
  getRecommendedMomentForHour,
  mapStress10To5,
  MEDITATION_INTERVAL_OPTIONS,
  MEDITATION_LEVELS,
  MEDITATION_MOMENTS,
  MEDITATION_PATHS,
  MEDITATION_PROGRAMS,
  MEDITATION_SOUNDSCAPES,
  resolveMeditationTimeline,
  SHARED_MEDITATION_TEXTS,
  type MeditationEyeMode,
  type MeditationIntervalBell,
  type MeditationLevel,
  type MeditationMomentId,
  type MeditationPathId,
  type MeditationSoundscapeId,
} from "../engine/meditation"

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

function Scale10Picker({
  label,
  value,
  onChange,
  tone = "neutral",
  lowLabel,
  highLabel,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  tone?: "stress" | "positive" | "neutral"
  lowLabel: string
  highLabel: string
}) {
  const toneCls =
    tone === "stress"
      ? value <= 3
        ? "text-gain"
        : value >= 7
          ? "text-warn"
          : "text-neon"
      : tone === "positive"
        ? value >= 7
          ? "text-gain"
          : value <= 3
            ? "text-warn"
            : "text-neon"
        : "text-foreground"

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className={cn("font-mono text-[11px] font-semibold tabular", toneCls)}>{value}/10</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="hidden w-12 text-[10px] text-muted-foreground sm:inline">{lowLabel}</span>
        <input
          type="range"
          min={1}
          max={10}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={label}
          className="h-2 flex-1 cursor-pointer accent-primary"
        />
        <span className="hidden w-12 text-right text-[10px] text-muted-foreground sm:inline">{highLabel}</span>
      </div>
    </div>
  )
}

function EyeModeSelector({
  value,
  onChange,
  highlightOpen,
  compact = false,
}: {
  value: MeditationEyeMode
  onChange: (next: MeditationEyeMode) => void
  highlightOpen?: boolean
  compact?: boolean
}) {
  return (
    <div className={cn("space-y-2", compact && "space-y-1.5")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Modalità sguardo
        </p>
        {highlightOpen && value !== "open_soft" && (
          <span className="rounded-full border border-bia/40 bg-bia/10 px-2 py-0.5 text-[10px] font-medium text-bia">
            Sguardo morbido consigliato se sei vigile
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Modalità sguardo">
        <button
          type="button"
          role="radio"
          aria-checked={value === "open_soft"}
          onClick={() => onChange("open_soft")}
          className={cn(
            "flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-all active:scale-[0.99]",
            value === "open_soft"
              ? "border-gain/55 bg-gain/12 text-foreground shadow-[0_0_20px_-14px_var(--gain)]"
              : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
          )}
        >
          <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl", value === "open_soft" ? "bg-gain/20 text-gain" : "bg-muted/60 text-muted-foreground")}>
            <Eye className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-foreground">
              Occhi aperti, sguardo morbido
            </span>
            {!compact && (
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                Luce tenue e punto fermo in basso, con brevi ancoraggi calmi alla stanza reale.
              </span>
            )}
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={value === "closed"}
          onClick={() => onChange("closed")}
          className={cn(
            "flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-all active:scale-[0.99]",
            value === "closed"
              ? "border-bia/55 bg-bia/12 text-foreground shadow-[0_0_20px_-14px_var(--bia)]"
              : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
          )}
        >
          <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl", value === "closed" ? "bg-bia/20 text-bia" : "bg-muted/60 text-muted-foreground")}>
            <EyeOff className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-foreground">Occhi chiusi</span>
            {!compact && (
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                Palpebre morbide o socchiuse quando ti senti pienamente rilassato e al sicuro.
              </span>
            )}
          </span>
        </button>
      </div>
    </div>
  )
}

const ACCENT_RING = {
  neon: "var(--neon)",
  gain: "var(--gain)",
  warn: "var(--warn)",
  bia: "var(--bia)",
} as const

export function MeditationStudio({ sessions = [] }: { sessions?: MindRegulationSession[] }) {
  const experienceMode = useUiStore((s) => s.experienceMode)
  const storedVoiceId = useUiStore((s) => s.meditationVoiceId)
  const storedVoiceEnabled = useUiStore((s) => s.meditationVoiceEnabled)
  const storedVoiceVolume = useUiStore((s) => s.meditationVoiceVolume)
  const storedEyeMode = useUiStore((s) => s.meditationEyeMode)
  const setMeditationVoiceId = useUiStore((s) => s.setMeditationVoiceId)
  const setMeditationVoiceEnabled = useUiStore((s) => s.setMeditationVoiceEnabled)
  const setMeditationVoiceVolume = useUiStore((s) => s.setMeditationVoiceVolume)
  const setMeditationEyeMode = useUiStore((s) => s.setMeditationEyeMode)
  const logMeditation = useLogMeditationSession()

  const voiceId: MeditationVoiceId =
    storedVoiceId === "aura" || storedVoiceId === "enea" ? storedVoiceId : DEFAULT_MEDITATION_VOICE
  const voicePrefEnabled = typeof storedVoiceEnabled === "boolean" ? storedVoiceEnabled : true
  const voiceVolume =
    typeof storedVoiceVolume === "number" && Number.isFinite(storedVoiceVolume)
      ? Math.max(0.35, Math.min(1, storedVoiceVolume))
      : 0.88
  const eyeMode: MeditationEyeMode =
    storedEyeMode === "closed" || storedEyeMode === "open_soft" ? storedEyeMode : "open_soft"

  const [level, setLevel] = useState<MeditationLevel>(() => (experienceMode === "guided" ? "beginner" : "beginner"))
  const levelPrograms = useMemo(() => MEDITATION_PROGRAMS.filter((p) => p.level === level), [level])
  const [selectedId, setSelectedId] = useState<string>("breath_anchor")

  const program = useMemo(
    () => levelPrograms.find((p) => p.id === selectedId) ?? levelPrograms[0] ?? MEDITATION_PROGRAMS[0]!,
    [levelPrograms, selectedId],
  )

  const [momentId, setMomentId] = useState<MeditationMomentId>(() =>
    getRecommendedMomentForHour(new Date().getHours()),
  )
  const [pathId, setPathId] = useState<MeditationPathId>("7d")

  const [durationMin, setDurationMin] = useState<number>(program.defaultDurationMin)
  const [soundscape, setSoundscape] = useState<MeditationSoundscapeId>(program.defaultSoundscape)
  const [volume, setVolume] = useState<number>(0.42)
  const [intervalBell, setIntervalBell] = useState<MeditationIntervalBell>("none")
  const [bellsEnabled, setBellsEnabled] = useState<boolean>(() => !program.disableEndBellByDefault)
  const [prepEnabled, setPrepEnabled] = useState(true)

  // Check pre/post sessione 1–10
  const [stressBefore, setStressBefore] = useState(6)
  const [focusBefore, setFocusBefore] = useState(5)
  const [sleepBefore, setSleepBefore] = useState(5)
  const [stressAfter, setStressAfter] = useState(4)
  const [focusAfter, setFocusAfter] = useState(7)
  const [sleepAfter, setSleepAfter] = useState(7)
  const [previewingVoice, setPreviewingVoice] = useState(false)

  // Stato overlay santuario
  const [stage, setStage] = useState<"idle" | "prep" | "running" | "paused" | "reflect">("idle")
  const [prepLeft, setPrepLeft] = useState(28)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [soundMuted, setSoundMuted] = useState(false)
  const [reflectionNote, setReflectionNote] = useState("")

  const sanctuaryOpen = stage !== "idle"
  useWakeLock(stage === "prep" || stage === "running")

  const totalSec = durationMin * 60
  const timeline = useMemo(
    () => resolveMeditationTimeline(program, totalSec, { eyeMode }),
    [program, totalSec, eyeMode],
  )
  const bellTargets = useMemo(() => computeIntervalBellSeconds(totalSec, intervalBell), [totalSec, intervalBell])
  const activeStep = useMemo(() => getActiveMeditationStep(timeline, elapsedSec), [timeline, elapsedSec])
  const stats = useMemo(() => extractMeditationStats(sessions), [sessions])
  const pathProgress = useMemo(() => computePathProgress(pathId, stats.recent), [pathId, stats.recent])
  const momentRec = useMemo(() => getMomentRecommendation(momentId, level), [momentId, level])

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

  const voiceEnabled = voicePrefEnabled && !program.isSilentTimer
  const isSleepProgram = Boolean(program.disableEndBellByDefault)
  const isEveningOrTense =
    isSleepProgram || momentId === "evening_sleep" || momentId === "after_conflict" || stressBefore >= 7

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

  const applyProgramDefaults = useCallback((found: (typeof MEDITATION_PROGRAMS)[number]) => {
    setLevel(found.level)
    setSelectedId(found.id)
    setDurationMin(found.defaultDurationMin)
    setSoundscape(found.defaultSoundscape)
    setBellsEnabled(!found.disableEndBellByDefault)
    if (found.disableEndBellByDefault) setIntervalBell("none")
  }, [])

  const selectLevel = (next: MeditationLevel) => {
    setLevel(next)
    const first = MEDITATION_PROGRAMS.find((p) => p.level === next)
    if (first) applyProgramDefaults(first)
    playSound("tap")
  }

  const selectProgram = (id: string) => {
    const found = MEDITATION_PROGRAMS.find((p) => p.id === id)
    if (!found) return
    applyProgramDefaults(found)
    playSound("tap")
  }

  const applyMomentRecommendation = () => {
    applyProgramDefaults(momentRec.program)
    setDurationMin(momentRec.durationMin)
    setSoundscape(momentRec.soundscape)
    if (momentRec.moment.recommendedEyeMode) {
      setMeditationEyeMode(momentRec.moment.recommendedEyeMode)
    }
    playSound("tap")
    toast.success(`Impostata: ${momentRec.program.title} (${momentRec.durationMin} min)`)
  }

  const applyPathNextDay = () => {
    const next = pathProgress.nextDay
    const found = MEDITATION_PROGRAMS.find((p) => p.id === next.programId)
    if (!found) return
    applyProgramDefaults(found)
    setDurationMin(next.durationMin)
    playSound("tap")
    toast.success(`Giorno ${next.day}: ${found.title} (${next.durationMin} min)`)
  }

  const ensureSoundController = useCallback(() => {
    soundCtrlRef.current ??= createSoundscapeController()
    return soundCtrlRef.current
  }, [])

  const stopAllAudio = useCallback(
    (fadeOutSec = 1.8) => {
      clearVoiceTimer()
      soundCtrlRef.current?.stop(fadeOutSec)
      stopSpeaking()
      setPreviewingVoice(false)
    },
    [clearVoiceTimer],
  )

  const handleSelectVoice = (next: MeditationVoiceId) => {
    if (previewingVoice) {
      stopSpeaking()
      setPreviewingVoice(false)
    }
    setMeditationVoiceId(next)
    playSound("tap")
  }

  const toggleVoicePreview = () => {
    unlockMeditationAudio()
    if (previewingVoice) {
      stopSpeaking()
      setPreviewingVoice(false)
      return
    }
    setPreviewingVoice(true)
    void playMeditationVoiceClip({
      clipId: "voice_preview",
      voiceId,
      volume: voiceVolume,
      fadeInSec: 0.75,
      fadeOutSec: 0.65,
      fallbackText: "Benvenuto nel tuo spazio di quiete. Fai un respiro lento e profondo, e lascia andare ogni tensione.",
      onEnd: () => setPreviewingVoice(false),
    })
  }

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
    } else if (stage === "paused" || stage === "reflect" || stage === "idle") {
      soundCtrlRef.current?.stop(isSleepProgram && stage === "reflect" ? 2.6 : 1.6)
    }
  }, [stage, soundscape, volume, soundMuted, program.isSilentTimer, isSleepProgram, ensureSoundController])

  // Fase preparazione 12 secondi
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
  }, [stage, totalSec, bellsEnabled, isSleepProgram, bellTargets, timeline, stopAllAudio, stressBefore, focusBefore, sleepBefore])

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
          // Quando la voce di preparazione finisce dolcemente, entra nella sessione dopo 1.2s di quiete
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
      // Non interrompere mai una frase ancora in corso: attendi fine + 4s di respiro calmo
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

  const startSession = () => {
    unlockMeditationAudio()
    clearVoiceTimer()
    stopSpeaking()
    setPreviewingVoice(false)
    setReflectionNote("")
    setSoundMuted(false)
    setElapsedSec(0)
    offsetMsRef.current = 0
    firedBellsRef.current = new Set()
    lastSpokenIdxRef.current = -1
    prepVoicePlayedRef.current = false

    if (voiceEnabled) {
      const preloadIds = new Set<string>([
        getPrepClipId(eyeMode),
        getCloseClipId(eyeMode),
        getReentryClipId(1),
        getReentryClipId(2),
        getReentryClipId(3),
        ...timeline.map((s) => s.clipId),
      ])
      preloadMeditationVoiceClips(voiceId, [...preloadIds])
    }

    if (prepEnabled) {
      setPrepLeft(voiceEnabled ? 30 : 12)
      setStage("prep")
    } else {
      if (bellsEnabled && !isSleepProgram) playMeditationBell("start")
      setStage("running")
    }
  }

  const endEarly = () => {
    stopAllAudio(1.4)
    setStressAfter(Math.max(1, stressBefore - 1))
    setFocusAfter(focusBefore)
    setSleepAfter(sleepBefore)
    setStage("reflect")
  }

  const closeSanctuary = () => {
    stopAllAudio(1.2)
    setStage("idle")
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

  const levelMeta = MEDITATION_LEVELS[level]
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

  // Fase visiva lenta 4s inspira ↑ / 6s espira ↓ per accompagnare anche a occhi aperti
  const cyclePos = elapsedSec % 10
  const isBreathInhaleVisual = cyclePos < 4
  const breathProgressLabel = isBreathInhaleVisual ? "Inspira morbido (4s)" : "Espira lento (6s)"

  // Scorciatoia da tastiera Space nel santuario per pausa/riprendi senza usare il mouse
  useEffect(() => {
    if (!sanctuaryOpen || (stage !== "running" && stage !== "paused")) return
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
  }, [sanctuaryOpen, stage, clearVoiceTimer])

  return (
    <div className="space-y-5">
      {/* Non-punitive Consistency Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        <GlassCard className="p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Costanza 7gg · 30gg</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular text-foreground">
            {stats.activeDays7d}
            <span className="text-xs font-normal text-muted-foreground">/7 · </span>
            <span className="text-lg text-gain">{stats.activeDays30d}</span>
            <span className="text-xs font-normal text-muted-foreground">/30</span>
          </p>
          <div className="mt-2 flex items-center gap-1" aria-label="Ultimi 14 giorni">
            {stats.last14Days.map((d) => (
              <span
                key={d.date}
                title={`${d.date}: ${d.practiced ? `${d.minutes} min` : "riposo"}`}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-colors",
                  d.practiced ? "bg-gain/85" : "bg-muted/70",
                )}
              />
            ))}
          </div>
        </GlassCard>
        <GlassCard className="p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Minuti totali</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular text-foreground">
            {stats.totalMinutes}
            <span className="ml-1 text-xs font-normal text-muted-foreground">min</span>
          </p>
          <p className="mt-1.5 text-[10.5px] text-muted-foreground">Nessuna streak punitiva: ogni pausa conta.</p>
        </GlassCard>
        <GlassCard className="p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Sessioni</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular text-foreground">{stats.totalSessions}</p>
          <p className="mt-1.5 text-[10.5px] text-muted-foreground">
            {stats.avgFocusGain10 != null ? `Focus medio +${stats.avgFocusGain10.toFixed(1)}` : "Check 1–10 attivo"}
          </p>
        </GlassCard>
        <GlassCard className="p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Impatto medio</p>
          <p className="mt-1 flex items-center gap-1 font-display text-2xl font-semibold tabular text-gain">
            {stats.avgStressDrop10 != null
              ? `${stats.avgStressDrop10 >= 0 ? "-" : "+"}${Math.abs(stats.avgStressDrop10).toFixed(1)}`
              : stats.avgTensionDrop != null
                ? `-${stats.avgTensionDrop.toFixed(1)}`
                : "—"}
            {(stats.avgStressDrop10 != null || stats.avgTensionDrop != null) && <TrendingDown className="size-4" />}
          </p>
          <p className="mt-1.5 text-[10.5px] text-muted-foreground">
            {stats.avgStressDrop10 != null ? "Variazione stress (1–10)" : "Riduzione tensione media"}
          </p>
        </GlassCard>
      </div>

      {/* Automatic Moment-of-Day Recommendation */}
      <GlassCard accent="gain" className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="size-4 text-gain" />
            <p className="text-xs font-semibold text-foreground">Consiglio per questo momento</p>
          </div>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {MEDITATION_MOMENTS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMomentId(m.id)}
                className={cn(
                  "shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  momentId === m.id
                    ? "border-gain/50 bg-gain/15 text-foreground"
                    : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                )}
              >
                {m.shortLabel}
              </button>
            ))}
          </div>
        </div>
        <div className="surface-inset flex flex-wrap items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-xs">
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-semibold text-foreground">
              {momentRec.moment.label} → {momentRec.program.title}{" "}
              <span className="font-mono text-[11px] text-gain">({momentRec.durationMin} min)</span>
            </p>
            <p className="text-[11.5px] text-muted-foreground">{momentRec.reason}</p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={applyMomentRecommendation} className="shrink-0 gap-1.5 rounded-xl border-gain/40 text-gain hover:bg-gain/12">
            <Play className="size-3.5" /> Applica consiglio
          </Button>
        </div>
      </GlassCard>

      {/* Level Selector + Guided Paths */}
      <GlassCard accent="bia" className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-bia">Percorso progressivo a 3 livelli</p>
            <h2 className="mt-0.5 flex items-center gap-1.5 font-display text-base font-semibold tracking-tight sm:text-lg">
              Studio di Meditazione
              <InfoTip term="nsdr" />
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-2xl border border-border/70 bg-background/45 p-1" role="tablist" aria-label="Livello meditazione">
            {(["beginner", "intermediate", "advanced"] as MeditationLevel[]).map((lvl) => {
              const active = level === lvl
              return (
                <button
                  key={lvl}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectLevel(lvl)}
                  className={cn(
                    "rounded-xl px-3 py-1.5 text-xs font-semibold transition-all active:scale-95",
                    active ? "bg-bia/18 text-foreground ring-1 ring-inset ring-bia/40" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {MEDITATION_LEVELS[lvl].label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="surface-inset flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs">
          <p className="max-w-2xl text-muted-foreground">
            <strong className="text-foreground">{levelMeta.badge}:</strong> {levelMeta.description}
          </p>
          <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground">
            <span className="rounded-full border border-border/70 bg-background/50 px-2 py-0.5">{levelMeta.durationRange}</span>
            <span className="rounded-full border border-border/70 bg-background/50 px-2 py-0.5">{levelMeta.guidanceDensity}</span>
          </div>
        </div>

        {/* Guided Paths 7 / 14 / 30 days */}
        <div className="surface-inset space-y-2.5 rounded-2xl p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {MEDITATION_PATHS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPathId(p.id)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    pathId === p.id
                      ? "border-bia/50 bg-bia/15 text-foreground"
                      : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {p.label.split(" · ")[0]}
                </button>
              ))}
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">
              {pathProgress.completedDays}/{pathProgress.targetDays} giorni ({pathProgress.pct}%)
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted/70">
            <div className="h-full rounded-full bg-bia transition-all duration-500" style={{ width: `${Math.max(3, pathProgress.pct)}%` }} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">
              <strong className="text-foreground">Giorno {pathProgress.nextDay.day}:</strong> {pathProgress.nextDay.focus} ({pathProgress.nextDay.durationMin} min)
            </p>
            <button
              type="button"
              onClick={applyPathNextDay}
              className="inline-flex items-center gap-1 font-semibold text-bia hover:underline"
            >
              Carica giorno {pathProgress.nextDay.day} <ArrowRight className="size-3" />
            </button>
          </div>
        </div>

        {/* 4 Practices Grid */}
        <div className="grid gap-3 md:grid-cols-2">
          {levelPrograms.map((p) => {
            const active = program.id === p.id
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectProgram(p.id)}
                className={cn(
                  "flex flex-col justify-between gap-2.5 rounded-2xl border p-4 text-left transition-all active:scale-[0.99]",
                  active
                    ? "border-neon/55 bg-neon/[0.08] shadow-[0_0_24px_-12px_var(--neon)]"
                    : "surface-inset hover:border-foreground/20",
                )}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-border/70 bg-background/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                      {p.category}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-muted-foreground">
                      <Clock className="size-3" /> {p.durationsMin[0]}–{p.durationsMin[p.durationsMin.length - 1]} min
                    </span>
                  </div>
                  <p className="font-display text-sm font-semibold text-foreground sm:text-[15px]">{p.title}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">{p.subtitle}</p>
                </div>
                <p className="text-[11px] text-foreground/80">
                  <span className="font-semibold text-neon">Quando usarla:</span> {p.whenToUse}
                </p>
              </button>
            )
          })}
        </div>
      </GlassCard>

      {/* Session Configurator */}
      <GlassCard raised accent={program.accent} className="space-y-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full border border-neon/35 bg-neon/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-neon">
              <Sparkles className="size-3" /> {MEDITATION_LEVELS[program.level].label} · {program.category}
            </span>
            <h3 className="flex items-center gap-1.5 font-display text-lg font-semibold tracking-tight sm:text-xl">
              {program.title}
              {program.id === "open_monitoring" && <InfoTip term="open_monitoring" />}
            </h3>
            <p className="text-xs text-muted-foreground">Durata consigliata: {program.recommendedDurationLabel}</p>
          </div>
          <Button size="lg" onClick={startSession} className="h-11 w-full gap-2 rounded-xl sm:w-auto sm:min-w-48">
            <Play className="size-4" /> Avvia ({durationMin} min)
          </Button>
        </div>

        {/* Rich Practice Guide */}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="surface-inset flex items-start gap-2.5 rounded-2xl p-3.5 text-xs">
            <Target className="mt-0.5 size-4 shrink-0 text-gain" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Obiettivo &amp; beneficio tangibile</p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{program.goalAndBenefit}</p>
            </div>
          </div>
          <div className="surface-inset flex items-start gap-2.5 rounded-2xl p-3.5 text-xs">
            <Info className="mt-0.5 size-4 shrink-0 text-neon" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Cosa è normale sentire</p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{program.normalToFeel}</p>
            </div>
          </div>
          <div className="surface-inset flex items-start gap-2.5 rounded-2xl p-3.5 text-xs">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Errori comuni da evitare</p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{program.commonMistakes}</p>
            </div>
          </div>
          <div className="surface-inset flex items-start gap-2.5 rounded-2xl p-3.5 text-xs">
            <Wind className="mt-0.5 size-4 shrink-0 text-bia" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Postura &amp; progressione</p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{program.postureTip}</p>
              {program.progressionNext && (
                <button
                  type="button"
                  onClick={() => selectProgram(program.progressionNext!.programId)}
                  className="inline-flex items-center gap-1 pt-0.5 font-semibold text-bia hover:underline"
                >
                  Prossimo passo: {program.progressionNext.label} <ArrowRight className="size-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Mandatory Eye Mode Choice */}
        <EyeModeSelector value={eyeMode} onChange={setMeditationEyeMode} highlightOpen={isEveningOrTense} />

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Durata + Campane + Voce */}
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Durata sessione</p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDurationMin(program.shortDurationMin)}
                    className={cn(
                      "rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold transition-colors",
                      durationMin === program.shortDurationMin
                        ? "border-gain/50 bg-gain/15 text-gain"
                        : "border-border/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Breve ({program.shortDurationMin}m)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDurationMin(program.fullDurationMin)}
                    className={cn(
                      "rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold transition-colors",
                      durationMin === program.fullDurationMin
                        ? "border-bia/50 bg-bia/15 text-bia"
                        : "border-border/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Completa ({program.fullDurationMin}m)
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {program.durationsMin.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMin(m)}
                    className={cn(
                      "min-w-[60px] rounded-xl border px-3 py-2 font-mono text-xs font-semibold transition-all active:scale-95",
                      durationMin === m
                        ? "border-neon/55 bg-neon/15 text-foreground"
                        : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {m} min
                  </button>
                ))}
              </div>
            </div>

            {!isSleepProgram && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Campane d&apos;intervallo (morbide)</p>
                <div className="flex flex-wrap gap-1.5">
                  {MEDITATION_INTERVAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setIntervalBell(opt.id)}
                      className={cn(
                        "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
                        intervalBell === opt.id
                          ? "border-bia/55 bg-bia/15 text-foreground"
                          : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isSleepProgram && (
              <div className="rounded-2xl border border-bia/35 bg-bia/10 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
                <strong className="text-foreground">Modalità Notte sicura:</strong> nessuna campana finale, voce che scende gradualmente di volume, ancoraggio calmo nella stanza e dissolvenza finale del suono.
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {!isSleepProgram && (
                <button
                  type="button"
                  aria-pressed={bellsEnabled}
                  onClick={() => setBellsEnabled((v) => !v)}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors",
                    bellsEnabled ? "border-neon/45 bg-neon/12 text-foreground" : "border-border/60 text-muted-foreground",
                  )}
                >
                  {bellsEnabled ? <Bell className="size-3.5 text-neon" /> : <BellOff className="size-3.5" />}
                  Campane morbide
                </button>
              )}
              {!program.isSilentTimer && (
                <button
                  type="button"
                  aria-pressed={voicePrefEnabled}
                  onClick={() => {
                    const next = !voicePrefEnabled
                    setMeditationVoiceEnabled(next)
                    if (!next && previewingVoice) {
                      stopSpeaking()
                      setPreviewingVoice(false)
                    }
                  }}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors",
                    voicePrefEnabled ? "border-gain/45 bg-gain/12 text-foreground" : "border-border/60 text-muted-foreground",
                  )}
                >
                  <AudioLines className={cn("size-3.5", voicePrefEnabled && "text-gain")} />
                  Voce guida IT
                </button>
              )}
              <button
                type="button"
                aria-pressed={prepEnabled}
                onClick={() => setPrepEnabled((v) => !v)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors",
                  prepEnabled ? "border-bia/45 bg-bia/12 text-foreground" : "border-border/60 text-muted-foreground",
                )}
              >
                <Clock className={cn("size-3.5", prepEnabled && "text-bia")} />
                Prep. dolce
              </button>
            </div>

            {!program.isSilentTimer && (
              <div className="surface-inset space-y-2.5 rounded-2xl p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    <AudioLines className="size-3.5 text-gain" />
                    Voce guida femminile · Gemini Studio
                  </div>
                  <button
                    type="button"
                    onClick={toggleVoicePreview}
                    aria-pressed={previewingVoice}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors active:scale-95",
                      previewingVoice
                        ? "border-gain/50 bg-gain/15 text-gain"
                        : "border-border/70 bg-background/50 text-foreground hover:border-gain/40 hover:text-gain",
                    )}
                  >
                    {previewingVoice ? <Square className="size-2.5 fill-current" /> : <Play className="size-2.5 fill-current" />}
                    {previewingVoice ? "Stop" : "Ascolta Aura"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {MEDITATION_VOICES.map((v) => {
                    const active = voiceId === v.id
                    return (
                      <button
                        key={v.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSelectVoice(v.id)}
                        className={cn(
                          "rounded-xl border px-2.5 py-2 text-left transition-colors active:scale-[0.99]",
                          active
                            ? "border-gain/50 bg-gain/12 text-foreground"
                            : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <p className="text-xs font-semibold text-foreground">{v.label}</p>
                        <p className="text-[10px] text-muted-foreground">{v.subtitle}</p>
                      </button>
                    )
                  })}
                </div>

                {voicePrefEnabled && (
                  <div className="flex items-center gap-2.5 pt-0.5">
                    <VolumeX className="size-3.5 shrink-0 text-muted-foreground" />
                    <input
                      type="range"
                      min={0.35}
                      max={1}
                      step={0.05}
                      value={voiceVolume}
                      onChange={(e) => setMeditationVoiceVolume(Number(e.target.value))}
                      aria-label="Volume voce guida"
                      className="h-1.5 flex-1 cursor-pointer accent-primary"
                    />
                    <span className="w-8 text-right font-mono text-[10px] tabular text-muted-foreground">
                      {Math.round(voiceVolume * 100)}%
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Soundscape + Volume + Check Pre 1–10 */}
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Ambiente sonoro (sotto la voce)</p>
                {soundscape !== "silence" && (
                  <span className="font-mono text-[10.5px] text-muted-foreground">{Math.round(volume * 100)}%</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {MEDITATION_SOUNDSCAPES.map((sc) => {
                  const active = soundscape === sc.id
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setSoundscape(sc.id)}
                      className={cn(
                        "rounded-xl border px-2.5 py-2 text-left transition-colors",
                        active ? "border-neon/50 bg-neon/12 text-foreground" : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <p className="flex items-center gap-1 truncate text-[11.5px] font-semibold">
                        {sc.headphonesRecommended && <Headphones className="size-3 shrink-0 text-bia" />}
                        <span className="truncate">{sc.label}</span>
                      </p>
                    </button>
                  )
                })}
              </div>
              {soundscape !== "silence" && (
                <div className="flex items-center gap-3 pt-1">
                  <VolumeX className="size-3.5 text-muted-foreground" />
                  <input
                    type="range"
                    min={0.05}
                    max={0.85}
                    step={0.05}
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    aria-label="Volume ambiente sonoro"
                    className="h-1.5 flex-1 cursor-pointer accent-primary"
                  />
                  <Volume2 className="size-3.5 text-muted-foreground" />
                </div>
              )}
              {soundscape === "binaural_theta" && (
                <p className="text-[11px] text-bia">Consigliate cuffie stereo per percepire correttamente il battimento Theta 6 Hz.</p>
              )}
              {soundscape === "silence" && !program.isSilentTimer && (
                <p className="text-[11px] text-muted-foreground">Fondo di stanza caldissimo e bassissimo attivo per evitare rientri vocali bruschi.</p>
              )}
            </div>

            <div className="surface-inset space-y-3 rounded-2xl p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Check rapido prima di iniziare (1–10)
              </p>
              <Scale10Picker label="Stress" value={stressBefore} onChange={setStressBefore} tone="stress" lowLabel="Calmo" highLabel="Alto" />
              <Scale10Picker label="Focus" value={focusBefore} onChange={setFocusBefore} tone="positive" lowLabel="Disperso" highLabel="Nitido" />
              <Scale10Picker label="Sonno / Riposo" value={sleepBefore} onChange={setSleepBefore} tone="positive" lowLabel="Stanco" highLabel="Riposato" />
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Cronologia recente */}
      {stats.recent.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer select-none font-medium text-muted-foreground transition-colors hover:text-foreground">
            Cronologia meditazioni recenti ({stats.recent.length})
          </summary>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {stats.recent.slice(0, 10).map((s, idx) => (
              <div key={`${s.completedAt}-${idx}`} className="surface-inset flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">{s.title}</p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {MEDITATION_LEVELS[s.level].label} · {Math.max(1, Math.round(s.durationSec / 60))} min
                    {s.eyeMode === "open_soft" ? " · Occhi aperti" : s.eyeMode === "closed" ? " · Occhi chiusi" : ""}
                    {s.completedAt ? ` · ${relativeDay(s.completedAt.slice(0, 10))}` : ""}
                  </p>
                  {s.userNote && <p className="mt-0.5 truncate text-[10.5px] italic text-muted-foreground">{s.userNote}</p>}
                </div>
                {s.stressBefore10 != null && s.stressAfter10 != null ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gain/30 bg-gain/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-gain">
                    {s.stressBefore10} <ArrowRight className="size-2.5" /> {s.stressAfter10}
                  </span>
                ) : (
                  s.anxietyBefore != null &&
                  s.anxietyAfter != null && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gain/30 bg-gain/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-gain">
                      {s.anxietyBefore} <ArrowRight className="size-2.5" /> {s.anxietyAfter}
                    </span>
                  )
                )}
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Fullscreen Distraction-Free Sanctuary Overlay */}
      <DialogPrimitive.Root open={sanctuaryOpen} onOpenChange={(o) => !o && closeSanctuary()}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/82 backdrop-blur-xl" />
          <DialogPrimitive.Content className="fixed inset-0 z-50 flex flex-col justify-between bg-[radial-gradient(ellipse_75%_60%_at_50%_35%,color-mix(in_oklab,var(--neon)_11%,transparent),var(--background)_76%)] p-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+1rem)] text-foreground outline-none sm:p-8">
            <DialogPrimitive.Title className="sr-only">Sessione di meditazione: {program.title}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Spazio calmo guidato con rientri morbidi anti-sobbalzo</DialogPrimitive.Description>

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
                  <EyeModeSelector value={eyeMode} onChange={setMeditationEyeMode} compact />
                </div>
              </div>
            )}

            {(stage === "running" || stage === "paused") && (
              <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-6 text-center">
                <div className="relative flex size-[236px] items-center justify-center">
                  {/* Aura respiratoria lenta 4s inspira / 6s espira */}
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
                    <circle cx={ringSize / 2} cy={ringSize / 2} r={ringR} fill="none" stroke="var(--muted)" strokeWidth={ringStroke} opacity="0.35" />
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
                  <span className={cn("rounded-full border px-2 py-0.5 font-semibold", stressDelta < 0 ? "border-gain/40 bg-gain/12 text-gain" : "border-border text-muted-foreground")}>
                    Stress {stressBefore}→{stressAfter}
                  </span>
                  <span className={cn("rounded-full border px-2 py-0.5 font-semibold", focusDelta > 0 ? "border-gain/40 bg-gain/12 text-gain" : "border-border text-muted-foreground")}>
                    Focus {focusBefore}→{focusAfter}
                  </span>
                  <span className={cn("rounded-full border px-2 py-0.5 font-semibold", sleepDelta > 0 ? "border-gain/40 bg-gain/12 text-gain" : "border-border text-muted-foreground")}>
                    Sonno {sleepBefore}→{sleepAfter}
                  </span>
                </div>

                <div className="surface-inset space-y-3 rounded-2xl p-3.5">
                  <Scale10Picker label="Stress dopo" value={stressAfter} onChange={setStressAfter} tone="stress" lowLabel="Calmo" highLabel="Alto" />
                  <Scale10Picker label="Focus dopo" value={focusAfter} onChange={setFocusAfter} tone="positive" lowLabel="Disperso" highLabel="Nitido" />
                  <Scale10Picker label="Sonno / Riposo dopo" value={sleepAfter} onChange={setSleepAfter} tone="positive" lowLabel="Stanco" highLabel="Riposato" />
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
                        setMeditationVoiceEnabled(next)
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
                <kbd className="rounded border border-border/70 bg-card/50 px-1.5 py-0.5 font-mono text-[10px]">Spazio</kbd> pausa / riprendi
              </p>
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  )
}
