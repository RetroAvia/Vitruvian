"use client"

import { Plus, Target, Trash2, TrendingUp, Trophy } from "lucide-react"
import { useMemo, useState } from "react"
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { toast } from "sonner"

import { Emoji } from "@/components/shared/emoji"
import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { RangeSparkline } from "@/features/labs/components/range-sparkline"
import { formatDate, formatNumber, formatSigned, isNum, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { CalendarPeriod } from "@/types/domain"

import { computeTargetE1rm, useDeleteExerciseGoal, useExerciseGoals, useUpsertExerciseGoal } from "../api/exercise-goals"
import { exerciseEmoji, exerciseProgress, recentPrs, workoutBelongsToPlan, type ExerciseProgress } from "../engine/analysis"
import { EXERCISES } from "../engine/catalog"
import type { WorkoutSummary } from "../types"

const STATUS = {
  progress: { label: "In crescita", cls: "bg-gain/10 text-gain ring-gain/25" },
  stall: { label: "Fermo", cls: "bg-warn/10 text-warn ring-warn/25" },
  regress: { label: "In calo", cls: "bg-danger/10 text-danger ring-danger/25" },
  new: { label: "Pochi dati", cls: "bg-muted text-muted-foreground ring-border" },
} as const

/** Progressione per esercizio: massimale stimato (Epley) con scope scheda attiva, obiettivi forza e grafico 1RM. */
export function ProgressCard({
  progress: allHistoryProgress,
  prCodes: allPrCodes,
  workouts,
  planId = null,
  planDayIds,
  deloadPeriods,
}: {
  progress: ExerciseProgress[]
  prCodes: Set<string>
  workouts?: WorkoutSummary[]
  planId?: string | null
  planDayIds?: Set<string>
  deloadPeriods?: CalendarPeriod[]
}) {
  const [all, setAll] = useState(false)
  const [scope, setScope] = useState<"plan" | "all">(planId ? "plan" : "all")
  const [chartItem, setChartItem] = useState<ExerciseProgress | null>(null)
  const [goalModalOpen, setGoalModalOpen] = useState(false)

  const goalsQ = useExerciseGoals()
  const upsertGoal = useUpsertExerciseGoal()
  const deleteGoal = useDeleteExerciseGoal()
  const goals = goalsQ.data ?? []

  // Scope per scheda attiva vs tutto lo storico
  const { progress, prCodes } = useMemo(() => {
    if (scope === "plan" && planId && workouts) {
      const scopedWorkouts = workouts.filter((w) => workoutBelongsToPlan(w, planId, planDayIds))
      const today = todayISO()
      const scopedProg = exerciseProgress(scopedWorkouts, today, { deloadPeriods })
      const scopedPrs = new Set(recentPrs(scopedProg, today, 30).map((p) => p.code))
      return { progress: scopedProg, prCodes: scopedPrs }
    }
    return { progress: allHistoryProgress, prCodes: allPrCodes }
  }, [scope, planId, workouts, planDayIds, deloadPeriods, allHistoryProgress, allPrCodes])

  const goalByCode = useMemo(() => new Map(goals.map((g) => [g.exercise_code, g])), [goals])
  const progByCode = useMemo(() => new Map(progress.map((p) => [p.code, p])), [progress])

  // Form nuovo obiettivo
  const exerciseChoices = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of allHistoryProgress) map.set(p.code, p.name)
    for (const e of EXERCISES) if (!map.has(e.code)) map.set(e.code, e.name)
    return [...map.entries()].map(([code, name]) => ({ code, name }))
  }, [allHistoryProgress])

  const [goalCode, setGoalCode] = useState<string>(exerciseChoices[0]?.code ?? "barbell_bench_press")
  const [goalWeight, setGoalWeight] = useState("")
  const [goalReps, setGoalReps] = useState("5")

  const previewE1rm = computeTargetE1rm(Number(goalWeight.replace(",", ".")) || null, Number(goalReps) || 1)

  const list = all ? progress : progress.slice(0, 8)

  async function handleSaveGoal(e: React.FormEvent) {
    e.preventDefault()
    const w = Number(goalWeight.replace(",", "."))
    const r = Number(goalReps) || 1
    if (!Number.isFinite(w) || w <= 0) {
      toast.error("Inserisci un carico obiettivo valido in kg")
      return
    }
    const exName = exerciseChoices.find((x) => x.code === goalCode)?.name ?? goalCode
    try {
      await upsertGoal.mutateAsync({
        exercise_code: goalCode,
        exercise_name: exName,
        target_weight_kg: w,
        target_reps: r,
      })
      setGoalModalOpen(false)
      setGoalWeight("")
      toast.success(`Obiettivo salvato per ${exName}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossibile salvare l'obiettivo")
    }
  }

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Progressione & Obiettivi 1RM</h3>
          <p className="text-xs text-muted-foreground">
            Massimale stimato (Epley) · tocca un esercizio per aprire il grafico storico
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
          {planId && workouts && (
            <div className="flex rounded-xl border p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setScope("plan")}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-medium transition-colors",
                  scope === "plan" ? "bg-neon/15 text-neon" : "text-muted-foreground hover:text-foreground",
                )}
              >
                Scheda attiva
              </button>
              <button
                type="button"
                onClick={() => setScope("all")}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-medium transition-colors",
                  scope === "all" ? "bg-neon/15 text-neon" : "text-muted-foreground hover:text-foreground",
                )}
              >
                Tutto lo storico
              </button>
            </div>
          )}
          <Button type="button" size="sm" variant="outline" className="rounded-xl" onClick={() => setGoalModalOpen(true)}>
            <Target className="size-3.5 text-neon" />
            Nuovo obiettivo
          </Button>
        </div>
      </div>

      {goals.length > 0 && (
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {goals.map((g) => {
            const p = progByCode.get(g.exercise_code) ?? allHistoryProgress.find((x) => x.code === g.exercise_code)
            const curE1rm = p?.kind === "load" ? p.best.value : null
            const target = g.target_e1rm ?? g.target_weight_kg
            const pct = curE1rm && target ? Math.min(100, Math.round((curE1rm / target) * 100)) : 0
            return (
              <div key={g.id} className="surface-inset rounded-xl p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{g.exercise_name}</p>
                    <p className="text-[11px] text-muted-foreground tabular">
                      Target: {formatNumber(g.target_weight_kg, 1)} kg × {g.target_reps ?? 1}
                      {target ? ` (e1RM ${formatNumber(target, 1)} kg)` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Elimina obiettivo ${g.exercise_name}`}
                    onClick={() => deleteGoal.mutate(g.id)}
                    className="rounded p-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className={cn("h-full rounded-full", pct >= 100 ? "bg-gain" : "bg-neon")} style={{ width: `${pct}%` }} />
                  </div>
                  <span className="font-semibold tabular">{curE1rm ? `${pct}%` : "—"}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {list.length === 0 ? (
        <p className="surface-inset rounded-xl p-4 text-center text-sm text-muted-foreground">
          {scope === "plan"
            ? "Nessuna sessione registrata su questa scheda: passa a 'Tutto lo storico' o registra un allenamento."
            : "Registra o importa qualche sessione per vedere i progressi."}
        </p>
      ) : (
        <div className="stagger grid gap-2 sm:grid-cols-2">
          {list.map((p) => {
            const goal = goalByCode.get(p.code)
            const goalPct =
              p.kind === "load" && goal?.target_e1rm ? Math.min(100, Math.round((p.best.value / goal.target_e1rm) * 100)) : null
            return (
              <button
                key={p.code}
                type="button"
                onClick={() => setChartItem(p)}
                className="surface-inset hover-lift rounded-xl p-3 text-left transition-colors hover:border-neon/35"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                      <Emoji e={exerciseEmoji(p.code, p.name)} className="mr-0" />
                      {p.name}
                      {prCodes.has(p.code) && <Trophy className="size-3.5 shrink-0 text-warn" aria-label="Record recente" />}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {p.kind === "load"
                        ? `Record ${formatNumber(p.best.value, 1)} kg stimati (${formatNumber(p.best.best.weight, 1)} × ${p.best.best.reps}) · ${formatDate(p.best.date, "short")}`
                        : `Record ${formatNumber(p.best.value, 0)} ripetizioni · ${formatDate(p.best.date, "short")}`}
                    </p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset", STATUS[p.status].cls)}>{STATUS[p.status].label}</span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-3">
                  <RangeSparkline className="h-9 w-full max-w-[180px]" values={p.points.slice(-12).map((x) => x.value)} refLow={null} refHigh={null} />
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular">
                      {formatNumber(p.last.value, p.kind === "load" ? 1 : 0)}
                      <span className="ml-0.5 text-[11px] font-normal text-muted-foreground">{p.kind === "load" ? "kg" : "rip."}</span>
                    </p>
                    {isNum(p.pctPerMonth) && (
                      <p className={cn("text-[11px] tabular", p.pctPerMonth >= 1 ? "text-gain" : p.pctPerMonth <= -2.5 ? "text-danger" : "text-muted-foreground")}>
                        {formatSigned(p.pctPerMonth, 1)}%/mese
                      </p>
                    )}
                  </div>
                </div>
                {goalPct !== null && goal?.target_e1rm && (
                  <div className="mt-2 flex items-center gap-2 border-t border-border/60 pt-1.5 text-[10px] text-muted-foreground">
                    <span>Obiettivo {formatNumber(goal.target_e1rm, 1)} kg</span>
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className={cn("h-full rounded-full", goalPct >= 100 ? "bg-gain" : "bg-neon")} style={{ width: `${goalPct}%` }} />
                    </div>
                    <span className="font-semibold text-foreground tabular">{goalPct}%</span>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      )}
      {progress.length > 8 && (
        <Button variant="ghost" size="sm" className="mt-3 w-full rounded-lg text-muted-foreground" onClick={() => setAll((v) => !v)}>
          {all ? "Mostra meno" : `Mostra tutti (${progress.length})`}
        </Button>
      )}

      {/* Dialog grafico 1RM dettagliato */}
      <Dialog open={chartItem !== null} onOpenChange={(o) => !o && setChartItem(null)}>
        <DialogContent className="sm:max-w-xl">
          {chartItem && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <TrendingUp className="size-4 text-neon" />
                  {chartItem.name} · {scope === "plan" && planId ? "Scheda attiva" : "Storico completo"}
                </DialogTitle>
                <DialogDescription>
                  {chartItem.kind === "load"
                    ? `Andamento 1RM stimato su ${chartItem.points.length} sessioni · Record ${formatNumber(chartItem.best.value, 1)} kg`
                    : `Ripetizioni migliori su ${chartItem.points.length} sessioni`}
                </DialogDescription>
              </DialogHeader>
              <div className="h-64 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartItem.points.map((pt) => ({
                      date: formatDate(pt.date, "short"),
                      value: Math.round(pt.value * 10) / 10,
                    }))}
                  >
                    <defs>
                      <linearGradient id="e1rm-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--neon)" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="var(--neon)" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis dataKey="date" tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                    <YAxis domain={["auto", "auto"]} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} width={42} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--popover)",
                        borderColor: "var(--border)",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                      }}
                    />
                    {goalByCode.get(chartItem.code)?.target_e1rm && (
                      <ReferenceLine
                        y={goalByCode.get(chartItem.code)?.target_e1rm ?? undefined}
                        stroke="var(--gain)"
                        strokeDasharray="4 4"
                        label={{ value: "Target", fill: "var(--gain)", fontSize: 11, position: "insideTopRight" }}
                      />
                    )}
                    <Area type="monotone" dataKey="value" name={chartItem.kind === "load" ? "e1RM (kg)" : "Ripetizioni"} stroke="var(--neon)" strokeWidth={2} fill="url(#e1rm-fill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setGoalCode(chartItem.code)
                    setChartItem(null)
                    setGoalModalOpen(true)
                  }}
                >
                  <Target className="size-3.5 text-neon" />
                  Imposta obiettivo per {chartItem.name}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog nuovo obiettivo */}
      <Dialog open={goalModalOpen} onOpenChange={setGoalModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="size-4 text-neon" />
              Nuovo obiettivo di forza
            </DialogTitle>
            <DialogDescription>
              Scegli l&apos;esercizio e il target (es. 100 kg × 5): Vitruvian calcola il massimale equivalente (Epley) e traccia il progresso.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveGoal} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Esercizio</Label>
              <NativeSelect value={goalCode} onChange={(e) => setGoalCode(e.target.value)}>
                {exerciseChoices.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Carico target (kg)</Label>
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder="es. 100"
                  value={goalWeight}
                  onChange={(e) => setGoalWeight(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Ripetizioni target</Label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={goalReps}
                  onChange={(e) => setGoalReps(e.target.value)}
                />
              </div>
            </div>
            {previewE1rm && (
              <p className="rounded-lg bg-neon/10 px-3 py-2 text-xs text-neon">
                1RM stimato equivalente: <strong>{formatNumber(previewE1rm, 1)} kg</strong>
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setGoalModalOpen(false)}>
                Annulla
              </Button>
              <Button type="submit" disabled={upsertGoal.isPending}>
                {upsertGoal.isPending ? "Salvataggio..." : "Salva obiettivo"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </GlassCard>
  )
}
