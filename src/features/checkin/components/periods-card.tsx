"use client"

import { CalendarDays, LoaderCircle, Plus, ShieldCheck, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { italianHolidays } from "@/features/calendar/engine/holidays"
import { formatDate, shiftISO, todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import type { CalendarPeriod } from "@/types/domain"

import { useAddCalendarPeriod, useDeleteCalendarPeriod, useUpdateCalendarPeriod } from "../api/checkin"

const KIND_LABELS: Record<CalendarPeriod["kind"], string> = {
  exams: "Esami",
  vacation: "Vacanza",
  high_stress: "Settimana intensa",
  deload: "Scarico",
  holiday: "Festività",
  illness: "Influenza / stop",
  peak: "Periodo d'oro",
  custom: "Personalizzato",
}

export function PeriodsCard({ periods }: { periods: CalendarPeriod[] }) {
  const add = useAddCalendarPeriod()
  const update = useUpdateCalendarPeriod()
  const del = useDeleteCalendarPeriod()
  const today = todayISO()
  const [label, setLabel] = useState("")
  const [kind, setKind] = useState<CalendarPeriod["kind"]>("exams")
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(shiftISO(today, 6))
  const [pauseStreaks, setPauseStreaks] = useState(true)

  const upcomingHolidays = useMemo(() => {
    const y = Number(today.slice(0, 4)) || 2026
    return [...italianHolidays(y), ...italianHolidays(y + 1)]
      .filter((h) => h.start_date >= today)
      .slice(0, 5)
  }, [today])

  async function quickAdd(preset: { label: string; kind: CalendarPeriod["kind"]; days: number; cal: CalendarPeriod["calorie_mode"]; tr: CalendarPeriod["training_mode"] }) {
    try {
      await add.mutateAsync({
        label: preset.label,
        kind: preset.kind,
        start_date: today,
        end_date: shiftISO(today, preset.days),
        pause_streaks: true,
        calorie_mode: preset.cal,
        training_mode: preset.tr,
      })
      playSound("success")
      toast.success(`Periodo "${preset.label}" attivato`, { description: "Streak e obiettivi adattati automaticamente." })
    } catch (e) {
      toast.error("Errore", { description: e instanceof Error ? e.message : undefined })
    }
  }

  async function endToday(p: CalendarPeriod) {
    try {
      if (p.start_date < today) {
        await update.mutateAsync({
          id: p.id,
          patch: { end_date: shiftISO(today, -1) },
        })
      } else {
        await del.mutateAsync(p.id)
      }
      playSound("tap")
      toast.success("Periodo terminato")
    } catch (e) {
      toast.error("Errore", { description: e instanceof Error ? e.message : undefined })
    }
  }

  async function submitCustom(e: React.FormEvent) {
    e.preventDefault()
    if (!label.trim()) {
      toast.error("Inserisci un nome per il periodo")
      return
    }
    if (endDate < startDate) {
      toast.error("La data finale non può precedere quella iniziale")
      return
    }
    try {
      await add.mutateAsync({
        label: label.trim(),
        kind,
        start_date: startDate,
        end_date: endDate,
        pause_streaks: pauseStreaks,
        calorie_mode: kind === "peak" ? "normal" : "flexible",
        training_mode: kind === "deload" ? "deload" : kind === "peak" ? "normal" : "reduced",
      })
      setLabel("")
      playSound("success")
      toast.success("Periodo aggiunto")
    } catch (err) {
      toast.error("Salvataggio non riuscito", { description: err instanceof Error ? err.message : undefined })
    }
  }

  return (
    <GlassCard className="p-5 space-y-5">
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-xl bg-bia/10 text-bia ring-1 ring-inset ring-bia/25">
          <CalendarDays className="size-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold">Festività italiane e periodi personali</h2>
          <p className="text-xs text-muted-foreground">Le feste nazionali proteggono in automatico le streak; qui puoi aggiungere esami, vacanze o scarichi.</p>
        </div>
      </div>

      {/* Prossime festività italiane */}
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Prossime festività italiane (automatiche)</p>
        <div className="flex flex-wrap gap-1.5">
          {upcomingHolidays.map((h) => (
            <span key={h.id} className="inline-flex items-center gap-1.5 rounded-full bg-gain/10 px-2.5 py-1 text-xs text-gain ring-1 ring-inset ring-gain/25">
              <ShieldCheck className="size-3" /> {h.label} · {formatDate(h.start_date, "short")}
            </span>
          ))}
        </div>
      </div>

      {/* Scorciatoie 1-tap */}
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Attivazione rapida da oggi</p>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "Malato / stop (3g)", kind: "illness" as const, days: 2, cal: "maintenance" as const, tr: "pause" as const },
            { label: "Palestra chiusa (oggi)", kind: "holiday" as const, days: 0, cal: "normal" as const, tr: "pause" as const },
            { label: "Sessione esami (14g)", kind: "exams" as const, days: 13, cal: "flexible" as const, tr: "reduced" as const },
            { label: "Settimana intensa (7g)", kind: "high_stress" as const, days: 6, cal: "flexible" as const, tr: "reduced" as const },
            { label: "Vacanza (7g)", kind: "vacation" as const, days: 6, cal: "pause" as const, tr: "pause" as const },
            { label: "Scarico programmato (7g)", kind: "deload" as const, days: 6, cal: "maintenance" as const, tr: "deload" as const },
          ].map((p) => (
            <Button key={p.label} type="button" size="sm" variant="outline" className="h-8 rounded-xl text-xs" disabled={add.isPending} onClick={() => void quickAdd(p)}>
              <Plus className="size-3.5" /> {p.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Form personalizzato */}
      <form onSubmit={submitCustom} className="grid gap-2.5 rounded-xl surface-inset p-3.5 sm:grid-cols-4">
        <Input
          placeholder="Es. Esame di Diritto / Mare"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="h-9 rounded-lg sm:col-span-2"
        />
        <NativeSelect value={kind} onChange={(e) => setKind(e.target.value as CalendarPeriod["kind"])} className="h-9 rounded-lg">
          {Object.entries(KIND_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" size="sm" className="h-9 rounded-lg" disabled={add.isPending}>
          {add.isPending ? <LoaderCircle className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />} Aggiungi
        </Button>
        <Input type="date" aria-label="Dal" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-9 rounded-lg" />
        <Input type="date" aria-label="Al" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-9 rounded-lg" />
        <label className="flex items-center gap-2 text-xs text-muted-foreground sm:col-span-2">
          <input type="checkbox" checked={pauseStreaks} onChange={(e) => setPauseStreaks(e.target.checked)} className="size-4 accent-[var(--neon)]" />
          Proteggi streak e aderenza in queste date
        </label>
      </form>

      {/* Lista periodi dell'utente */}
      {periods.length > 0 && (
        <ul className="space-y-2">
          {periods.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-accent/30 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {p.label} <span className="font-normal text-muted-foreground">· {KIND_LABELS[p.kind]}</span>
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDate(p.start_date, "medium")} → {formatDate(p.end_date, "medium")}
                          {p.pause_streaks ? " · streak protetta" : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {p.start_date <= today && p.end_date >= today && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 rounded-lg px-2 text-[11px]"
                            disabled={add.isPending || del.isPending}
                            onClick={() => void endToday(p)}
                          >
                            Termina oggi
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-8 shrink-0 text-muted-foreground hover:text-danger"
                          aria-label={`Elimina ${p.label}`}
                          onClick={() => void del.mutateAsync(p.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </li>
          ))}
        </ul>
      )}
    </GlassCard>
  )
}
