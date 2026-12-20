"use client"

import { BatteryCharging, Calendar, Check, ChevronDown, LoaderCircle, ShieldCheck, SlidersHorizontal, Sparkles, Trash2 } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useAddCalendarPeriod, useDeleteCalendarPeriod } from "@/features/checkin/api/checkin"
import { daysBetween, formatDate, shiftISO, todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import type { CalendarPeriod } from "@/types/domain"

import { isoWeekday } from "../engine/analysis"
import {
  DELOAD_PRESETS,
  extractDeloadPreset,
  formatDeloadPeriodNotes,
  type DeloadAssessment,
  type DeloadPreset,
} from "../engine/deload"

const SNOOZE_KEY = "vitruvian-deload-snooze-until"

function readSnooze(): string | null {
  try {
    return localStorage.getItem(SNOOZE_KEY)
  } catch {
    return null
  }
}

function writeSnooze(until: string | null) {
  try {
    if (until) localStorage.setItem(SNOOZE_KEY, until)
    else localStorage.removeItem(SNOOZE_KEY)
  } catch {
    /* ignore */
  }
}

export function DeloadCard({
  assessment,
  compact = false,
}: {
  assessment: DeloadAssessment
  periods?: CalendarPeriod[]
  compact?: boolean
}) {
  const today = todayISO()
  const addPeriod = useAddCalendarPeriod()
  const deletePeriod = useDeleteCalendarPeriod()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [snoozedUntil, setSnoozedUntil] = useState<string | null>(null)
  const [showFactors, setShowFactors] = useState(false)

  // Stato dialog manuale
  const [preset, setPreset] = useState<DeloadPreset>(assessment.recommendedPreset)
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(shiftISO(today, 6))

  useEffect(() => {
    setSnoozedUntil(readSnooze())
  }, [])

  useEffect(() => {
    setPreset(assessment.recommendedPreset)
  }, [assessment.recommendedPreset])

  const isSnoozed = Boolean(snoozedUntil && snoozedUntil >= today)
  const active = assessment.activePeriod
  const upcoming = assessment.upcomingPeriod
  const isRecommended = !active && (assessment.level === "recommended" || assessment.level === "urgent") && !isSnoozed

  const nextMonday = shiftISO(today, 8 - isoWeekday(today))
  const thisMonday = shiftISO(today, -(isoWeekday(today) - 1))

  async function activateRange(from: string, to: string, chosenPreset: DeloadPreset) {
    try {
      await addPeriod.mutateAsync({
        label: "Settimana di scarico",
        kind: "deload",
        start_date: from,
        end_date: to,
        pause_streaks: true,
        calorie_mode: "maintenance",
        training_mode: "deload",
        notes: formatDeloadPeriodNotes(chosenPreset),
      })
      writeSnooze(null)
      setSnoozedUntil(null)
      setDialogOpen(false)
      playSound("success")
      toast.success("Settimana di scarico attivata", {
        description: `${formatDate(from, "short")} → ${formatDate(to, "short")} · I tuoi progressi e record restano protetti.`,
      })
    } catch (err) {
      playSound("error")
      toast.error("Impossibile attivare lo scarico", { description: err instanceof Error ? err.message : undefined })
    }
  }

  async function endDeloadEarly(p: CalendarPeriod) {
    try {
      if (p.start_date < today) {
        const yesterday = shiftISO(today, -1)
        await addPeriod.mutateAsync({
          label: p.label,
          kind: p.kind,
          start_date: p.start_date,
          end_date: yesterday,
          pause_streaks: p.pause_streaks,
          calorie_mode: p.calorie_mode,
          training_mode: p.training_mode,
          notes: p.notes,
        })
      }
      await deletePeriod.mutateAsync(p.id)
      playSound("tap")
      toast.success("Scarico terminato", {
        description: p.start_date < today ? "Le sedute già svolte fino a ieri restano protette come scarico." : undefined,
      })
    } catch (err) {
      toast.error("Errore chiusura scarico", { description: err instanceof Error ? err.message : undefined })
    }
  }

  function openManualDialog(defaultStart = today, defaultEnd = shiftISO(today, 6)) {
    setStartDate(defaultStart)
    setEndDate(defaultEnd)
    setPreset(assessment.recommendedPreset)
    setDialogOpen(true)
  }

  const busy = addPeriod.isPending || deletePeriod.isPending

  // Modalità attiva: banner chiaro e sereno con protezione progressi
  if (active) {
    const activePreset = extractDeloadPreset(active)
    const cfg = DELOAD_PRESETS[activePreset]
    const daysLeft = Math.max(1, daysBetween(today, active.end_date) + 1)
    return (
      <>
        <GlassCard className="border-bia/40 bg-bia/[0.07] p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-bia/15 text-bia ring-1 ring-inset ring-bia/30">
                <BatteryCharging className="size-5" />
              </span>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">Settimana di scarico attiva · {cfg.label}</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-gain/15 px-2 py-0.5 text-[11px] font-medium text-gain">
                    <ShieldCheck className="size-3" /> Progressi protetti
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatDate(active.start_date, "medium")} → {formatDate(active.end_date, "medium")} ({daysLeft} {daysLeft === 1 ? "giorno" : "giorni"} restanti) ·{" "}
                  <strong className="text-foreground">{cfg.description}</strong>
                </p>
                <p className="text-[11px] text-muted-foreground">
                  I pesi scalati non abbassano il trend 1RM, non falsano i record e mantengono intatta la tua streak.
                </p>
              </div>
            </div>
            <div className="w-full sm:w-auto">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 w-full rounded-xl text-xs sm:w-auto"
                disabled={busy}
                onClick={() => void endDeloadEarly(active)}
              >
                {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
                Termina scarico
              </Button>
            </div>
          </div>
        </GlassCard>
        <ManualDeloadDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          today={today}
          thisMonday={thisMonday}
          nextMonday={nextMonday}
          preset={preset}
          setPreset={setPreset}
          startDate={startDate}
          setStartDate={setStartDate}
          endDate={endDate}
          setEndDate={setEndDate}
          busy={busy}
          onConfirm={() => void activateRange(startDate, endDate, preset)}
        />
      </>
    )
  }

  // Modalità raccomandata / urgente automatica
  if (isRecommended) {
    const urgent = assessment.level === "urgent"
    return (
      <>
        <GlassCard className={cn("p-4 sm:p-5", urgent ? "border-warn/45 bg-warn/[0.08]" : "border-neon/35 bg-neon/[0.05]")}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-xl ring-1 ring-inset",
                  urgent ? "bg-warn/15 text-warn ring-warn/30" : "bg-neon/15 text-neon ring-neon/30",
                )}
              >
                <Sparkles className="size-5" />
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className={cn("text-sm font-semibold", urgent ? "text-warn" : "text-foreground")}>{assessment.headline}</p>
                  <span className="rounded-full bg-background/70 px-2 py-0.5 text-[11px] font-semibold tabular ring-1 ring-inset ring-border">
                    Fatica {assessment.score}/100
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{assessment.summary}</p>
                {assessment.factors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {assessment.factors.map((f) => (
                      <span
                        key={f.id}
                        title={f.detail}
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                          f.tone === "alert"
                            ? "bg-danger/10 text-danger ring-danger/25"
                            : f.tone === "warn"
                              ? "bg-warn/10 text-warn ring-warn/25"
                              : "bg-accent/70 text-foreground/85 ring-border",
                        )}
                      >
                        {f.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/60 pt-3 sm:flex sm:flex-wrap sm:items-center">
            <Button
              type="button"
              size="sm"
              className="col-span-2 h-10 rounded-xl text-xs sm:col-span-1 sm:h-9"
              disabled={busy}
              onClick={() => void activateRange(today, shiftISO(today, 6), assessment.recommendedPreset)}
            >
              {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <BatteryCharging className="size-3.5" />}
              Attiva scarico 7g ({DELOAD_PRESETS[assessment.recommendedPreset].label})
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 rounded-xl text-xs"
              disabled={busy}
              onClick={() => void activateRange(nextMonday, shiftISO(nextMonday, 6), assessment.recommendedPreset)}
            >
              <Calendar className="size-3.5" /> Da lunedì prossimo
            </Button>
            <Button type="button" size="sm" variant="outline" className="h-9 rounded-xl text-xs" onClick={() => openManualDialog()}>
              <SlidersHorizontal className="size-3.5" /> Personalizza
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="col-span-2 h-9 rounded-xl text-xs text-muted-foreground sm:col-span-1 sm:ml-auto"
              onClick={() => {
                const until = shiftISO(today, 7)
                writeSnooze(until)
                setSnoozedUntil(until)
                toast.info("Promemoria scarico posticipato di 7 giorni")
              }}
            >
              Posticipa 7g
            </Button>
          </div>
        </GlassCard>
        <ManualDeloadDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          today={today}
          thisMonday={thisMonday}
          nextMonday={nextMonday}
          preset={preset}
          setPreset={setPreset}
          startDate={startDate}
          setStartDate={setStartDate}
          endDate={endDate}
          setEndDate={setEndDate}
          busy={busy}
          onConfirm={() => void activateRange(startDate, endDate, preset)}
        />
      </>
    )
  }

  // Modalità normale (fresco / accumulo / posticipato): compatta e sempre disponibile manualmente
  const barCls =
    assessment.score >= 60 ? "bg-warn" : assessment.score >= 35 ? "bg-neon" : "bg-gain"

  return (
    <>
      <GlassCard className={cn("p-3.5 sm:p-4", compact && "bg-card/50")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/60 text-neon">
              <BatteryCharging className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-bia/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-bia">
                  Settimana di scarico
                </span>
                <p className="text-xs font-semibold sm:text-sm">{assessment.headline}</p>
                <span className="rounded-full bg-accent/70 px-2 py-0.5 text-[10px] font-semibold tabular text-muted-foreground">
                  Fatica {assessment.score}/100
                </span>
                {assessment.weeksSinceDeload > 0 && (
                  <span className="text-[11px] text-muted-foreground">
                    · {assessment.weeksSinceDeload} {assessment.weeksSinceDeload === 1 ? "sett." : "sett."} di accumulo
                  </span>
                )}
              </div>
              <div className="mt-2 space-y-1.5 sm:flex sm:items-center sm:gap-2.5 sm:space-y-0">
                <div className="relative h-1.5 w-full rounded-full bg-muted sm:w-40 sm:shrink-0" title="Soglia scarico consigliato (60/100)">
                  <div className={cn("h-full rounded-full transition-all", barCls)} style={{ width: `${Math.max(4, assessment.score)}%` }} />
                  <span
                    aria-hidden
                    className="absolute -top-0.5 left-[60%] h-2.5 w-0.5 -translate-x-1/2 rounded-full bg-warn/85"
                    title="Soglia scarico consigliato: 60/100"
                  />
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground sm:truncate">{assessment.summary}</p>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Scarico consigliato da ≥ 60/100 fatica (ora {assessment.score}/100) o dopo 5–6 sett. intense.
              </p>
            </div>
          </div>

          <div className="flex w-full items-center justify-end gap-1.5 sm:w-auto">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-9 rounded-lg px-2.5 text-xs text-muted-foreground"
              onClick={() => setShowFactors((v) => !v)}
            >
              {assessment.factors.length > 0 ? "Dettagli" : "Come funziona"} <ChevronDown className={cn("size-3.5 transition-transform", showFactors && "rotate-180")} />
            </Button>
            <Button type="button" size="sm" variant="outline" className="h-9 rounded-xl text-xs" onClick={() => openManualDialog()}>
              <SlidersHorizontal className="size-3.5" /> Attiva / Programma scarico
            </Button>
          </div>
        </div>

        {upcoming && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-bia/10 px-3 py-1.5 text-xs text-bia">
            <span>
              Scarico programmato: <strong>{formatDate(upcoming.start_date, "medium")}</strong> → {formatDate(upcoming.end_date, "medium")} (
              {DELOAD_PRESETS[extractDeloadPreset(upcoming)].label})
            </span>
            <button
              type="button"
              aria-label="Annulla scarico programmato"
              onClick={() => void deletePeriod.mutateAsync(upcoming.id)}
              className="rounded p-1 hover:bg-bia/15"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        )}

        {showFactors && (
          <div className="mt-2.5 space-y-2 border-t border-border/60 pt-2.5 text-xs">
            {assessment.factors.length > 0 && (
              <ul className="space-y-1">
                {assessment.factors.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2 text-muted-foreground">
                    <span>
                      <strong className="text-foreground">{f.label}:</strong> {f.detail}
                    </span>
                    <span className="shrink-0 tabular text-[11px]">+{f.points} pt</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="rounded-xl surface-inset p-2.5 text-[11px] leading-relaxed text-muted-foreground">
              <p>
                <strong className="text-foreground">Come viene consigliato:</strong> l&apos;indice (0–100) somma 5 segnali: settimane consecutive di accumulo, stalli o cali di 1RM, RPE medio, picchi di volume e recupero (sonno, HRV e check-in). Da <strong className="text-foreground">60/100</strong> lo scarico diventa consigliato.
              </p>
              <p className="mt-1">
                <strong className="text-foreground">Suggerimento:</strong> puoi anche attivare lo scarico su una singola seduta dal tasto <strong className="text-foreground">Scarico</strong> in alto nel registro allenamento.
              </p>
            </div>
          </div>
        )}
      </GlassCard>

      <ManualDeloadDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        today={today}
        thisMonday={thisMonday}
        nextMonday={nextMonday}
        preset={preset}
        setPreset={setPreset}
        startDate={startDate}
        setStartDate={setStartDate}
        endDate={endDate}
        setEndDate={setEndDate}
        busy={busy}
        onConfirm={() => void activateRange(startDate, endDate, preset)}
      />
    </>
  )
}

function ManualDeloadDialog({
  open,
  onOpenChange,
  today,
  thisMonday,
  nextMonday,
  preset,
  setPreset,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  busy,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  today: string
  thisMonday: string
  nextMonday: string
  preset: DeloadPreset
  setPreset: (p: DeloadPreset) => void
  startDate: string
  setStartDate: (d: string) => void
  endDate: string
  setEndDate: (d: string) => void
  busy: boolean
  onConfirm: () => void
}) {
  const invalidRange = endDate < startDate
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BatteryCharging className="size-4 text-bia" />
            Programma settimana di scarico
          </DialogTitle>
          <DialogDescription>
            Scegli le date e l&apos;intensità dello scarico: carichi scalati e zero impatto su massimali, trend o streak.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Periodo rapido</p>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: "Da oggi (7g)", from: today, to: shiftISO(today, 6) },
                { label: "Questa sett.", from: thisMonday, to: shiftISO(thisMonday, 6) },
                { label: "Prossima sett.", from: nextMonday, to: shiftISO(nextMonday, 6) },
              ].map((opt) => {
                const selected = startDate === opt.from && endDate === opt.to
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setStartDate(opt.from)
                      setEndDate(opt.to)
                    }}
                    className={cn(
                      "rounded-xl border px-2 py-2 text-xs font-medium transition-colors",
                      selected ? "border-neon/50 bg-neon/10 text-neon" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1 text-xs text-muted-foreground">
              Dal
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-10 rounded-xl" />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              Al
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-10 rounded-xl" />
            </label>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Protocollo</p>
            <div className="space-y-1.5">
              {(Object.keys(DELOAD_PRESETS) as DeloadPreset[]).map((key) => {
                const cfg = DELOAD_PRESETS[key]
                const active = preset === key
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreset(key)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors",
                      active ? "border-bia/50 bg-bia/10 text-foreground" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>
                      <strong className="block text-foreground">{cfg.label}</strong>
                      <span className="text-[11px] text-muted-foreground">{cfg.description}</span>
                    </span>
                    {active && <Check className="size-4 shrink-0 text-bia" />}
                  </button>
                )
              })}
            </div>
          </div>

          <p className="flex items-start gap-2 rounded-xl bg-gain/10 px-3 py-2 text-[11px] leading-relaxed text-gain">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" />
            <span>
              In questo periodo le sessioni con pesi ridotti non abbassano il tuo 1RM stimato, i trend o i record personali, e la streak settimanale resta protetta.
            </span>
          </p>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="button" disabled={busy || invalidRange} onClick={onConfirm}>
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
              Attiva scarico
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
