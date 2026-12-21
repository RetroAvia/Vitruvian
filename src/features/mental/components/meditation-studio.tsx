"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import {
  ArrowRight,
  AudioLines,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Flame,
  Headphones,
  Info,
  LoaderCircle,
  Pause,
  Play,
  Sparkles,
  Square,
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
  getMeditationCueClipId,
  MEDITATION_VOICES,
  playMeditationBell,
  playMeditationVoiceClip,
  preloadMeditationVoiceClips,
  stopSpeaking,
  unlockMeditationAudio,
  type MeditationVoiceId,
  type SoundscapeController,
} from "@/lib/meditation-audio"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

import { type MindRegulationSession, useLogMeditationSession } from "../api/mental"
import {
  computeIntervalBellSeconds,
  extractMeditationStats,
  getActiveMeditationStep,
  MEDITATION_INTERVAL_OPTIONS,
  MEDITATION_LEVELS,
  MEDITATION_PROGRAMS,
  MEDITATION_SOUNDSCAPES,
  resolveMeditationTimeline,
  type MeditationIntervalBell,
  type MeditationLevel,
  type MeditationSoundscapeId,
} from "../engine/meditation"

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

function TensionScale({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (n: number) => void
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="font-mono text-[11px] font-semibold tabular text-muted-foreground">{value}/5</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value === n
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              aria-pressed={active}
              className={cn(
                "h-9 rounded-xl border font-mono text-xs font-semibold transition-all active:scale-95",
                active
                  ? n <= 2
                    ? "border-gain/55 bg-gain/18 text-gain"
                    : n >= 4
                      ? "border-warn/55 bg-warn/18 text-warn"
                      : "border-neon/55 bg-neon/18 text-neon"
                  : "border-border/60 bg-background/45 text-muted-foreground hover:text-foreground",
              )}
            >
              {n}
            </button>
          )
        })}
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
  const setMeditationVoiceId = useUiStore((s) => s.setMeditationVoiceId)
  const setMeditationVoiceEnabled = useUiStore((s) => s.setMeditationVoiceEnabled)
  const setMeditationVoiceVolume = useUiStore((s) => s.setMeditationVoiceVolume)
  const logMeditation = useLogMeditationSession()

  const voiceId: MeditationVoiceId =
    storedVoiceId === "aura" || storedVoiceId === "enea" ? storedVoiceId : DEFAULT_MEDITATION_VOICE
  const voicePrefEnabled = typeof storedVoiceEnabled === "boolean" ? storedVoiceEnabled : true
  const voiceVolume =
    typeof storedVoiceVolume === "number" && Number.isFinite(storedVoiceVolume)
      ? Math.max(0.25, Math.min(1, storedVoiceVolume))
      : 0.85

  const [level, setLevel] = useState<MeditationLevel>(() => (experienceMode === "guided" ? "beginner" : "intermediate"))
  const levelPrograms = useMemo(() => MEDITATION_PROGRAMS.filter((p) => p.level === level), [level])
  const [selectedId, setSelectedId] = useState<string>(() => (experienceMode === "guided" ? "breath_anchor" : "samatha_focus"))

  const program = useMemo(
    () => levelPrograms.find((p) => p.id === selectedId) ?? levelPrograms[0] ?? MEDITATION_PROGRAMS[0],
    [levelPrograms, selectedId],
  )

  const [durationMin, setDurationMin] = useState<number>(program.defaultDurationMin)
  const [soundscape, setSoundscape] = useState<MeditationSoundscapeId>(program.defaultSoundscape)
  const [volume, setVolume] = useState<number>(0.45)
  const [intervalBell, setIntervalBell] = useState<MeditationIntervalBell>("halfway")
  const [bellsEnabled, setBellsEnabled] = useState(true)
  const [prepEnabled, setPrepEnabled] = useState(true)
  const [tensionBefore, setTensionBefore] = useState(3)
  const [previewingVoice, setPreviewingVoice] = useState(false)

  // Stato overlay santuario
  const [stage, setStage] = useState<"idle" | "prep" | "running" | "paused" | "reflect">("idle")
  const [prepLeft, setPrepLeft] = useState(10)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [soundMuted, setSoundMuted] = useState(false)
  const [tensionAfter, setTensionAfter] = useState(2)
  const [reflectionNote, setReflectionNote] = useState("")

  const sanctuaryOpen = stage !== "idle"
  useWakeLock(stage === "prep" || stage === "running")

  const totalSec = durationMin * 60
  const timeline = useMemo(() => resolveMeditationTimeline(program, totalSec), [program, totalSec])
  const bellTargets = useMemo(() => computeIntervalBellSeconds(totalSec, intervalBell), [totalSec, intervalBell])
  const activeStep = useMemo(() => getActiveMeditationStep(timeline, elapsedSec), [timeline, elapsedSec])
  const stats = useMemo(() => extractMeditationStats(sessions), [sessions])

  const soundCtrlRef = useRef<SoundscapeController | null>(null)
  const runStartMsRef = useRef<number>(0)
  const offsetMsRef = useRef<number>(0)
  const firedBellsRef = useRef<Set<number>>(new Set())
  const lastSpokenIdxRef = useRef<number>(-1)
  const voiceTimerRef = useRef<number | null>(null)
  const prepVoicePlayedRef = useRef<boolean>(false)

  const voiceEnabled = voicePrefEnabled && !program.isSilentTimer

  const clearVoiceTimer = useCallback(() => {
    if (voiceTimerRef.current != null) {
      window.clearTimeout(voiceTimerRef.current)
      voiceTimerRef.current = null
    }
  }, [])

  const selectLevel = (next: MeditationLevel) => {
    setLevel(next)
    const first = MEDITATION_PROGRAMS.find((p) => p.level === next)
    if (first) {
      setSelectedId(first.id)
      setDurationMin(first.defaultDurationMin)
      setSoundscape(first.defaultSoundscape)
    }
    playSound("tap")
  }

  const selectProgram = (id: string) => {
    const found = MEDITATION_PROGRAMS.find((p) => p.id === id)
    if (!found) return
    setSelectedId(found.id)
    setDurationMin(found.defaultDurationMin)
    setSoundscape(found.defaultSoundscape)
    playSound("tap")
  }

  const ensureSoundController = useCallback(() => {
    soundCtrlRef.current ??= createSoundscapeController()
    return soundCtrlRef.current
  }, [])

  const stopAllAudio = useCallback(() => {
    clearVoiceTimer()
    soundCtrlRef.current?.stop()
    stopSpeaking()
    setPreviewingVoice(false)
  }, [clearVoiceTimer])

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
      fallbackText: "Benvenuto nel tuo spazio di quiete. Fai un respiro lento e profondo, e lascia andare ogni tensione.",
      onEnd: () => setPreviewingVoice(false),
    })
  }

  useEffect(() => {
    return () => {
      stopAllAudio()
    }
  }, [stopAllAudio])

  // Aggiorna volume soundscape in tempo reale
  useEffect(() => {
    if (stage === "running") {
      ensureSoundController().start(soundMuted ? "silence" : soundscape, soundMuted ? 0 : volume)
    } else if (stage === "paused" || stage === "reflect" || stage === "idle") {
      soundCtrlRef.current?.stop()
    }
  }, [stage, soundscape, volume, soundMuted, ensureSoundController])

  // Fase preparazione 10 secondi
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
          if (bellsEnabled) playMeditationBell("start")
          setStage("running")
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [stage, bellsEnabled])

  // Motore timer di precisione (zero drift, zero setState dentro updater)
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
        stopAllAudio()
        if (bellsEnabled) playMeditationBell("end")
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          navigator.vibrate([40, 80, 40])
        }
        setTensionAfter(Math.max(1, tensionBefore - 1))
        setStage("reflect")
        return
      }

      setElapsedSec(currentSec)

      // Campane d'intervallo
      if (bellsEnabled) {
        for (const target of bellTargets) {
          if (currentSec >= target && !firedBellsRef.current.has(target)) {
            firedBellsRef.current.add(target)
            playMeditationBell("interval")
          }
        }
      }
    }, 100)

    return () => {
      offsetMsRef.current += performance.now() - runStartMsRef.current
      window.clearInterval(tick)
    }
  }, [stage, totalSec, bellsEnabled, bellTargets, stopAllAudio, tensionBefore])

  // Voce calma durante la preparazione (10s)
  useEffect(() => {
    if (stage !== "prep" || !voiceEnabled || prepVoicePlayedRef.current) return
    prepVoicePlayedRef.current = true
    const t = window.setTimeout(() => {
      void playMeditationVoiceClip({
        clipId: "prep_intro",
        voiceId,
        volume: voiceVolume,
        fallbackText: "Trova una posizione comoda. Lascia scendere le spalle e chiudi dolcemente gli occhi.",
      })
    }, 450)
    return () => window.clearTimeout(t)
  }, [stage, voiceEnabled, voiceId, voiceVolume])

  // Guida vocale italiana studio al cambio fase (con respiro iniziale dopo la campana)
  useEffect(() => {
    if (stage !== "running" || !voiceEnabled) return
    const step = activeStep.current
    if (!step || step.index === lastSpokenIdxRef.current) return
    lastSpokenIdxRef.current = step.index
    clearVoiceTimer()

    const clipId = getMeditationCueClipId(program.id, step.index)
    const fallbackText = `${step.title}. ${step.guidance}`
    const delayMs = step.index === 0 && bellsEnabled ? 1600 : 0

    const trigger = () => {
      void playMeditationVoiceClip({
        clipId,
        voiceId,
        volume: voiceVolume,
        fallbackText,
      })
    }

    if (delayMs > 0) {
      voiceTimerRef.current = window.setTimeout(() => {
        voiceTimerRef.current = null
        trigger()
      }, delayMs)
    } else {
      trigger()
    }

    return () => clearVoiceTimer()
  }, [stage, voiceEnabled, program.id, bellsEnabled, voiceId, voiceVolume, activeStep.current, clearVoiceTimer])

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
      preloadMeditationVoiceClips(voiceId, [
        "prep_intro",
        ...timeline.map((_, i) => getMeditationCueClipId(program.id, i)),
      ])
    }
    if (prepEnabled) {
      setPrepLeft(10)
      setStage("prep")
    } else {
      if (bellsEnabled) playMeditationBell("start")
      setStage("running")
    }
  }

  const endEarly = () => {
    stopAllAudio()
    setTensionAfter(Math.max(1, tensionBefore - 1))
    setStage("reflect")
  }

  const closeSanctuary = () => {
    stopAllAudio()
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
        anxiety_before: tensionBefore,
        anxiety_after: tensionAfter,
        userNote: reflectionNote.trim() || null,
      })
      playSound("success")
      toast.success("Meditazione salvata", {
        description:
          tensionBefore > tensionAfter
            ? `Rumore mentale ridotto di ${tensionBefore - tensionAfter} punt${tensionBefore - tensionAfter === 1 ? "o" : "i"}.`
            : `${Math.round(durationSec / 60)} min aggiunti alla tua pratica.`,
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
  const tensionDelta = tensionAfter - tensionBefore

  return (
    <div className="space-y-5">
      {/* Practice Summary Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        <GlassCard className="p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Minuti totali</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular text-foreground">
            {stats.totalMinutes}
            <span className="ml-1 text-xs font-normal text-muted-foreground">min</span>
          </p>
        </GlassCard>
        <GlassCard className="p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Sessioni</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular text-foreground">{stats.totalSessions}</p>
        </GlassCard>
        <GlassCard className="p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Serie attiva</p>
          <p className="mt-1 flex items-baseline gap-1 font-display text-2xl font-semibold tabular text-foreground">
            {stats.streakDays}
            <span className="text-xs font-normal text-muted-foreground">gg</span>
            {stats.streakDays > 0 && <Flame className="size-3.5 text-warn" />}
          </p>
        </GlassCard>
        <GlassCard className="p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Effetto medio</p>
          <p className="mt-1 flex items-center gap-1 font-display text-2xl font-semibold tabular text-gain">
            {stats.avgTensionDrop != null ? `-${stats.avgTensionDrop.toFixed(1)}` : "—"}
            {stats.avgTensionDrop != null && <TrendingDown className="size-4" />}
          </p>
        </GlassCard>
      </div>

      {/* Level Selector (Principiante · Intermedio · Esperto) */}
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
                  <span className="font-semibold text-neon">Ideale per:</span> {p.whenToUse}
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
          </div>
          <Button size="lg" onClick={startSession} className="h-11 w-full gap-2 rounded-xl sm:w-auto sm:min-w-48">
            <Play className="size-4" /> Avvia ({durationMin} min)
          </Button>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Durata + Campane + Opzioni */}
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Durata sessione</p>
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

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Campane d&apos;intervallo</p>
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

            <div className="flex flex-wrap gap-2">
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
                Campane tibetane
              </button>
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
                Prep. 10s
              </button>
            </div>

            {!program.isSilentTimer && (
              <div className="surface-inset space-y-2.5 rounded-2xl p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    <AudioLines className="size-3.5 text-gain" />
                    Guida vocale calma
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
                    {previewingVoice ? "Stop" : "Ascolta"}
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
                      min={0.25}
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

          {/* Soundscape + Volume + Tensione prima */}
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Ambiente sonoro</p>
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
                    max={1}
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
            </div>

            <TensionScale label="Rumore mentale / tensione prima" value={tensionBefore} onChange={setTensionBefore} />
          </div>
        </div>

        {/* Postura & Scienza */}
        <div className="grid gap-3 border-t border-border/60 pt-4 sm:grid-cols-2">
          <div className="surface-inset flex items-start gap-2.5 rounded-2xl p-3 text-xs">
            <Wind className="mt-0.5 size-4 shrink-0 text-gain" />
            <div>
              <p className="font-semibold text-foreground">Postura consigliata</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">{program.postureTip}</p>
            </div>
          </div>
          <div className="surface-inset flex items-start gap-2.5 rounded-2xl p-3 text-xs">
            <Info className="mt-0.5 size-4 shrink-0 text-neon" />
            <div>
              <p className="font-semibold text-foreground">Evidenza &amp; Meccanismo</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">{program.scienceNote}</p>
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
                    {s.completedAt ? ` · ${relativeDay(s.completedAt.slice(0, 10))}` : ""}
                  </p>
                  {s.userNote && <p className="mt-0.5 truncate text-[10.5px] italic text-muted-foreground">{s.userNote}</p>}
                </div>
                {s.anxietyBefore != null && s.anxietyAfter != null && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gain/30 bg-gain/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-gain">
                    {s.anxietyBefore} <ArrowRight className="size-2.5" /> {s.anxietyAfter}
                  </span>
                )}
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Fullscreen Distraction-Free Sanctuary Overlay */}
      <DialogPrimitive.Root open={sanctuaryOpen} onOpenChange={(o) => !o && closeSanctuary()}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl" />
          <DialogPrimitive.Content className="fixed inset-0 z-50 flex flex-col justify-between bg-[radial-gradient(ellipse_75%_60%_at_50%_35%,color-mix(in_oklab,var(--neon)_14%,transparent),var(--background)_75%)] p-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+1rem)] text-foreground outline-none sm:p-8">
            <DialogPrimitive.Title className="sr-only">Sessione di meditazione: {program.title}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Spazio silenzioso e guidato con campane tibetane</DialogPrimitive.Description>

            {/* Sanctuary Topbar */}
            <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-neon">
                  {MEDITATION_LEVELS[program.level].label} · {program.category}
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
              <div className="mx-auto flex max-w-md flex-col items-center gap-5 text-center">
                <span className="rounded-full border border-bia/40 bg-bia/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-bia">
                  Preparazione
                </span>
                <p className="font-display text-7xl font-semibold tabular text-foreground">{prepLeft}</p>
                <p className="text-sm leading-relaxed text-muted-foreground">{program.postureTip}</p>
                <p className="text-xs text-muted-foreground/80">Chiudi gli occhi quando senti la campana tibetana.</p>
              </div>
            )}

            {(stage === "running" || stage === "paused") && (
              <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-7 text-center">
                <div className="relative flex size-[236px] items-center justify-center">
                  {/* Aura respiratoria lenta */}
                  <div
                    className={cn(
                      "absolute inset-4 rounded-full blur-2xl transition-opacity duration-700",
                      stage === "running" ? "animate-pulse-glow opacity-75" : "opacity-30",
                    )}
                    style={{ background: `radial-gradient(circle, color-mix(in oklab, ${ringColor} 35%, transparent), transparent 70%)` }}
                  />
                  <svg viewBox={`0 0 ${ringSize} ${ringSize}`} className="absolute inset-0 -rotate-90" aria-hidden>
                    <circle cx={ringSize / 2} cy={ringSize / 2} r={ringR} fill="none" stroke="var(--muted)" strokeWidth={ringStroke} opacity="0.4" />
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
                    <span className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                      {stage === "paused" ? "In pausa" : program.isSilentTimer ? "Silenzio" : `Fase ${(activeStep.current?.index ?? 0) + 1}/${timeline.length}`}
                    </span>
                  </div>
                </div>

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
              <div className="glass-raised mx-auto w-full max-w-md space-y-5 rounded-3xl p-6">
                <div className="space-y-1 text-center">
                  <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-gain/15 text-gain ring-1 ring-inset ring-gain/30">
                    <CheckCircle2 className="size-6" />
                  </span>
                  <h3 className="pt-2 font-display text-xl font-semibold">Sessione conclusa</h3>
                  <p className="text-xs text-muted-foreground">
                    {Math.max(1, Math.round(elapsedSec / 60))} minuti di {program.title}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Variazione tensione</span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold",
                        tensionDelta < 0
                          ? "border-gain/40 bg-gain/12 text-gain"
                          : tensionDelta > 0
                            ? "border-warn/40 bg-warn/12 text-warn"
                            : "border-border text-muted-foreground",
                      )}
                    >
                      {tensionBefore}/5 → {tensionAfter}/5 ({tensionDelta > 0 ? `+${tensionDelta}` : tensionDelta} pt)
                    </span>
                  </div>
                  <TensionScale label="Rumore mentale / tensione dopo" value={tensionAfter} onChange={setTensionAfter} />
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
                              clipId: getMeditationCueClipId(program.id, step.index),
                              voiceId,
                              volume: voiceVolume,
                              fallbackText: `${step.title}. ${step.guidance}`,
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
                <Button variant="outline" onClick={() => {
                  unlockMeditationAudio()
                  clearVoiceTimer()
                  stopSpeaking()
                  offsetMsRef.current = 0
                  runStartMsRef.current = performance.now()
                  firedBellsRef.current = new Set()
                  lastSpokenIdxRef.current = -1
                  if (bellsEnabled) playMeditationBell("start")
                  setStage("running")
                }} className="rounded-xl">
                  Salta preparazione
                </Button>
              )}
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  )
}
