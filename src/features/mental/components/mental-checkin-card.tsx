"use client"

import { CheckCircle2, Coffee, LoaderCircle, Sparkles } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"

import { type MentalDailyLog, useUpsertMentalDailyLog } from "../api/mental"
import { DOMINANT_STATES, TRIGGER_TAGS } from "../engine/protocols"

function ScaleRow({
  label,
  value,
  onChange,
  lowLabel,
  highLabel,
  invertTone = false,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  lowLabel: string
  highLabel: string
  invertTone?: boolean
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="font-mono text-muted-foreground">
          {value}/5 · {value <= 2 ? lowLabel : value >= 4 ? highLabel : "Medio"}
        </span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value === n
          const good = invertTone ? n <= 2 : n >= 4
          const warn = invertTone ? n >= 4 : n <= 2
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              className={cn(
                "h-9 rounded-xl border text-xs font-mono font-semibold transition-all",
                active
                  ? good
                    ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                    : warn
                      ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                      : "border-primary/60 bg-primary/20 text-foreground"
                  : "border-border/60 bg-background/40 text-muted-foreground hover:border-border hover:text-foreground",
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
    setTriggers(todayLog.triggers ?? [])
    setWinNote(todayLog.gratitude_or_win ?? "")
    setUnloadNote(todayLog.evening_unload ?? "")
  }, [todayLog])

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
    <GlassCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          <div>
            <h2 className="font-display text-base font-semibold">Check-in Mentale (15s)</h2>
            <p className="text-xs text-muted-foreground">Sincronizzato con il carico di allenamento e studio.</p>
          </div>
        </div>
        {todayLog && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
            <CheckCircle2 className="size-3" /> Registrato oggi
          </span>
        )}
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
        <div className={cn("grid gap-3.5", compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 md:grid-cols-2")}>
          <ScaleRow label="Umore" value={mood} onChange={setMood} lowLabel="Basso" highLabel="Alto" />
          <ScaleRow label="Lucidità" value={clarity} onChange={setClarity} lowLabel="Offuscata" highLabel="Nitida" />
          <ScaleRow label="Ansia / Tensione" value={anxiety} onChange={setAnxiety} lowLabel="Calmo" highLabel="Alta" invertTone />
          <ScaleRow label="Rimuginio" value={rumination} onChange={setRumination} lowLabel="Libero" highLabel="Bloccante" invertTone />
          <ScaleRow label="Energia mentale" value={energy} onChange={setEnergy} lowLabel="Scarico" highLabel="Pieno" />
          <ScaleRow label="Stress percepito" value={stress} onChange={setStress} lowLabel="Leggero" highLabel="Intenso" invertTone />
        </div>

        <div className="space-y-2">
          <Label className="text-xs">Stato dominante</Label>
          <div className="flex flex-wrap gap-1.5">
            {DOMINANT_STATES.map((s) => {
              const active = dominantState === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setDominantState(s.id)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs transition-colors",
                    active
                      ? "border-primary/60 bg-primary/20 font-medium text-foreground"
                      : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {s.label}
                </button>
              )
            })}
          </div>
        </div>

        {!compact && (
          <>
            <div className="space-y-2">
              <Label className="text-xs">Trigger di oggi (opzionale)</Label>
              <div className="flex flex-wrap gap-1.5">
                {TRIGGER_TAGS.map((t) => {
                  const active = triggers.includes(t)
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTrigger(t)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                        active
                          ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                          : "border-border/50 bg-background/30 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1 text-xs">
                  <Coffee className="size-3.5 text-muted-foreground" /> Caffeina (mg)
                </Label>
                <Input
                  type="number"
                  min={0}
                  max={2000}
                  inputMode="numeric"
                  placeholder="es. 160"
                  value={caffeine}
                  onChange={(e) => setCaffeine(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label className="text-xs">Una vittoria concreta di oggi (anche minuscola)</Label>
                <Input
                  maxLength={240}
                  placeholder="es. Ho chiuso 2 pagine difficili senza rimandare"
                  value={winNote}
                  onChange={(e) => setWinNote(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Scarico serale (cosa lasci fuori dalla testa fino a domani?)</Label>
              <Textarea
                rows={2}
                maxLength={600}
                placeholder="Scrivi in 1-2 righe ciò che continua a girare in testa..."
                value={unloadNote}
                onChange={(e) => setUnloadNote(e.target.value)}
              />
            </div>
          </>
        )}

        <Button type="submit" disabled={upsert.isPending} className="w-full sm:w-auto gap-2">
          {upsert.isPending && <LoaderCircle className="size-4 animate-spin" />}
          {todayLog ? "Aggiorna Check-in di oggi" : "Salva Check-in"}
        </Button>
      </form>
    </GlassCard>
  )
}
