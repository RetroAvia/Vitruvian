"use client"

import { BatteryCharging, CheckCircle2, ChevronDown, ChevronUp, Coffee, LoaderCircle, Sparkles, ShieldAlert } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { GlossaryKey } from "@/config/glossary"
import { todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"

import { type MentalDailyLog, useUpsertMentalDailyLog } from "../api/mental"
import { DOMINANT_STATES, TRIGGER_TAGS } from "../engine/protocols"

const STATE_DOT: Record<string, string> = {
  emerald: "bg-gain",
  cyan: "bg-neon",
  gold: "bg-warn",
  amber: "bg-warn",
  crimson: "bg-danger",
  muted: "bg-muted-foreground",
}

const CAFFEINE_PRESETS = [0, 80, 160, 240]

function ScaleRow({
  label,
  value,
  onChange,
  lowLabel,
  highLabel,
  invertTone = false,
  info,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  lowLabel: string
  highLabel: string
  invertTone?: boolean
  info?: GlossaryKey
}) {
  const toneLabel = value <= 2 ? lowLabel : value >= 4 ? highLabel : "Medio"
  const toneColor = (() => {
    const good = invertTone ? value <= 2 : value >= 4
    const warn = invertTone ? value >= 4 : value <= 2
    if (good) return "text-gain"
    if (warn) return "text-warn"
    return "text-muted-foreground"
  })()

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1 font-medium text-foreground">
          {label}
          {info && <InfoTip term={info} />}
        </span>
        <span className={cn("font-mono text-[11px] font-medium tabular", toneColor)}>
          {value}/5 · {toneLabel}
        </span>
      </div>
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value === n
          const good = invertTone ? n <= 2 : n >= 4
          const warn = invertTone ? n >= 4 : n <= 2
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                onChange(n)
                playSound("tap")
              }}
              className={cn(
                "min-h-[42px] rounded-xl border font-mono text-sm font-semibold transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[40px] sm:text-xs",
                active
                  ? good
                    ? "border-gain/55 bg-gain/18 text-gain shadow-[0_0_16px_-8px_var(--gain)]"
                    : warn
                      ? "border-warn/55 bg-warn/18 text-warn shadow-[0_0_16px_-8px_var(--warn)]"
                      : "border-neon/55 bg-neon/18 text-neon shadow-[0_0_16px_-8px_var(--neon)]"
                  : "border-border/70 bg-background/45 text-muted-foreground hover:border-foreground/25 hover:text-foreground",
              )}
            >
              {n}
            </button>
          )
        })}
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground/75">
        <span>{lowLabel}</span>
        <span>{highLabel}</span>
      </div>
    </div>
  )
}

