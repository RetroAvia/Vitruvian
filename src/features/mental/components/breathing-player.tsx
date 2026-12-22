"use client"

import { AudioLines, CheckCircle2, Info, Pause, Play, RotateCcw, TrendingDown, Volume2, VolumeX, Wind } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { Button } from "@/components/ui/button"
import {
  BREATHING_CLIP_IDS,
  createBreathSoundController,
  DEFAULT_MEDITATION_VOICE,
  playBreathingVoiceCue,
  preloadMeditationVoiceClips,
  stopSpeaking,
  unlockMeditationAudio,
  type BreathSoundController,
  type BreathSoundPhaseKind,
  type MeditationVoiceId,
} from "@/lib/meditation-audio"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

import { type MindRegulationSession, useLogRegulationSession } from "../api/mental"
import { GROUNDING_STEPS, REGULATION_PROTOCOLS, type RegulationProtocolId } from "../engine/protocols"

type CyclePreset = "quick" | "standard" | "deep"

function cycleCountFor(defaultCycles: number, preset: CyclePreset) {
  if (preset === "quick") return Math.max(3, Math.round(defaultCycles * 0.5))
  if (preset === "deep") return Math.round(defaultCycles * 1.5)
  return defaultCycles
}

function phaseColor(label: string) {
  const lower = label.toLowerCase()
  if (lower.includes("espira")) return { stroke: "var(--gain)", text: "text-gain", border: "border-gain/50", glow: "bg-gain/18" }
  if (lower.includes("trattieni") || lower.includes("pausa")) return { stroke: "var(--bia)", text: "text-bia", border: "border-bia/50", glow: "bg-bia/18" }
  return { stroke: "var(--neon)", text: "text-neon", border: "border-neon/50", glow: "bg-neon/18" }
}

function mapPhaseToSoundKind(label: string): BreathSoundPhaseKind {
  const lower = label.trim().toLowerCase()
  if (lower.includes("doppio inspiro")) return "double_inhale"
  if (lower.includes("inspira")) return "inhale"
  if (lower.includes("espira")) return "exhale"
  if (lower.includes("trattieni")) return "hold"
  return "pause"
}

