"use client"

import { ArrowRight, Sparkles, Target } from "lucide-react"
import Link from "next/link"
import { useMemo } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { ScoreRing } from "@/components/shared/score-ring"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useCalendarPeriods, useCheckins } from "@/features/checkin/api/checkin"
import { getActivePeriodContext } from "@/features/calendar/engine/holidays"
import { useHealthDays } from "@/features/health/api/health"
import { useDietPlans, useMealLogs, usePlanTree } from "@/features/nutrition/api/nutrition"
import { adherenceScore, adherenceSeries } from "@/features/nutrition/engine/adherence"
import { useProfile } from "@/features/profile/api/profile"
import { useSkincareLogs, useSkincareProducts, useSkincareRoutines } from "@/features/skincare/api/skincare"
import { useSupplementLogs, useSupplements } from "@/features/supplements/api/supplements"
import { useTraining } from "@/features/training/hooks/use-training"
import { activeDeloadPeriod } from "@/features/training/engine/deload"
import { shiftISO, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"

import { computeExecutionScore } from "../engine/execution-score"

export function ExecutionScoreCard({ hasAnyCheckup }: { hasAnyCheckup: boolean }) {
  const today = todayISO()
  const from30 = useMemo(() => shiftISO(today, -30), [today])
  const from7 = useMemo(() => shiftISO(today, -6), [today])
  const from14 = useMemo(() => shiftISO(today, -13), [today])

  const training = useTraining()
  const plansQ = useDietPlans()
  const activeDiet = (plansQ.data ?? []).find((p) => p.is_active) ?? null
  const dietTreeQ = usePlanTree(activeDiet?.id ?? null)
  const mealLogsQ = useMealLogs(from30)
  const healthQ = useHealthDays(14)
  const skProdQ = useSkincareProducts()
  const skRoutQ = useSkincareRoutines()
  const skLogsQ = useSkincareLogs(14)
  const supQ = useSupplements()
  const supLogsQ = useSupplementLogs(from30)
  const checkinsQ = useCheckins()
  const periodsQ = useCalendarPeriods()
  const profileQ = useProfile()

  const result = useMemo(() => {
    const workouts = training.workouts
    const workouts7d = workouts.filter((w) => w.workout_date >= from7 && w.workout_date <= today).length
    const workouts14d = workouts.filter((w) => w.workout_date >= from14 && w.workout_date <= today).length
    const hasTrainingPlan = Boolean(training.planId)
    const plannedDaysPerWeek = training.report?.tree ? Math.max(1, training.report.tree.days.length) : 3

    let nutritionAdherence7dPct: number | null = null
    const periodCtx = getActivePeriodContext(today, periodsQ.data ?? [])
    const dietDays = dietTreeQ.data?.days ?? []
    if (dietDays.length > 0) {
      const pausedDates = periodCtx.pausedDates
      const series = adherenceSeries(dietDays, mealLogsQ.data ?? [], today, 7, activeDiet?.valid_from ?? null, pausedDates)
      const ad = adherenceScore(series)
      if (ad.score !== null) nutritionAdherence7dPct = Math.round(ad.score * 100)
    }

    const cadence = (profileQ.data as { checkin_cadence_days?: number } | null | undefined)?.checkin_cadence_days ?? 14

    const isDeloadWeek = Boolean(activeDeloadPeriod(today, periodsQ.data ?? []))
    const pausedPeriod = periodCtx.active.find(
      (p) => p.pause_streaks && p.kind !== "deload" && (p.training_mode === "pause" || p.kind === "illness" || p.kind === "vacation" || p.kind === "holiday"),
    )

    return computeExecutionScore({
      today,
      workouts7d,
      hasTrainingPlan,
      plannedDaysPerWeek,
      workouts14d,
      isDeloadWeek,
      isTrainingPaused: Boolean(pausedPeriod),
      pausedPeriodLabel: pausedPeriod?.label ?? null,
      hasDietPlan: Boolean(activeDiet),
      nutritionAdherence7dPct,
      healthDays: healthQ.data ?? [],
      skincareProducts: skProdQ.data ?? [],
      skincareRoutines: skRoutQ.data ?? [],
      skincareLogs: skLogsQ.data ?? [],
      supplements: supQ.data ?? [],
      supplementLogs: supLogsQ.data ?? [],
      checkins: checkinsQ.data ?? [],
      checkinCadenceDays: cadence,
      hasAnyCheckup,
    })
  }, [
    training.workouts,
    training.planId,
    training.report,
    from7,
    from14,
    today,
    dietTreeQ.data,
    periodsQ.data,
    mealLogsQ.data,
    activeDiet,
    profileQ.data,
    healthQ.data,
    skProdQ.data,
    skRoutQ.data,
    skLogsQ.data,
    supQ.data,
    supLogsQ.data,
    checkinsQ.data,
    hasAnyCheckup,
  ])

  if (training.isPending || plansQ.isPending) {
    return <Skeleton className="h-44 rounded-2xl" />
  }

  return (
    <GlassCard accent="neon" className="p-4 sm:p-5">
      <div className="grid gap-4 sm:gap-5 xl:grid-cols-[auto_minmax(0,1fr)_260px] xl:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <ScoreRing score={result.score} size={92} stroke={8} />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Execution Score</p>
            <h2 className="font-display text-lg font-semibold">
              {result.score !== null ? `${result.score}/100 questa settimana` : "Pronto a partire"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {result.activePillars.length > 0
                ? `Calcolato solo sui ${result.activePillars.length} pilastri attivi`
                : "Attiva almeno un modulo per misurare la costanza"}
            </p>
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-2.5">
          {result.activePillars.map((p) => (
            <Link
              key={p.id}
              href={p.href}
              className="surface-inset min-w-0 rounded-xl px-3 py-2 transition-colors hover:border-neon/35"
            >
              <div className="flex items-center justify-between gap-1 text-xs">
                <span className="truncate font-medium">{p.label}</span>
                <span className="shrink-0 font-semibold tabular">{p.score}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    p.score >= 80 ? "bg-gain" : p.score >= 55 ? "bg-neon" : "bg-warn",
                  )}
                  style={{ width: `${p.score}%` }}
                />
              </div>
              <p className="mt-1 truncate text-[11px] text-muted-foreground">{p.detail}</p>
            </Link>
          ))}
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-neon/25 bg-neon/[0.06] p-3.5">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-neon">
              <Target className="size-3.5" />
              Azione #1 della Settimana
            </div>
            <p className="mt-1 text-sm font-semibold">{result.topAction.title}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{result.topAction.detail}</p>
          </div>
          <Button asChild size="sm" className="w-full rounded-lg">
            <Link href={result.topAction.href}>
              <Sparkles className="size-3.5" />
              {result.topAction.cta}
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </div>
    </GlassCard>
  )
}
