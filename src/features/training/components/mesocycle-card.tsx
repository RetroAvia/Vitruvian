"use client"

import { CalendarRange, CheckCircle2, Flag, Layers, Plus, Trash2, TrendingUp } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { formatDate, formatNumber, formatSigned, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"

import { useCreateMesocycle, useDeleteMesocycle, useMesocycles, useUpdateMesocycle } from "../api/mesocycles"
import {
  computeMesocycleProgress,
  computeMesocycleReport,
  MESOCYCLE_GOAL_LABELS,
  type MesocycleGoal,
  type MesocycleReport,
  type TrainingMesocycle,
} from "../engine/mesocycle"
import type { TrainingPlan, WorkoutSummary } from "../types"

const PHASE_CLS = {
  accumulation: "bg-neon/15 text-neon border-neon/35",
  intensification: "bg-warn/15 text-warn border-warn/35",
  peak: "bg-danger/15 text-danger border-danger/35",
  deload: "bg-bia/15 text-bia border-bia/35",
} as const

export function MesocycleCard({
  workouts,
  plans = [],
  plannedSessionsPerWeek = 4,
  compact = false,
}: {
  workouts: WorkoutSummary[]
  plans?: TrainingPlan[]
  plannedSessionsPerWeek?: number
  compact?: boolean
}) {
  const today = todayISO()
  const mesocyclesQ = useMesocycles()
  const createMeso = useCreateMesocycle()
  const updateMeso = useUpdateMesocycle()
  const deleteMeso = useDeleteMesocycle()

  const [createOpen, setCreateOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState<MesocycleReport | null>(null)
  const [name, setName] = useState("")
  const [goal, setGoal] = useState<MesocycleGoal>("hypertrophy")
  const [weeksTotal, setWeeksTotal] = useState(6)
  const [deloadWeek, setDeloadWeek] = useState<number>(6)
  const [startDate, setStartDate] = useState(today)
  const [planId, setPlanId] = useState<string>("")

  const list = mesocyclesQ.data ?? []
  const active = list.find((m) => m.status === "active") ?? null
  const completed = list.filter((m) => m.status === "completed")
  const progress = useMemo(
    () => (active ? computeMesocycleProgress(active, workouts, today, plannedSessionsPerWeek) : null),
    [active, workouts, today, plannedSessionsPerWeek],
  )

  if (compact) {
    if (!active || !progress) return null
    return (
      <GlassCard className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground">
                <Layers className="size-3.5 text-neon" /> {active.name}
              </span>
              <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold", PHASE_CLS[progress.currentPhase.phase])}>
                {progress.currentPhase.phaseLabel} · {progress.currentPhase.targetRir}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground tabular">
              Settimana {progress.currentWeek}/{progress.weeksTotal} · {progress.currentPhase.volumeCue} · {progress.sessionsDone}/{progress.sessionsTarget} sessioni
            </p>
          </div>
          <div className="text-right tabular">
            <p className="text-xs font-semibold text-foreground">{progress.adherencePct}% aderenza</p>
            <p className="text-[10px] text-muted-foreground">{formatNumber(progress.totalTonnageKg / 1000, 1)} t totali</p>
          </div>
        </div>
        <div className="mt-3 flex gap-1">
          {progress.weeks.map((wk) => (
            <div
              key={wk.week}
              title={`Sett. ${wk.week}: ${wk.phaseLabel} (${wk.targetRir})`}
              className={cn(
                "h-2 flex-1 rounded-full transition-colors",
                wk.week < progress.currentWeek
                  ? wk.isDeload
                    ? "bg-bia/60"
                    : "bg-gain/75"
                  : wk.week === progress.currentWeek
                    ? wk.isDeload
                      ? "bg-bia"
                      : "bg-neon"
                    : "bg-muted",
              )}
            />
          ))}
        </div>
      </GlassCard>
    )
  }

  async function handleCreate() {
    if (!name.trim()) return toast.error("Inserisci un nome per il mesociclo")
    try {
      await createMeso.mutateAsync({
        name,
        goal,
        weeks_total: weeksTotal,
        deload_week: deloadWeek > 0 && deloadWeek <= weeksTotal ? deloadWeek : null,
        start_date: startDate,
        plan_id: planId || null,
      })
      toast.success("Mesociclo avviato")
      setCreateOpen(false)
      setName("")
    } catch (err) {
      toast.error("Errore creazione mesociclo", { description: err instanceof Error ? err.message : undefined })
    }
  }

  async function handleComplete(meso: TrainingMesocycle) {
    try {
      const prev = completed.find((m) => m.id !== meso.id) ?? null
      const rep = computeMesocycleReport({ ...meso, status: "completed", end_date: today }, workouts, plannedSessionsPerWeek, prev)
      await updateMeso.mutateAsync({ id: meso.id, status: "completed", end_date: today })
      setReportOpen(rep)
      toast.success("Mesociclo concluso: ecco il report del blocco")
    } catch (err) {
      toast.error("Errore aggiornamento mesociclo", { description: err instanceof Error ? err.message : undefined })
    }
  }

  function openReport(meso: TrainingMesocycle) {
    const idx = completed.findIndex((m) => m.id === meso.id)
    const prev = idx >= 0 ? (completed[idx + 1] ?? null) : (completed[0] ?? null)
    setReportOpen(computeMesocycleReport(meso, workouts, plannedSessionsPerWeek, prev))
  }

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <CalendarRange className="size-4 text-neon" /> Mesocicli & Periodizzazione
          </h3>
          <p className="text-xs text-muted-foreground">Blocchi da 3–12 settimane con fasi Accumulo → Intensificazione → Picco → Scarico.</p>
        </div>
        <Button size="sm" className="rounded-xl" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" /> Nuovo blocco
        </Button>
      </div>

      {active && progress ? (
        <div className="surface-inset mt-4 rounded-2xl p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-base font-semibold">{active.name}</p>
                <span className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                  {MESOCYCLE_GOAL_LABELS[active.goal]}
                </span>
                <span className={cn("rounded-full border px-2 py-0.5 text-[10.5px] font-semibold", PHASE_CLS[progress.currentPhase.phase])}>
                  Sett. {progress.currentWeek}/{progress.weeksTotal} · {progress.currentPhase.phaseLabel}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Dal {formatDate(active.start_date, "medium")} al {formatDate(progress.plannedEndDate, "medium")} · Obiettivo: {progress.currentPhase.targetRir} · {progress.currentPhase.volumeCue}
              </p>
            </div>
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" className="h-8 rounded-lg text-xs" onClick={() => openReport(active)}>
                <TrendingUp className="size-3.5" /> Report
              </Button>
              <Button variant="outline" size="sm" className="h-8 rounded-lg text-xs" onClick={() => void handleComplete(active)}>
                <Flag className="size-3.5" /> Concludi
              </Button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {progress.weeks.map((wk) => {
              const isCur = wk.week === progress.currentWeek
              const isPast = wk.week < progress.currentWeek
              return (
                <div
                  key={wk.week}
                  className={cn(
                    "rounded-xl border p-2 text-center transition-colors",
                    isCur ? PHASE_CLS[wk.phase] : isPast ? "border-gain/30 bg-gain/[0.06] text-foreground" : "border-border/60 bg-background/40 text-muted-foreground",
                  )}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider tabular">S{wk.week}</p>
                  <p className="mt-0.5 truncate text-[11px] font-medium">{wk.phaseLabel}</p>
                  <p className="text-[10px] opacity-80">{wk.targetRir}</p>
                </div>
              )
            })}
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Metric label="Sessioni" value={`${progress.sessionsDone}/${progress.sessionsTarget}`} />
            <Metric label="Aderenza" value={`${progress.adherencePct}%`} />
            <Metric label="Volume blocco" value={`${formatNumber(progress.totalTonnageKg / 1000, 1)} t`} />
            <Metric label="RPE medio" value={progress.avgRpe ? formatNumber(progress.avgRpe, 1) : "—"} />
          </dl>
        </div>
      ) : (
        <div className="surface-inset mt-4 rounded-2xl p-5 text-center">
          <p className="text-sm font-medium">Nessun mesociclo attivo</p>
          <p className="mt-1 text-xs text-muted-foreground">Avvia un blocco da 4–8 settimane per tracciare progressione, RIR target e confrontare i blocchi.</p>
        </div>
      )}

      {completed.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Blocchi conclusi</p>
          <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border bg-background/30">
            {completed.slice(0, 5).map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">{m.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {MESOCYCLE_GOAL_LABELS[m.goal]} · {m.weeks_total} sett. · {formatDate(m.start_date, "short")}
                    {m.end_date ? ` → ${formatDate(m.end_date, "short")}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="ghost" size="sm" className="h-7 rounded-lg text-xs" onClick={() => openReport(m)}>
                    Report
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 rounded-lg text-muted-foreground hover:text-danger"
                    aria-label={`Elimina ${m.name}`}
                    onClick={() => void deleteMeso.mutateAsync(m.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Dialog Nuovo Mesociclo */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nuovo mesociclo</DialogTitle>
            <DialogDescription>Definisci durata, obiettivo e settimana di scarico programmata.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-muted-foreground">Nome blocco</span>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Ipertrofia Inverno" className="h-10 rounded-xl" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">Obiettivo</span>
                <NativeSelect value={goal} onChange={(e) => setGoal(e.target.value as MesocycleGoal)}>
                  {(Object.keys(MESOCYCLE_GOAL_LABELS) as MesocycleGoal[]).map((k) => (
                    <option key={k} value={k}>
                      {MESOCYCLE_GOAL_LABELS[k]}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">Data inizio</span>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-10 rounded-xl" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">Durata (settimane)</span>
                <NativeSelect
                  value={String(weeksTotal)}
                  onChange={(e) => {
                    const n = Number(e.target.value)
                    setWeeksTotal(n)
                    setDeloadWeek(n)
                  }}
                >
                  {[4, 5, 6, 7, 8, 10, 12].map((n) => (
                    <option key={n} value={n}>
                      {n} settimane
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">Settimana scarico</span>
                <NativeSelect value={String(deloadWeek)} onChange={(e) => setDeloadWeek(Number(e.target.value))}>
                  <option value="0">Nessuno</option>
                  {Array.from({ length: weeksTotal - 1 }, (_, i) => i + 2).map((n) => (
                    <option key={n} value={n}>
                      Settimana {n}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
            {plans.length > 0 && (
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">Scheda collegata (opzionale)</span>
                <NativeSelect value={planId} onChange={(e) => setPlanId(e.target.value)}>
                  <option value="">Nessuna scheda specifica</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" className="rounded-xl" onClick={() => setCreateOpen(false)}>
                Annulla
              </Button>
              <Button className="rounded-xl" disabled={createMeso.isPending} onClick={() => void handleCreate()}>
                Avvia blocco
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog Report Mesociclo */}
      <Dialog open={reportOpen !== null} onOpenChange={(o) => !o && setReportOpen(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          {reportOpen && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <CheckCircle2 className="size-5 text-gain" /> Report: {reportOpen.mesocycle.name}
                </DialogTitle>
                <DialogDescription>
                  {MESOCYCLE_GOAL_LABELS[reportOpen.mesocycle.goal]} · {reportOpen.mesocycle.weeks_total} settimane · dal {formatDate(reportOpen.mesocycle.start_date, "medium")}
                </DialogDescription>
              </DialogHeader>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Metric label="Sessioni" value={`${reportOpen.sessionsCount}/${reportOpen.targetSessions}`} />
                <Metric label="Aderenza" value={`${reportOpen.adherencePct}%`} />
                <Metric label="Tonnellaggio" value={`${formatNumber(reportOpen.totalTonnageKg / 1000, 1)} t`} />
                <Metric label="RPE medio" value={reportOpen.avgRpe ? formatNumber(reportOpen.avgRpe, 1) : "—"} />
              </dl>

              {reportOpen.vsPrevious && (
                <div className="surface-inset rounded-xl p-3 text-xs">
                  <p className="font-semibold text-foreground">Confronto con “{reportOpen.vsPrevious.prevName}”</p>
                  <p className="mt-1 text-muted-foreground tabular">
                    Sessioni: {formatSigned(reportOpen.vsPrevious.sessionsDelta, 0)} · Aderenza: {formatSigned(reportOpen.vsPrevious.adherenceDeltaPct, 0)}%
                    {reportOpen.vsPrevious.tonnageDeltaPct !== null ? ` · Volume: ${formatSigned(reportOpen.vsPrevious.tonnageDeltaPct, 1)}%` : ""}
                  </p>
                </div>
              )}

              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Progressioni e1RM nel blocco</p>
                {reportOpen.topProgressions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Servono almeno 2 sessioni dello stesso esercizio nel blocco per calcolare le progressioni.</p>
                ) : (
                  <ul className="divide-y divide-border/60 rounded-xl border bg-background/30 text-xs">
                    {reportOpen.topProgressions.map((p) => (
                      <li key={p.code} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span className="truncate font-medium">{p.name}</span>
                        <span className="shrink-0 tabular">
                          {formatNumber(p.startE1rm, 1)} → {formatNumber(p.endE1rm, 1)} kg{" "}
                          <span className={cn("font-semibold", p.deltaKg > 0 ? "text-gain" : p.deltaKg < 0 ? "text-warn" : "text-muted-foreground")}>
                            ({formatSigned(p.deltaPct, 1)}%)
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </GlassCard>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-background/50 px-3 py-2 ring-1 ring-inset ring-border/60">
      <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold tabular text-foreground">{value}</dd>
    </div>
  )
}