function TensionPicker({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-semibold text-foreground">{value}/5</span>
      </div>
      <div className="grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value === n
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              aria-pressed={active}
              className={cn(
                "h-9 rounded-lg border font-mono text-xs font-semibold transition-all active:scale-95",
                active
                  ? n <= 2
                    ? "border-gain/55 bg-gain/18 text-gain"
                    : n >= 4
                      ? "border-warn/55 bg-warn/18 text-warn"
                      : "border-neon/55 bg-neon/18 text-neon"
                  : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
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

export function BreathingPlayer({
  defaultProtocol = "physiological_sigh",
  sessions = [],
}: {
  defaultProtocol?: RegulationProtocolId
  sessions?: MindRegulationSession[]
}) {
  const logSession = useLogRegulationSession()
  const storedVoiceId = useUiStore((s) => s.meditationVoiceId)
  const storedVoiceVolume = useUiStore((s) => s.meditationVoiceVolume)
  const storedBreathingVoice = useUiStore((s) => s.breathingVoiceEnabled)
  const setBreathingVoiceEnabled = useUiStore((s) => s.setBreathingVoiceEnabled)

  const voiceId: MeditationVoiceId =
    storedVoiceId === "aura" || storedVoiceId === "enea" ? storedVoiceId : DEFAULT_MEDITATION_VOICE
  const voiceVolume =
    typeof storedVoiceVolume === "number" && Number.isFinite(storedVoiceVolume)
      ? Math.max(0.25, Math.min(1, storedVoiceVolume))
      : 0.85
  const voiceEnabled = Boolean(storedBreathingVoice)

  const [selectedId, setSelectedId] = useState<string>(defaultProtocol)
  const [preset, setPreset] = useState<CyclePreset>("standard")
  const [cueSound, setCueSound] = useState(true)
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(false)
  const [cycle, setCycle] = useState(1)
  const [phaseIdx, setPhaseIdx] = useState(0)
  const [elapsedInPhase, setElapsedInPhase] = useState(0)
  const [totalSec, setTotalSec] = useState(0)
  const [anxietyBefore, setAnxietyBefore] = useState<number>(3)
  const [anxietyAfter, setAnxietyAfter] = useState<number>(2)
  const [groundDone, setGroundDone] = useState<boolean[]>([false, false, false, false, false])

  // Timestamp-based refs prevent drift and avoid side-effects inside setState updaters
  const phaseStartRef = useRef<number>(0)
  const phaseOffsetMsRef = useRef<number>(0)
  const totalStartRef = useRef<number>(0)
  const totalOffsetMsRef = useRef<number>(0)
  const cycleRef = useRef(1)
  const phaseIdxRef = useRef(0)
  const groundingStartedAtRef = useRef<number | null>(null)
  const breathSoundRef = useRef<BreathSoundController | null>(null)

  const ensureBreathSound = useCallback(() => {
    breathSoundRef.current ??= createBreathSoundController()
    return breathSoundRef.current
  }, [])

  const protocol = useMemo(
    () => REGULATION_PROTOCOLS.find((p) => p.id === selectedId) ?? REGULATION_PROTOCOLS[0],
    [selectedId],
  )
  const isGrounding = selectedId === "grounding_54321"
  const targetCycles = cycleCountFor(protocol.defaultCycles, preset)
  const singleCycleSec = protocol.phases.reduce((sum, p) => sum + p.seconds, 0)
  const estimatedTotalSec = Math.round(singleCycleSec * targetCycles)
  const phase = protocol.phases[phaseIdx] ?? protocol.phases[0]
  const pStyle = phaseColor(phase.label)

  const effectiveness = useMemo(() => {
    const valid = sessions.filter((s) => s.anxiety_before != null && s.anxiety_after != null)
    if (valid.length === 0) return null
    const avgDrop = valid.reduce((sum, s) => sum + ((s.anxiety_before ?? 0) - (s.anxiety_after ?? 0)), 0) / valid.length
    return { count: valid.length, avgDrop }
  }, [sessions])

  const emitCue = useCallback(
    (kind: "tap" | "success") => {
      if (cueSound) playSound(kind)
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(kind === "success" ? [30, 40, 30] : 16)
      }
    },
    [cueSound],
  )

  const reset = useCallback(() => {
    stopSpeaking()
    breathSoundRef.current?.stop()
    setRunning(false)
    setDone(false)
    setCycle(1)
    setPhaseIdx(0)
    setElapsedInPhase(0)
    setTotalSec(0)
    setGroundDone([false, false, false, false, false])
    phaseStartRef.current = 0
    phaseOffsetMsRef.current = 0
    totalStartRef.current = 0
    totalOffsetMsRef.current = 0
    cycleRef.current = 1
    phaseIdxRef.current = 0
    groundingStartedAtRef.current = null
  }, [])

  useEffect(() => {
    return () => {
      stopSpeaking()
      breathSoundRef.current?.stop()
    }
  }, [])

  // Suono armonico sincronizzato al respiro (sale sull'inspiro, scende sull'espiro)
  useEffect(() => {
    if (running && !isGrounding && cueSound) {
      const ctrl = ensureBreathSound()
      ctrl.start(0.55)
      ctrl.setPhase(mapPhaseToSoundKind(phase.label), phase.seconds)
    } else {
      breathSoundRef.current?.stop()
    }
  }, [running, isGrounding, cueSound, phase.label, phase.seconds, ensureBreathSound])

  useEffect(() => {
    if (!running || isGrounding) return
    const now = performance.now()
    phaseStartRef.current = now
    totalStartRef.current = now

    const tick = window.setInterval(() => {
      const current = performance.now()
      const currentTotalMs = totalOffsetMsRef.current + (current - totalStartRef.current)
      const currentPhaseMs = phaseOffsetMsRef.current + (current - phaseStartRef.current)
      const currentPhase = protocol.phases[phaseIdxRef.current] ?? protocol.phases[0]

      setTotalSec(currentTotalMs / 1000)

      if (currentPhaseMs >= currentPhase.seconds * 1000) {
        const nextPhaseIdx = phaseIdxRef.current + 1
        if (nextPhaseIdx >= protocol.phases.length) {
          if (cycleRef.current >= targetCycles) {
            totalOffsetMsRef.current = currentTotalMs
            phaseOffsetMsRef.current = 0
            setRunning(false)
            setDone(true)
            setElapsedInPhase(currentPhase.seconds)
            breathSoundRef.current?.stop()
            emitCue("success")
            if (voiceEnabled) {
              playBreathingVoiceCue("Completato", { voiceId, volume: voiceVolume })
            }
            return
          }
          cycleRef.current += 1
          phaseIdxRef.current = 0
          setCycle(cycleRef.current)
          setPhaseIdx(0)
          if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(14)
          if (voiceEnabled) {
            const nextLabel = protocol.phases[0]?.label
            if (nextLabel) playBreathingVoiceCue(nextLabel, { voiceId, volume: voiceVolume })
          }
        } else {
          phaseIdxRef.current = nextPhaseIdx
          setPhaseIdx(nextPhaseIdx)
          if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(14)
          if (voiceEnabled) {
            const nextLabel = protocol.phases[nextPhaseIdx]?.label
            if (nextLabel) playBreathingVoiceCue(nextLabel, { voiceId, volume: voiceVolume })
          }
        }
        phaseStartRef.current = current
        phaseOffsetMsRef.current = 0
        setElapsedInPhase(0)
      } else {
        setElapsedInPhase(currentPhaseMs / 1000)
      }
    }, 50)

    return () => {
      const stopNow = performance.now()
      phaseOffsetMsRef.current += stopNow - phaseStartRef.current
      totalOffsetMsRef.current += stopNow - totalStartRef.current
      window.clearInterval(tick)
    }
  }, [running, isGrounding, protocol, targetCycles, emitCue, voiceEnabled, voiceId, voiceVolume])

  const handleSaveSession = async () => {
    const rawSec = isGrounding
      ? groundingStartedAtRef.current != null
        ? (Date.now() - groundingStartedAtRef.current) / 1000
        : 60
      : totalSec || estimatedTotalSec
    const durationSec = Math.min(3600, Math.max(15, Math.round(rawSec)))
    try {
      await logSession.mutateAsync({
        protocol: selectedId,
        duration_sec: durationSec,
        anxiety_before: anxietyBefore,
        anxiety_after: anxietyAfter,
      })
      toast.success("Sessione di regolazione registrata", {
        description:
          anxietyBefore > anxietyAfter
            ? `Tensione ridotta di ${anxietyBefore - anxietyAfter} punt${anxietyBefore - anxietyAfter === 1 ? "o" : "i"}.`
            : "Aggiunta alle tue statistiche personali.",
      })
      reset()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore salvataggio sessione")
    }
  }

  const phaseProgress = Math.max(0, Math.min(1, phase.seconds > 0 ? elapsedInPhase / phase.seconds : 0))
  const ringSize = 188
  const ringStroke = 5
  const ringR = (ringSize - ringStroke) / 2
  const ringC = 2 * Math.PI * ringR
  const tensionDelta = anxietyAfter - anxietyBefore

  return (
    <GlassCard accent="neon" className="flex flex-col space-y-5 p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-neon/15 text-neon ring-1 ring-inset ring-neon/25">
            <Wind className="size-4" />
          </span>
          <div>
            <h2 className="flex items-center gap-1.5 font-display text-base font-semibold tracking-tight">
              Reset Fisiologico Immediato
              <InfoTip term="physiological_sigh" />
            </h2>
            <p className="text-xs text-muted-foreground">Interrompe il loop fisico dello stress in 60–120 secondi.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {effectiveness && (
            <span className="inline-flex items-center gap-1 rounded-full border border-gain/30 bg-gain/10 px-2.5 py-0.5 text-[10.5px] font-medium text-gain">
              <TrendingDown className="size-3" />
              {effectiveness.count} sess.
              {effectiveness.avgDrop > 0 ? ` · -${effectiveness.avgDrop.toFixed(1)}` : ""}
            </span>
          )}
          {!isGrounding && (
            <button
              type="button"
              onClick={() => {
                const next = !voiceEnabled
                setBreathingVoiceEnabled(next)
                if (next) {
                  unlockMeditationAudio()
                  preloadMeditationVoiceClips(voiceId, [...BREATHING_CLIP_IDS])
                } else {
                  stopSpeaking()
                }
              }}
              aria-pressed={voiceEnabled}
              aria-label={voiceEnabled ? "Disattiva voce guida respiro" : "Attiva voce guida respiro"}
              title={voiceEnabled ? "Disattiva voce guida respiro" : "Attiva voce guida respiro"}
              className={cn(
                "inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors",
                voiceEnabled
                  ? "border-gain/50 bg-gain/12 text-gain"
                  : "border-border/70 bg-background/40 text-muted-foreground hover:text-foreground",
              )}
            >
              <AudioLines className="size-3.5" />
              <span>Voce</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCueSound((v) => !v)}
            aria-label={cueSound ? "Disattiva segnali sonori" : "Attiva segnali sonori"}
            className="grid size-8 place-items-center rounded-lg border border-border/70 bg-background/40 text-muted-foreground transition-colors hover:text-foreground"
          >
            {cueSound ? <Volume2 className="size-3.5 text-neon" /> : <VolumeX className="size-3.5" />}
          </button>
        </div>
      </div>

      {/* Protocol Selector */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {REGULATION_PROTOCOLS.map((p) => {
          const active = selectedId === p.id
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelectedId(p.id)
                reset()
              }}
              className={cn(
                "rounded-xl border px-3 py-2 text-left transition-all active:scale-[0.98]",
                active
                  ? "border-neon/50 bg-neon/12 text-foreground shadow-[0_0_18px_-10px_var(--neon)]"
                  : "border-border/60 bg-background/40 text-muted-foreground hover:border-border hover:text-foreground",
              )}
            >
              <p className="truncate text-xs font-semibold">{p.name.replace(" 4-4-4-4", "")}</p>
              <p className="mt-0.5 font-mono text-[10px] opacity-80">{p.durationLabel}</p>
            </button>
          )
        })}
        <button
          type="button"
          onClick={() => {
            setSelectedId("grounding_54321")
            reset()
            groundingStartedAtRef.current = Date.now()
          }}
          className={cn(
            "rounded-xl border px-3 py-2 text-left transition-all active:scale-[0.98]",
            isGrounding
              ? "border-neon/50 bg-neon/12 text-foreground shadow-[0_0_18px_-10px_var(--neon)]"
              : "border-border/60 bg-background/40 text-muted-foreground hover:border-border hover:text-foreground",
          )}
        >
          <p className="truncate text-xs font-semibold">Grounding 5-4-3-2-1</p>
          <p className="mt-0.5 font-mono text-[10px] opacity-80">Sensoriale</p>
        </button>
      </div>

      {/* When to use / Science callout */}
      <div className="surface-inset flex items-start gap-2.5 rounded-2xl p-3 text-xs">
        <Info className="mt-0.5 size-4 shrink-0 text-neon" />
        <div className="space-y-1">
          {isGrounding ? (
            <>
              <p className="font-semibold text-foreground">Quando usarlo: rimuginio intenso o sensazione di sopraffazione</p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                Sposta l&apos;attenzione dai pensieri astratti alle percezioni fisiche immediate: in 60 secondi riporta il cervello nel presente.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-foreground">Quando usarlo: {protocol.whenToUse ?? protocol.subtitle}</p>
              {protocol.howItWorks && <p className="text-[11.5px] leading-relaxed text-muted-foreground">{protocol.howItWorks}</p>}
            </>
          )}
        </div>
      </div>

      {/* Breathing Orb or Grounding Steps */}
      {!isGrounding ? (
        <div className="flex flex-col items-center gap-4 py-1">
          {/* Duration Preset */}
          <div className="inline-flex rounded-xl border border-border/70 bg-background/45 p-0.5 text-[11px]">
            {(
              [
                { id: "quick", label: `Rapido · ${cycleCountFor(protocol.defaultCycles, "quick")} cicli` },
                { id: "standard", label: `Standard · ${protocol.defaultCycles}` },
                { id: "deep", label: `Profondo · ${cycleCountFor(protocol.defaultCycles, "deep")}` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={running}
                onClick={() => {
                  setPreset(opt.id)
                  reset()
                }}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-medium transition-colors disabled:opacity-50",
                  preset === opt.id ? "bg-accent text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Orb + Circular Progress Ring */}
          <div className="relative flex size-[188px] items-center justify-center">
            <svg viewBox={`0 0 ${ringSize} ${ringSize}`} className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx={ringSize / 2} cy={ringSize / 2} r={ringR} fill="none" stroke="var(--muted)" strokeWidth={ringStroke} opacity="0.55" />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={ringR}
                fill="none"
                stroke={done ? "var(--gain)" : pStyle.stroke}
                strokeWidth={ringStroke}
                strokeLinecap="round"
                strokeDasharray={ringC}
                strokeDashoffset={ringC * (1 - (done ? 1 : running ? phaseProgress : 0))}
                className="transition-[stroke-dashoffset] duration-75 ease-linear"
              />
            </svg>
            <div
              className={cn(
                "absolute size-32 rounded-full blur-2xl transition-transform ease-in-out",
                done ? "bg-gain/20" : pStyle.glow,
              )}
              style={{
                transform: `scale(${running ? phase.scale * 0.92 : 0.86})`,
                transitionDuration: `${running ? Math.round(phase.seconds * 1000) : 400}ms`,
              }}
            />
            <div
              className={cn(
                "relative flex size-[124px] flex-col items-center justify-center rounded-full border bg-background/85 text-center shadow-xl transition-transform ease-in-out",
                done ? "border-gain/55" : pStyle.border,
              )}
              style={{
                transform: `scale(${running ? Math.min(1.16, phase.scale * 0.88) : 0.96})`,
                transitionDuration: `${running ? Math.round(phase.seconds * 1000) : 400}ms`,
              }}
            >
              <span className={cn("font-display text-sm font-semibold", done ? "text-gain" : pStyle.text)}>
                {done ? "Completato" : running ? phase.label : "Pronto"}
              </span>
              <span className="mt-0.5 font-mono text-2xl font-bold tabular text-foreground">
                {done
                  ? `${Math.round(totalSec)}s`
                  : running
                    ? `${Math.max(0.1, phase.seconds - elapsedInPhase).toFixed(1)}`
                    : `~${estimatedTotalSec}s`}
              </span>
              {running && <span className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">secondi</span>}
            </div>
          </div>

          {/* Cycle Dots */}
          <div className="flex flex-wrap items-center justify-center gap-1.5" aria-label={`Ciclo ${cycle} di ${targetCycles}`}>
            {Array.from({ length: Math.min(targetCycles, 14) }).map((_, idx) => (
              <span
                key={idx}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  done || idx + 1 < cycle
                    ? "w-4 bg-gain"
                    : idx + 1 === cycle && running
                      ? "w-5 bg-neon"
                      : "w-1.5 bg-muted",
                )}
              />
            ))}
          </div>

          <p className="min-h-[2.2rem] max-w-sm text-center text-xs leading-relaxed text-muted-foreground">
            {done
              ? "Ottimo reset. Segna la tensione qui sotto per tracciare quanto funziona su di te."
              : running
                ? `${phase.hint} · Ciclo ${cycle} di ${targetCycles}`
                : protocol.subtitle}
          </p>

          <div className="flex w-full items-center justify-center gap-2 sm:w-auto">
            {!done && (
              <Button
                type="button"
                variant={running ? "outline" : "default"}
                onClick={() => {
                  if (running) {
                    stopSpeaking()
                    breathSoundRef.current?.stop()
                    setRunning(false)
                  } else {
                    unlockMeditationAudio()
                    if (voiceEnabled) {
                      preloadMeditationVoiceClips(voiceId, [...BREATHING_CLIP_IDS])
                      if (totalSec === 0) {
                        playBreathingVoiceCue(phase.label, { voiceId, volume: voiceVolume })
                      }
                    }
                    setRunning(true)
                  }
                }}
                className="h-11 flex-1 gap-2 sm:h-10 sm:min-w-36 sm:flex-none"
              >
                {running ? <Pause className="size-4" /> : <Play className="size-4" />}
                {running ? "Pausa" : totalSec > 0 ? "Riprendi" : "Avvia reset"}
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={reset} className="h-11 gap-1.5 sm:h-10">
              <RotateCcw className="size-4" /> Reset
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {GROUNDING_STEPS.map((step, i) => {
            const checked = groundDone[i]
            return (
              <button
                key={step.count}
                type="button"
                onClick={() => {
                  if (groundingStartedAtRef.current == null) groundingStartedAtRef.current = Date.now()
                  const next = [...groundDone]
                  next[i] = !next[i]
                  setGroundDone(next)
                  emitCue("tap")
                  if (next.every(Boolean)) {
                    setDone(true)
                    emitCue("success")
                  }
                }}
                className={cn(
                  "flex min-h-[54px] w-full items-start gap-3 rounded-xl border p-3 text-left transition-all active:scale-[0.99]",
                  checked ? "border-gain/45 bg-gain/10" : "border-border/60 bg-background/40 hover:border-border",
                )}
              >
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg font-mono text-sm font-bold", checked ? "bg-gain/20 text-gain" : "bg-neon/15 text-neon")}>
                  {step.count}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground">{step.label}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{step.hint}</p>
                </div>
                {checked && <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-gain" />}
              </button>
            )
          })}
        </div>
      )}

      {/* Tactile Tension Logger */}
      <div className="space-y-3 border-t border-border/60 pt-4">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-foreground">Registra efficacia</span>
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold",
              tensionDelta < 0
                ? "border-gain/40 bg-gain/12 text-gain"
                : tensionDelta > 0
                  ? "border-warn/40 bg-warn/12 text-warn"
                  : "border-border/60 bg-background/40 text-muted-foreground",
            )}
          >
            {tensionDelta < 0 ? `${tensionDelta} pt tensione` : tensionDelta > 0 ? `+${tensionDelta} pt` : "Stabile"}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <TensionPicker label="Tensione prima" value={anxietyBefore} onChange={setAnxietyBefore} />
          <TensionPicker label="Tensione dopo" value={anxietyAfter} onChange={setAnxietyAfter} />
        </div>
        <Button type="button" variant="secondary" disabled={logSession.isPending} onClick={() => void handleSaveSession()} className="h-10 w-full">
          Salva sessione di regolazione
        </Button>
      </div>
    </GlassCard>
  )
}
