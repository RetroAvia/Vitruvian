"use client"

import { CalendarOff, Check, LoaderCircle, Plane, ShieldCheck, Thermometer, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { useAddCalendarPeriod, useDeleteCalendarPeriod } from "@/features/checkin/api/checkin"
import { formatDate, shiftISO, todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import type { CalendarPeriod } from "@/types/domain"

type ProtectionKind = "illness" | "holiday" | "vacation" | "exams" | "custom"

const REASON_OPTIONS: Array<{ kind: ProtectionKind; label: string; defaultTitle: string }> = [
  { kind: "illness", label: "Malattia / influenza", defaultTitle: "Malattia / riposo forzato" },
  { kind: "holiday", label: "Palestra chiusa / festività", defaultTitle: "Palestra chiusa" },
  { kind: "vacation", label: "Vacanza / viaggio", defaultTitle: "Vacanza" },
  { kind: "exams", label: "Esami / periodo intenso", defaultTitle: "Esami / periodo intenso" },
  { kind: "custom", label: "Altro stop", defaultTitle: "Stop programmato" },
]

export function StreakProtectionDialog({
  open,
  onOpenChange,
  periods,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  periods: CalendarPeriod[]
}) {
  const today = todayISO()
  const addPeriod = useAddCalendarPeriod()
  const deletePeriod = useDeleteCalendarPeriod()

  const [kind, setKind] = useState<ProtectionKind>("illness")
  const [label, setLabel] = useState("")
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(shiftISO(today, 2))

  const recentCutoff = shiftISO(today, -14)
  const protectedPeriods = periods.filter((p) => p.kind !== "deload" && p.pause_streaks && p.end_date >= recentCutoff)
  const busy = addPeriod.isPending || deletePeriod.isPending

  async function saveProtection(params: {
    title: string
    reason: ProtectionKind
    from: string
    to: string
    calorieMode: CalendarPeriod["calorie_mode"]
    trainingMode: CalendarPeriod["training_mode"]
  }) {
    try {
      await addPeriod.mutateAsync({
        label: params.title,
        kind: params.reason,
        start_date: params.from,
        end_date: params.to,
        pause_streaks: true,
        calorie_mode: params.calorieMode,
        training_mode: params.trainingMode,
      })
      playSound("success")
      toast.success("Streak protetta", {
        description: `${params.title} (${formatDate(params.from, "short")} → ${formatDate(params.to, "short")})`,
      })
      setLabel("")
    } catch (err) {
      playSound("error")
      toast.error("Salvataggio non riuscito", { description: err instanceof Error ? err.message : undefined })
    }
  }

  async function endToday(p: CalendarPeriod) {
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
      toast.success("Protezione terminata", {
        description: p.start_date < today ? "I giorni fino a ieri restano protetti." : undefined,
      })
    } catch (err) {
      toast.error("Errore aggiornamento periodo", { description: err instanceof Error ? err.message : undefined })
    }
  }

  async function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (endDate < startDate) {
      toast.error("La data finale non può precedere quella iniziale")
      return
    }
    const fallback = REASON_OPTIONS.find((r) => r.kind === kind)?.defaultTitle ?? "Stop programmato"
    const calMode: CalendarPeriod["calorie_mode"] =
      kind === "illness" ? "maintenance" : kind === "vacation" ? "pause" : kind === "holiday" ? "normal" : "flexible"
    await saveProtection({
      title: label.trim() || fallback,
      reason: kind,
      from: startDate,
      to: endDate,
      calorieMode: calMode,
      trainingMode: "pause",
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-bia" />
            Proteggi la tua streak
          </DialogTitle>
          <DialogDescription>
            Malattia, palestra chiusa o vacanza non sono colpa tua: congela la streak ed evita penalità su aderenza, integratori ed Execution Score.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Attivazione rapida</p>
            <div className="grid gap-1.5 sm:grid-cols-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void saveProtection({
                    title: "Palestra chiusa",
                    reason: "holiday",
                    from: today,
                    to: today,
                    calorieMode: "normal",
                    trainingMode: "pause",
                  })
                }
                className="h-auto flex-col items-start gap-0.5 rounded-xl px-3 py-2 text-left text-xs"
              >
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  <CalendarOff className="size-3.5 text-bia" /> Palestra chiusa
                </span>
                <span className="text-[10px] text-muted-foreground">Solo oggi</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void saveProtection({
                    title: "Malattia / Influenza",
                    reason: "illness",
                    from: today,
                    to: shiftISO(today, 2),
                    calorieMode: "maintenance",
                    trainingMode: "pause",
                  })
                }
                className="h-auto flex-col items-start gap-0.5 rounded-xl px-3 py-2 text-left text-xs"
              >
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Thermometer className="size-3.5 text-warn" /> Malato / Influenza
                </span>
                <span className="text-[10px] text-muted-foreground">3 giorni da oggi</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void saveProtection({
                    title: "Vacanza",
                    reason: "vacation",
                    from: today,
                    to: shiftISO(today, 6),
                    calorieMode: "pause",
                    trainingMode: "pause",
                  })
                }
                className="h-auto flex-col items-start gap-0.5 rounded-xl px-3 py-2 text-left text-xs"
              >
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Plane className="size-3.5 text-neon" /> Vacanza
                </span>
                <span className="text-[10px] text-muted-foreground">7 giorni da oggi</span>
              </Button>
            </div>
          </div>

          <form onSubmit={(e) => void handleCustomSubmit(e)} className="space-y-2.5 rounded-xl surface-inset p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Date personalizzate (anche retroattive)</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="space-y-1 text-xs text-muted-foreground">
                Motivo
                <NativeSelect value={kind} onChange={(e) => setKind(e.target.value as ProtectionKind)} className="h-9 rounded-lg">
                  {REASON_OPTIONS.map((opt) => (
                    <option key={opt.kind} value={opt.kind}>
                      {opt.label}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Descrizione (opzionale)
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder={REASON_OPTIONS.find((r) => r.kind === kind)?.defaultTitle}
                  className="h-9 rounded-lg"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Dal
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-9 rounded-lg" />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Al
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-9 rounded-lg" />
              </label>
            </div>
            <Button type="submit" size="sm" className="h-9 w-full rounded-lg" disabled={busy || endDate < startDate}>
              {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
              Attiva protezione
            </Button>
          </form>

          {protectedPeriods.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Periodi protetti attivi / recenti</p>
              <ul className="max-h-40 space-y-1.5 overflow-y-auto">
                {protectedPeriods.map((p) => {
                  const isActiveNow = p.start_date <= today && p.end_date >= today
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl bg-accent/35 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{p.label}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDate(p.start_date, "short")} → {formatDate(p.end_date, "short")}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {isActiveNow && (
                          <Button type="button" size="sm" variant="outline" className="h-7 rounded-lg px-2 text-[11px]" disabled={busy} onClick={() => void endToday(p)}>
                            Termina oggi
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-7 text-muted-foreground hover:text-danger"
                          aria-label={`Elimina ${p.label}`}
                          disabled={busy}
                          onClick={() => void deletePeriod.mutateAsync(p.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
