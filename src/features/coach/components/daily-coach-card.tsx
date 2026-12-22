"use client"

import { ArrowRight, Brain, Dumbbell, Flame, RefreshCw, Salad, Sparkles } from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"

import { useSessionUser } from "@/components/layout/session-user-context"
import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { getActivePeriodContext } from "@/features/calendar/engine/holidays"
import { useCalendarPeriods } from "@/features/checkin/api/checkin"
import { useHealthDays } from "@/features/health/api/health"
import { summarizeHealth } from "@/features/health/engine/health"
import { useCognitiveDailyLoad, useMentalDailyLogs, useThoughtJournal } from "@/features/mental/api/mental"
import { computeMindBodyReadiness } from "@/features/mental/engine/readiness"
import { useDietPlans, useMealLogs, usePlanTree } from "@/features/nutrition/api/nutrition"
import { adherenceScore, adherenceSeries } from "@/features/nutrition/engine/adherence"
import { dayForDate } from "@/features/nutrition/engine/totals"
import { useTraining } from "@/features/training/hooks/use-training"
import { useLocalWorkoutState, useWorkoutSession } from "@/features/training/session/workout-session"
import { shiftISO, todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { COACH_TONES, useUiStore } from "@/stores/ui-store"

import { buildDailyCoachBrief } from "../engine/auto-coach"

const AREA_ICON = {
  Allenamento: Dumbbell,
  Dieta: Salad,
  Mente: Brain,
  Recupero: Sparkles,
} as const

export function DailyCoachCard({ className }: { className?: string }) {
  const user = useSessionUser()
  const coachTone = useUiStore((s) => s.coachTone)
  const setCoachTone = useUiStore((s) => s.setCoachTone)
  const experienceMode = useUiStore((s) => s.experienceMode)
  const autoCoachEnabled = useUiStore((s) => s.autoCoachEnabled)
  const startWorkout = useWorkoutSession((s) => s.start)
  const playerOpen = useWorkoutSession((s) => s.open)
  const { draft } = useLocalWorkoutState(user.id, playerOpen)

  const [sparkIndex, setSparkIndex] = useState(0)

  const today = todayISO()
  const from7 = useMemo(() => shiftISO(today, -6), [today])
  const from14 = useMemo(() => shiftISO(today, -13), [today])

  const training = useTraining()
  const plansQ = useDietPlans()
  const activeDiet = (plansQ.data ?? []).find((p) => p.is_active) ?? null
  const dietTreeQ = usePlanTree(activeDiet?.id ?? null)
  const mealLogsQ = useMealLogs(from14)
  const periodsQ = useCalendarPeriods()
  const mentalQ = useMentalDailyLogs(14)
  const thoughtsQ = useThoughtJournal(40)
  const cogQ = useCognitiveDailyLoad(14)
  const healthQ = useHealthDays(30)

  const brief = useMemo(() => {
    const firstNameRaw = user.displayName?.trim().split(/\s+/)[0] ?? ""
    const firstName = firstNameRaw && !/\d/.test(firstNameRaw) ? firstNameRaw : null

    const workouts7d = training.workouts.filter((w) => w.workout_date >= from7 && w.workout_date <= today).length
    const plannedDaysPerWeek = training.report?.tree ? Math.max(1, training.report.tree.days.length) : 3
    const todayTr = training.report?.today

    const dietDays = dietTreeQ.data?.days ?? []
    const dietDay = dietDays.length > 0 ? dayForDate(dietDays, today) : undefined
    const mealsTotalToday = dietDay?.meals.length ?? 0
    const mealLogsToday = (mealLogsQ.data ?? []).filter((l) => l.log_date === today)
    const loggedIds = new Set(mealLogsToday.map((l) => l.meal_id))
    const mealsDoneToday = dietDay ? dietDay.meals.filter((m) => loggedIds.has(m.id)).length : 0

    let nutritionAdherencePct: number | null = null
    if (dietDays.length > 0) {
      const periodCtx = getActivePeriodContext(today, periodsQ.data ?? [])
      const series = adherenceSeries(dietDays, mealLogsQ.data ?? [], today, 14, activeDiet?.valid_from ?? null, periodCtx.pausedDates)
      const ad = adherenceScore(series)
      if (ad.score !== null) nutritionAdherencePct = Math.round(ad.score * 100)
    }

    const healthDays = healthQ.data ?? []
    const exactTodayHealth = healthDays.find((h) => h.day === today) ?? null
    const healthSummary = summarizeHealth(healthDays, today)
    const todayMental = (mentalQ.data?.rows ?? []).find((l) => l.log_date === today) ?? null
    const todayCog = (cogQ.data ?? []).find((c) => c.day === today) ?? null
    const parkedThoughts = (thoughtsQ.data?.rows ?? []).filter((t) => t.status === "parked").length

    const hasReadinessData = Boolean(todayMental || exactTodayHealth || healthSummary?.sleep_min?.avg7 != null)
    const readiness = hasReadinessData
      ? computeMindBodyReadiness({
          sleepHours7d: healthSummary?.sleep_min?.avg7 ?? null,
          sleepHoursToday: exactTodayHealth?.sleep_min != null ? exactTodayHealth.sleep_min / 60 : null,
          hrv7d: healthSummary?.hrv_ms?.avg7 ?? null,
          hrv28d: healthSummary?.hrv_ms?.avg28 ?? null,
          rhr7d: healthSummary?.resting_hr?.avg7 ?? null,
          rhr28d: healthSummary?.resting_hr?.avg28 ?? null,
          mentalLog: todayMental,
          cognitiveLoad: todayCog,
        })
      : null

    return buildDailyCoachBrief({
      firstName,
      hour: new Date().getHours(),
      tone: coachTone,
      experienceMode,
      workoutDoneToday: Boolean(todayTr?.doneToday),
      workoutScheduledLabel: todayTr?.day?.label ?? null,
      isRestDay: Boolean(todayTr?.rest && !todayTr?.day),
      hasActiveDraft: Boolean(draft),
      workouts7d,
      plannedDaysPerWeek,
      mealsDoneToday,
      mealsTotalToday,
      nutritionAdherencePct,
      readinessScore: readiness?.score ?? null,
      readinessBand: readiness?.band ?? null,
      sleepHours: exactTodayHealth?.sleep_min != null ? exactTodayHealth.sleep_min / 60 : healthSummary?.sleep_min?.avg7 ?? null,
      parkedThoughts,
      sparkIndex,
    })
  }, [
    user.displayName,
    training.workouts,
    training.report,
    from7,
    today,
    dietTreeQ.data,
    mealLogsQ.data,
    periodsQ.data,
    activeDiet,
    healthQ.data,
    mentalQ.data,
    cogQ.data,
    thoughtsQ.data,
    coachTone,
    experienceMode,
    draft,
    sparkIndex,
  ])

  if (!autoCoachEnabled) return null

  const badgeTone =
    brief.accent === "gain"
      ? "border-gain/35 bg-gain/12 text-gain"
      : brief.accent === "warn"
        ? "border-warn/35 bg-warn/12 text-warn"
        : brief.accent === "bia"
          ? "border-bia/35 bg-bia/12 text-bia"
          : "border-neon/35 bg-neon/12 text-neon"

  return (
    <GlassCard raised accent={brief.accent} className={cn("space-y-4 p-4 sm:p-5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em]", badgeTone)}>
          <Flame className="size-3" /> {brief.eyebrow}
        </span>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-xl border border-border/70 bg-background/45 p-0.5 text-[10.5px]" role="group" aria-label="Tono del coach">
            {COACH_TONES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setCoachTone(t.id)
                  playSound("tap")
                }}
                className={cn(
                  "rounded-lg px-2 py-1 font-medium transition-colors",
                  coachTone === t.id ? "bg-accent text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setSparkIndex((i) => i + 1)
              playSound("tap")
            }}
            className="h-7 gap-1 rounded-lg px-2 text-[11px]"
            title="Nuova spinta motivazionale"
          >
            <RefreshCw className="size-3" />
            <span className="hidden sm:inline">Caricami</span>
          </Button>
        </div>
      </div>

      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold leading-snug tracking-tight sm:text-xl">{brief.headline}</h2>
        <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground sm:text-[13px]">{brief.message}</p>
        <p className="mt-1 border-l-2 border-neon/45 pl-3 text-[11.5px] font-medium italic text-foreground/80">&ldquo;{brief.mantra}&rdquo;</p>
      </div>

      {brief.tips.length > 0 && (
        <div className={cn("grid gap-2.5", brief.tips.length === 1 ? "grid-cols-1" : brief.tips.length === 2 ? "sm:grid-cols-2" : "lg:grid-cols-3")}>
          {brief.tips.map((tip) => {
            const Icon = AREA_ICON[tip.area]
            return (
              <div key={tip.id} className="surface-inset card-interactive flex flex-col justify-between gap-2.5 rounded-2xl p-3">
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    <Icon className="size-3.5 text-neon" />
                    {tip.area}
                  </p>
                  <p className="text-xs leading-relaxed text-foreground/90">{tip.text}</p>
                </div>
                {tip.action === "start-workout" ? (
                  <button
                    type="button"
                    onClick={() => startWorkout({ kind: "today" })}
                    className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-neon transition-colors hover:underline"
                  >
                    {tip.cta} <ArrowRight className="size-3.5" />
                  </button>
                ) : (
                  <Link href={tip.href} className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-neon transition-colors hover:underline">
                    {tip.cta} <ArrowRight className="size-3.5" />
                  </Link>
                )}
              </div>
            )
          })}
        </div>
      )}
    </GlassCard>
  )
}
