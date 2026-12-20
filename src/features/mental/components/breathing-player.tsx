"use client"

import { CheckCircle2, Pause, Play, RotateCcw, Wind } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"

import { useLogRegulationSession } from "../api/mental"
import { GROUNDING_STEPS, REGULATION_PROTOCOLS, type RegulationProtocolId } from "../engine/protocols"

export function BreathingPlayer({ defaultProtocol = "physiological_sigh" }: { defaultProtocol?: RegulationProtocolId }) {
  const logSession = useLogRegulationSession()
  const [selectedId, setSelectedId] = useState<string>(defaultProtocol)
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(false)
  const [cycle, setCycle] = useState(1)
  const [phaseIdx, setPhaseIdx] = useState(0)
  const [elapsedInPhase, setElapsedInPhase] = useState(0)
  const [totalSec, setTotalSec] = useState(0)
  const [anxietyBefore, setAnxietyBefore] = useState<number>(3)
  const [anxietyAfter, setAnxietyAfter] = useState<number>(2)
  const [groundDone, setGroundDone] = useState<boolean[]>([false, false, false, false, false])

  const startedAtRef = useRef<number>(0)
  const protocol = useMemo(
    () => REGULATION_PROTOCOLS.find((p) => p.id === selectedId) ?? REGULATION_PROTOCOLS[0],
    [selectedId],
  )
  const isGrounding = selectedId === "grounding_54321"
  const phase = protocol.phases[phaseIdx] ?? protocol.phases[0]

  useEffect(() => {
    if (!running || isGrounding) return
    const tick = setInterval(() => {
      setTotalSec((s) => s + 0.1)
      setElapsedInPhase((e) => {
        const next = e + 0.1
        if (next >= phase.seconds) {
          const nextPhase = phaseIdx + 1
          if (nextPhase >= protocol.phases.length) {
            if (cycle >= protocol.defaultCycles) {
              setRunning(false)
              setDone(true)
              playSound("success")
              return 0
            }
            setCycle((c) => c + 1)
            setPhaseIdx(0)
          } else {
            setPhaseIdx(nextPhase)
            playSound("tap")
          }
          return 0
        }
        return next
      })
    }, 100)
    return () => clearInterval(tick)
  }, [running, isGrounding, phase.seconds, phaseIdx, protocol, cycle])

  const reset = () => {
    setRunning(false)
    setDone(false)
    setCycle(1)
    setPhaseIdx(0)
    setElapsedInPhase(0)
    setTotalSec(0)
    setGroundDone([false, false, false, false, false])
  }

  const handleSaveSession = async () => {
    const durationSec = Math.max(15, Math.round(totalSec || (isGrounding ? Math.max(30, (Date.now() - startedAtRef.current) / 1000) : 80)))
    try {
      await logSession.mutateAsync({
        protocol: selectedId,
        duration_sec: durationSec,
        anxiety_before: anxietyBefore,
        anxiety_after: anxietyAfter,
      })
      toast.success("Sessione di regolazione registrata", {
        description: anxietyBefore > anxietyAfter ? `Tensione ridotta di ${anxietyBefore - anxietyAfter} punti.` : undefined,
      })
      reset()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore salvataggio sessione")
    }
  }

  return (
    <GlassCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wind className="size-4 text-cyan-400" />
          <div>
            <h2 className="font-display text-base font-semibold">Reset Fisiologico Immediato</h2>
            <p className="text-xs text-muted-foreground">Interrompe il loop fisico dell&apos;ansia in 60–120 secondi.</p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {REGULATION_PROTOCOLS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setSelectedId(p.id)
              reset()
            }}
            className={cn(
              "rounded-full border px-3 py-1 text-xs transition-colors",
              selectedId === p.id
                ? "border-cyan-400/60 bg-cyan-500/15 font-medium text-cyan-200"
                : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
            )}
          >
            {p.name} · {p.durationLabel}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setSelectedId("grounding_54321")
            startedAtRef.current = Date.now()
            reset()
          }}
          className={cn(
            "rounded-full border px-3 py-1 text-xs transition-colors",
            isGrounding
              ? "border-cyan-400/60 bg-cyan-500/15 font-medium text-cyan-200"
              : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
          )}
        >
          Grounding 5-4-3-2-1
        </button>
      </div>

      {!isGrounding ? (
        <div className="flex flex-col items-center gap-5 py-4">
          <div className="relative flex size-44 items-center justify-center">
            <div
              className={cn(
                "absolute inset-0 rounded-full border border-cyan-400/30 bg-cyan-500/10 blur-xl transition-transform ease-in-out",
              )}
              style={{
                transform: `scale(${running ? phase.scale : 0.92})`,
                transitionDuration: `${Math.round(phase.seconds * 1000)}ms`,
              }}
            />
            <div
              className="relative flex size-32 flex-col items-center justify-center rounded-full border border-cyan-300/50 bg-background/70 text-center shadow-lg transition-transform ease-in-out"
              style={{
                transform: `scale(${running ? phase.scale : 0.95})`,
                transitionDuration: `${Math.round(phase.seconds * 1000)}ms`,
              }}
            >
              <span className="font-display text-sm font-semibold text-cyan-200">
                {done ? "Completato" : running ? phase.label : "Pronto"}
              </span>
              <span className="mt-0.5 font-mono text-xl font-bold text-foreground">
                {done ? `${Math.round(totalSec)}s` : running ? `${Math.max(0.1, phase.seconds - elapsedInPhase).toFixed(1)}s` : protocol.durationLabel}
              </span>
            </div>
          </div>

          <p className="max-w-sm text-center text-xs text-muted-foreground">
            {done
              ? "Ottimo lavoro. Registra come ti senti ora per misurare l'effetto nel tempo."
              : running
                ? `${phase.hint} · Ciclo ${cycle}/${protocol.defaultCycles}`
                : protocol.subtitle}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {!done && (
              <Button
                type="button"
                variant={running ? "outline" : "default"}
                onClick={() => {
                  if (!running && totalSec === 0) startedAtRef.current = Date.now()
                  setRunning((r) => !r)
                }}
                className="gap-2"
              >
                {running ? <Pause className="size-4" /> : <Play className="size-4" />}
                {running ? "Pausa" : totalSec > 0 ? "Riprendi" : "Avvia"}
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={reset} className="gap-1.5">
              <RotateCcw className="size-4" /> Reset
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2 py-2">
          {GROUNDING_STEPS.map((step, i) => {
            const checked = groundDone[i]
            return (
              <button
                key={step.count}
                type="button"
                onClick={() => {
                  const next = [...groundDone]
                  next[i] = !next[i]
                  setGroundDone(next)
                  if (next.every(Boolean)) {
                    setDone(true)
                    playSound("success")
                  }
                }}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors",
                  checked ? "border-emerald-500/40 bg-emerald-500/10" : "border-border/60 bg-background/40 hover:border-border",
                )}
              >
                <span className={cn("font-mono text-lg font-bold", checked ? "text-emerald-300" : "text-cyan-300")}>
                  {step.count}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground">{step.label}</p>
                  <p className="text-[11px] text-muted-foreground">{step.hint}</p>
                </div>
                {checked && <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />}
              </button>
            )
          })}
        </div>
      )}

      <div className="border-t border-border/50 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Tensione prima:</span>
            <select
              value={anxietyBefore}
              onChange={(e) => setAnxietyBefore(Number(e.target.value))}
              className="rounded-lg border border-border bg-background px-2 py-1 font-mono text-xs"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}/5
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Dopo:</span>
            <select
              value={anxietyAfter}
              onChange={(e) => setAnxietyAfter(Number(e.target.value))}
              className="rounded-lg border border-border bg-background px-2 py-1 font-mono text-xs"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}/5
                </option>
              ))}
            </select>
          </div>
          <Button type="button" size="sm" variant="secondary" disabled={logSession.isPending} onClick={() => void handleSaveSession()}>
            Salva sessione
          </Button>
        </div>
      </div>
    </GlassCard>
  )
}
