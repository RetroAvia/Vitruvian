"use client"

import { Activity, ArrowRight, CheckCircle2, Info, Moon, Sparkles, TriangleAlert } from "lucide-react"
import Link from "next/link"
import { useMemo } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { useExperienceTier } from "@/core/experience/use-experience-tier"
import { getActivePeriodContext } from "@/features/calendar/engine/holidays"
import { useCalendarPeriods } from "@/features/checkin/api/checkin"
import { useHealthDays } from "@/features/health/api/health"
import { summarizeHealth } from "@/features/health/engine/health"
import { useDreamJournal } from "@/features/mental/api/dreams"
import { useCognitiveDailyLoad, useMentalDailyLogs } from "@/features/mental/api/mental"
import { evaluateDreamSoftAlert } from "@/features/mental/engine/dreams"
import { useDietPlans, useMealLogs, usePlanTree } from "@/features/nutrition/api/nutrition"
import { adherenceScore, adherenceSeries } from "@/features/nutrition/engine/adherence"
import { useRecentWorkoutDetails } from "@/features/training/api/training"
import { useTraining } from "@/features/training/hooks/use-training"
import { shiftISO, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"

import {
  computeVitruvianState,
  type VitruvianPillarResult,
  type VitruvianStateBand,
} from "../engine/vitruvian-state"

const BAND_STYLES: Record<VitruvianStateBand, { text: string; ring: string; badge: string; accent: "gain" | "neon" | "warn" | "danger" }> = {
  peak: { text: "text-gain", ring: "var(--gain)", badge: "bg-gain/15 text-gain border-gain/30", accent: "gain" },
  solid: { text: "text-neon", ring: "var(--neon)", badge: "bg-neon/15 text-neon border-neon/30", accent: "neon" },
  caution: { text: "text-warn", ring: "var(--warn)", badge: "bg-warn/15 text-warn border-warn/30", accent: "warn" },
  recovery: { text: "text-danger", ring: "var(--danger)", badge: "bg-danger/15 text-danger border-danger/30", accent: "danger" },
}

const PILLAR_BAR: Record<VitruvianPillarResult["status"], string> = {
  good: "bg-gain",
  warn: "bg-warn",
  low: "bg-danger",
  missing: "bg-muted-foreground/25",
}

const CONFIDENCE_LABELS = {
  high: "Alta affidabilità",
  medium: "Affidabilità media",
  low: "Pochi dati",
} as const

export function VitruvianStateCard() {
  const { isPro } = useExperienceTier()
  const today = todayISO()
  const from30 = useMemo(() => shiftISO(today, -30), [today])

  const healthQ = useHealthDays(90)
  const mentalQ = useMentalDailyLogs(60)
  const dreamsQ = useDreamJournal(14)
  const cognitiveQ = useCognitiveDailyLoad(60)
  const periodsQ = useCalendarPeriods()
  const plansQ = useDietPlans()
  const activePlan = (plansQ.data ?? []).find((p) => p.is_active) ?? null
  const treeQ = usePlanTree(activePlan?.id ?? null)
  const mealLogsQ = useMealLogs(from30)
  const training = useTraining()
  const recentQ = useRecentWorkoutDetails()

  const state = useMemo(() => {
    const health = summarizeHealth(healthQ.data ?? [], today)
    const periodCtx = getActivePeriodContext(today, periodsQ.data ?? [])
    const deloadPeriods = (periodsQ.data ?? []).filter((p) => p.kind === "deload")

    let mealAdherencePct: number | null = null
    if (treeQ.data) {
      const since = treeQ.data.plan.valid_from ?? treeQ.data.plan.created_at.slice(0, 10)
      const adh = adherenceScore(adherenceSeries(treeQ.data.days, mealLogsQ.data ?? [], today, 14, since, periodCtx.pausedDates))
      if (adh.score !== null && adh.trackedDays >= 3) {
        mealAdherencePct = Math.round(adh.score * 100)
      }
    }

    return computeVitruvianState({
      today,
      health,
      workouts: training.workouts,
      recentWorkouts: recentQ.data ?? [],
      deloadPeriods,
      mealAdherencePct,
      mentalLogs: mentalQ.data?.rows ?? [],
      cognitiveLogs: cognitiveQ.data ?? [],
    })
  }, [healthQ.data, periodsQ.data, treeQ.data, mealLogsQ.data, training.workouts, recentQ.data, mentalQ.data, cognitiveQ.data, today])

  const dreamAlert = useMemo(() => evaluateDreamSoftAlert(dreamsQ.data?.rows ?? [], today), [dreamsQ.data, today])

  const style = state.band ? BAND_STYLES[state.band] : null
  const scoreVal = state.score ?? 0
  const r = 34
  const c = 2 * Math.PI * r

  return (
    <GlassCard raised accent={style?.accent ?? "none"} className="p-4 sm:p-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="relative grid size-[84px] shrink-0 place-items-center">
            <svg viewBox="0 0 84 84" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx="42" cy="42" r={r} fill="none" stroke="var(--muted)" strokeWidth="6" />
              {state.score !== null && (
                <circle
                  cx="42"
                  cy="42"
                  r={r}
                  fill="none"
                  stroke={style?.ring ?? "var(--neon)"}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={c}
                  strokeDashoffset={c * (1 - Math.min(1, Math.max(0, scoreVal / 100)))}
                  style={{ transition: "stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1)" }}
                />
              )}
            </svg>
            <div className="relative text-center leading-none">
              <span className={cn("block font-display text-2xl font-bold tabular tracking-tight", style?.text)}>
                {state.score !== null ? state.score : "—"}
              </span>
              <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">/100</span>
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                <Activity className="size-3.5 text-primary" />
                Stato Vitruvian
              </p>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                  style?.badge ?? "border-border bg-muted text-muted-foreground",
                )}
              >
                {state.bandLabel}
              </span>
              <span className="text-[10.5px] text-muted-foreground tabular">
                {state.coverageCount}/{state.totalPillars} pilastri · {CONFIDENCE_LABELS[state.confidence]}
              </span>
            </div>
            <h2 className="mt-1 text-base font-semibold tracking-tight sm:text-lg">{state.headline}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{state.recommendedAction.detail}</p>
          </div>
        </div>

        <Button asChild size="sm" variant={state.band === "recovery" ? "outline" : "default"} className="shrink-0 rounded-xl">
          <Link href={state.recommendedAction.href}>
            {state.recommendedAction.label}
            <ArrowRight className="size-3.5" />
          </Link>
        </Button>
      </div>

      {/* 5 pilastri pesati */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {state.pillars.map((p) => (
          <div key={p.id} className="surface-inset rounded-xl px-3 py-2">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[10.5px] font-medium text-muted-foreground">{p.label}</span>
              <span className="text-[11px] font-semibold tabular">
                {p.score !== null ? p.score : "—"}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full transition-[width] duration-500", PILLAR_BAR[p.status])}
                style={{ width: `${p.score ?? 0}%` }}
              />
            </div>
            <p className="mt-1 truncate text-[10.5px] text-muted-foreground">
              {isPro && p.available ? `${p.effectiveWeight}% · ` : ""}
              {p.summary}
            </p>
          </div>
        ))}
      </div>

      {/* Breakdown causale trasparente + eventuale alert sogni non-scoring */}
      {(state.positiveDrivers.length > 0 || state.negativeDrivers.length > 0 || dreamAlert) && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border/60 pt-3">
          {state.positiveDrivers.map((d) => (
            <span
              key={`pos-${d.pillar}-${d.label}`}
              className="inline-flex items-center gap-1 rounded-full bg-gain/10 px-2.5 py-1 text-[11px] text-gain ring-1 ring-inset ring-gain/25"
              title={d.detail}
            >
              <CheckCircle2 className="size-3 shrink-0" />
              <span className="font-medium">{d.label}</span>
              <span className="hidden opacity-80 sm:inline">· {d.detail}</span>
            </span>
          ))}
          {state.negativeDrivers.map((d) => (
            <span
              key={`neg-${d.pillar}-${d.label}`}
              className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-2.5 py-1 text-[11px] text-warn ring-1 ring-inset ring-warn/25"
              title={d.detail}
            >
              <TriangleAlert className="size-3 shrink-0" />
              <span className="font-medium">{d.label}</span>
              <span className="hidden opacity-80 sm:inline">· {d.detail}</span>
            </span>
          ))}
          {dreamAlert && (
            <Link
              href="/mind?tab=dreams"
              className="inline-flex items-center gap-1 rounded-full bg-neon/10 px-2.5 py-1 text-[11px] text-neon ring-1 ring-inset ring-neon/25 transition-colors hover:bg-neon/15"
              title={dreamAlert.detail}
            >
              <Moon className="size-3 shrink-0" />
              <span className="font-medium">{dreamAlert.headline}</span>
              <span className="hidden opacity-80 sm:inline">· Diario Sogni</span>
            </Link>
          )}
          {isPro && (
            <span className="ml-auto inline-flex items-center gap-1 text-[10.5px] text-muted-foreground">
              <Info className="size-3" />
              Motore locale deterministico (€0)
            </span>
          )}
        </div>
      )}

      {state.coverageCount === 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Sparkles className="size-3 text-primary" />
          Appena registri sonno, un allenamento o il check-in rapido vedrai qui la causa esatta della tua prontezza.
        </p>
      )}
    </GlassCard>
  )
}