export function MentalCheckinCard({
  todayLog,
  compact = false,
  onSaved,
}: {
  todayLog?: MentalDailyLog | null
  compact?: boolean
  onSaved?: () => void
}) {
  const upsert = useUpsertMentalDailyLog()
  const today = todayISO()

  const [mood, setMood] = useState(3)
  const [anxiety, setAnxiety] = useState(2)
  const [rumination, setRumination] = useState(2)
  const [clarity, setClarity] = useState(3)
  const [energy, setEnergy] = useState(3)
  const [stress, setStress] = useState(2)
  const [caffeine, setCaffeine] = useState("")
  const [dominantState, setDominantState] = useState("calm")
  const [triggers, setTriggers] = useState<string[]>([])
  const [winNote, setWinNote] = useState("")
  const [unloadNote, setUnloadNote] = useState("")
  const [showOptional, setShowOptional] = useState(false)

  useEffect(() => {
    if (!todayLog) return
    setMood(todayLog.mood_score ?? 3)
    setAnxiety(todayLog.anxiety_score ?? 2)
    setRumination(todayLog.rumination_score ?? 2)
    setClarity(todayLog.mental_clarity ?? 3)
    setEnergy(todayLog.energy_score ?? 3)
    setStress(todayLog.stress_score ?? 2)
    setCaffeine(todayLog.caffeine_mg != null ? String(todayLog.caffeine_mg) : "")
    setDominantState(todayLog.dominant_state || "calm")
    const savedTriggers = todayLog.triggers ?? []
    setTriggers(savedTriggers)
    setWinNote(todayLog.gratitude_or_win ?? "")
    setUnloadNote(todayLog.evening_unload ?? "")
    if (savedTriggers.length > 0 || todayLog.caffeine_mg != null || todayLog.gratitude_or_win || todayLog.evening_unload) {
      setShowOptional(true)
    }
  }, [todayLog])

  const liveMentalScore = useMemo(() => {
    const parts = [
      (mood - 1) * 25,
      (clarity - 1) * 25,
      (energy - 1) * 25,
      (5 - anxiety) * 25,
      (5 - rumination) * 25,
      (5 - stress) * 25,
    ]
    let score = parts.reduce((a, b) => a + b, 0) / parts.length
    if (rumination >= 4) score -= 8
    if (anxiety >= 4) score -= 8
    const caf = caffeine.trim() ? Number.parseInt(caffeine, 10) || 0 : 0
    if (caf >= 400) score -= 5
    return Math.max(10, Math.min(100, Math.round(score)))
  }, [mood, clarity, energy, anxiety, rumination, stress, caffeine])

  const scoreTone = liveMentalScore >= 80 ? "text-gain border-gain/35 bg-gain/10" : liveMentalScore >= 62 ? "text-neon border-neon/35 bg-neon/10" : liveMentalScore >= 45 ? "text-warn border-warn/35 bg-warn/10" : "text-danger border-danger/35 bg-danger/10"

  const optionalCount =
    triggers.length + (caffeine.trim() ? 1 : 0) + (winNote.trim() ? 1 : 0) + (unloadNote.trim() ? 1 : 0)

  const toggleTrigger = (t: string) => {
    setTriggers((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await upsert.mutateAsync({
        log_date: today,
        mood_score: mood,
        anxiety_score: anxiety,
        rumination_score: rumination,
        mental_clarity: clarity,
        energy_score: energy,
        stress_score: stress,
        caffeine_mg: caffeine.trim() ? Math.min(2000, Math.max(0, Number.parseInt(caffeine, 10) || 0)) : null,
        dominant_state: dominantState,
        triggers,
        gratitude_or_win: winNote.trim() || null,
        evening_unload: unloadNote.trim() || null,
      })
      playSound("success")
      toast.success("Check-in mentale salvato", {
        description: "Pronto per il sync con ArachnoForge e Personal OS Hub.",
      })
      onSaved?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore salvataggio")
    }
  }

  return (
    <GlassCard accent="bia" className="space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-bia/15 text-bia ring-1 ring-inset ring-bia/25">
            <Sparkles className="size-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-semibold tracking-tight">Check-in Mentale (15s)</h2>
            <p className="text-xs text-muted-foreground">Fotografia istantanea per calibrare allenamento e studio.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular", scoreTone)}>
            Stima {liveMentalScore}/100
          </span>
          {todayLog && (
            <span className="inline-flex items-center gap-1 rounded-full border border-gain/35 bg-gain/12 px-2.5 py-0.5 text-[11px] font-medium text-gain">
              <CheckCircle2 className="size-3" /> Registrato
            </span>
          )}
        </div>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Risorse */}
          <div className="surface-inset space-y-4 rounded-2xl p-3.5 sm:p-4">
            <div className="flex items-center gap-2">
              <BatteryCharging className="size-4 text-gain" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-gain">Risorse</p>
                <p className="text-[11px] text-muted-foreground">Più alto è meglio</p>
              </div>
            </div>
            <ScaleRow label="Umore" value={mood} onChange={setMood} lowLabel="Basso" highLabel="Alto" />
            <ScaleRow label="Lucidità" value={clarity} onChange={setClarity} lowLabel="Offuscata" highLabel="Nitida" />
            <ScaleRow label="Energia mentale" value={energy} onChange={setEnergy} lowLabel="Scarico" highLabel="Pieno" />
          </div>

          {/* Carico */}
          <div className="surface-inset space-y-4 rounded-2xl p-3.5 sm:p-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-warn" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-warn">Carico</p>
                <p className="text-[11px] text-muted-foreground">Più basso è meglio</p>
              </div>
            </div>
            <ScaleRow label="Ansia / Tensione" value={anxiety} onChange={setAnxiety} lowLabel="Calmo" highLabel="Alta" invertTone />
            <ScaleRow label="Rimuginio" value={rumination} onChange={setRumination} lowLabel="Libero" highLabel="Bloccante" invertTone info="rumination" />
            <ScaleRow label="Stress percepito" value={stress} onChange={setStress} lowLabel="Leggero" highLabel="Intenso" invertTone />
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-xs font-semibold">Stato dominante</Label>
          <div className="flex flex-wrap gap-1.5">
            {DOMINANT_STATES.map((s) => {
              const active = dominantState === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setDominantState(s.id)
                    playSound("tap")
                  }}
                  className={cn(
                    "inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all active:scale-95",
                    active
                      ? "border-neon/55 bg-neon/15 text-foreground shadow-[0_0_16px_-10px_var(--neon)]"
                      : "border-border/70 bg-background/40 text-muted-foreground hover:border-foreground/25 hover:text-foreground",
                  )}
                >
                  <span className={cn("size-2 rounded-full", STATE_DOT[s.tone] ?? "bg-muted-foreground")} aria-hidden />
                  {s.label}
                </button>
              )
            })}
          </div>
        </div>

        {!compact && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setShowOptional((v) => !v)}
              aria-expanded={showOptional}
              className="surface-inset flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium text-foreground/90 transition-colors hover:border-neon/35"
            >
              <span className="flex items-center gap-2">
                <span>Dettagli opzionali &amp; Scarico serale</span>
                {optionalCount > 0 && (
                  <span className="rounded-full bg-neon/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-neon">
                    {optionalCount} compilat{optionalCount === 1 ? "o" : "i"}
                  </span>
                )}
              </span>
              {showOptional ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
            </button>

            {showOptional && (
              <div className="surface-inset space-y-4 rounded-2xl p-3.5 sm:p-4">
                <div className="space-y-2">
                  <Label className="text-xs">Trigger di oggi (cosa ha inciso di più?)</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {TRIGGER_TAGS.map((t) => {
                      const active = triggers.includes(t)
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => toggleTrigger(t)}
                          className={cn(
                            "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all active:scale-95",
                            active
                              ? "border-warn/55 bg-warn/15 text-warn"
                              : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {t}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="mind-caffeine" className="flex items-center gap-1.5 text-xs">
                      <Coffee className="size-3.5 text-muted-foreground" /> Caffeina (mg)
                    </Label>
                    <Input
                      id="mind-caffeine"
                      type="number"
                      min={0}
                      max={2000}
                      inputMode="numeric"
                      placeholder="es. 160"
                      value={caffeine}
                      onChange={(e) => setCaffeine(e.target.value)}
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {CAFFEINE_PRESETS.map((mg) => (
                        <button
                          key={mg}
                          type="button"
                          onClick={() => setCaffeine(String(mg))}
                          className={cn(
                            "rounded-lg border px-2 py-0.5 font-mono text-[10.5px] transition-colors",
                            caffeine === String(mg)
                              ? "border-neon/50 bg-neon/15 text-neon"
                              : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {mg === 0 ? "0 mg" : `${mg} mg`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="mind-win" className="text-xs">Una vittoria concreta di oggi (anche minuscola)</Label>
                    <Input
                      id="mind-win"
                      maxLength={240}
                      placeholder="es. Ho chiuso 2 pagine difficili senza rimandare"
                      value={winNote}
                      onChange={(e) => setWinNote(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="mind-unload" className="text-xs">Scarico serale (cosa lasci fuori dalla testa fino a domani?)</Label>
                  <Textarea
                    id="mind-unload"
                    rows={2}
                    maxLength={600}
                    placeholder="Scrivi in 1–2 righe ciò che continua a girare in testa..."
                    value={unloadNote}
                    onChange={(e) => setUnloadNote(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-muted-foreground">
            Salva in 1 tocco: si sincronizza con Readiness, ArachnoForge e Personal OS Hub.
          </p>
          <Button type="submit" disabled={upsert.isPending} className="h-11 w-full gap-2 sm:h-10 sm:w-auto sm:min-w-44">
            {upsert.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
            {todayLog ? "Aggiorna Check-in" : "Salva Check-in"}
          </Button>
        </div>
      </form>
    </GlassCard>
  )
}
