"use client"

import { ArrowRight, Brain, Wind } from "lucide-react"
import Link from "next/link"
import { useMemo } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { ScoreRing } from "@/components/shared/score-ring"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useHealthDays } from "@/features/health/api/health"
import { summarizeHealth } from "@/features/health/engine/health"
import { todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"

import { useCognitiveDailyLoad, useMentalDailyLogs, useThoughtJournal } from "../api/mental"
import { computeMindBodyReadiness } from "../engine/readiness"

const BAND_LABEL = {
  peak: { text: "Picco", cls: "border-gain/35 bg-gain/12 text-gain", ring: "gain" as const, accent: "gain" as const },
  steady: { text: "Solido", cls: "border-neon/35 bg-neon/12 text-neon", ring: "neon" as const, accent: "neon" as const },
  caution: { text: "Attenzione", cls: "border-warn/35 bg-warn/12 text-warn", ring: "warn" as const, accent: "warn" as const },
  overload: { text: "Sovraccarico", cls: "border-danger/35 bg-danger/12 text-danger", ring: "danger" as const, accent: "danger" as const },
} as const

export function MindDashboardCard({ className }: { className?: string }) {
  const today = todayISO()
  const logsQ = useMentalDailyLogs(14)
  const thoughtsQ = useThoughtJournal(40)
  const cogQ = useCognitiveDailyLoad(14)
  const healthQ = useHealthDays(30)

  const todayLog = useMemo(() => (logsQ.data?.rows ?? []).find((l) => l.log_date === today) ?? null, [logsQ.data, today])
  const parkedCount = useMemo(() => (thoughtsQ.data?.rows ?? []).filter((t) => t.status === "parked").length, [thoughtsQ.data])
  const todayCog = useMemo(() => (cogQ.data ?? []).find((c) => c.day === today) ?? null, [cogQ.data, today])
  const healthDays = healthQ.data ?? []
  const healthSummary = useMemo(() => summarizeHealth(healthDays, today), [healthDays, today])

  const readiness = useMemo(() => {
    const exactTodayHealth = healthDays.find((h) => h.day === today) ?? null
    return computeMindBodyReadiness({
      sleepHours7d: healthSummary?.sleep_min?.avg7 ?? null,
      sleepHoursToday: exactTodayHealth?.sleep_min != null ? exactTodayHealth.sleep_min / 60 : null,
      hrv7d: healthSummary?.hrv_ms?.avg7 ?? null,
      hrv28d: healthSummary?.hrv_ms?.avg28 ?? null,
      rhr7d: healthSummary?.resting_hr?.avg7 ?? null,
      rhr28d: healthSummary?.resting_hr?.avg28 ?? null,
      mentalLog: todayLog,
      cognitiveLoad: todayCog,
    })
  }, [healthSummary, healthDays, today, todayLog, todayCog])

  if (logsQ.isPending) {
    return <Skeleton className={cn("h-[104px] w-full rounded-2xl", className)} />
  }

  const meta = BAND_LABEL[readiness.band]

  return (
    <GlassCard raised accent={meta.accent} className={cn("flex h-full flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center sm:p-4 lg:flex-col lg:items-stretch xl:flex-row xl:items-center", className)}>
      <div className="flex min-w-0 items-center gap-3">
        <ScoreRing score={readiness.score} size={58} stroke={6} tone={meta.ring} valueClassName="text-base" />
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-bia">
              <Brain className="size-3" /> Mind &amp; Body
            </span>
            <span className={cn("rounded-full border px-2 py-0.25 text-[10px] font-semibold", meta.cls)}>{meta.text}</span>
          </div>
          <p className="truncate text-sm font-semibold">
            Corpo <span className="tabular text-foreground">{readiness.physicalScore}</span>
            <span className="mx-1.5 text-muted-foreground/60">·</span>
            Mente <span className="tabular text-foreground">{readiness.mentalScore}</span>
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {todayLog
              ? `Umore ${todayLog.mood_score ?? "—"}/5 · Rimuginio ${todayLog.rumination_score ?? "—"}/5`
              : "Check-in mentale di oggi in attesa"}
            {parkedCount > 0 ? ` · ${parkedCount} in sospeso` : ""}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button asChild size="sm" variant="outline" className="h-10 flex-1 rounded-xl px-3 text-xs sm:h-9 sm:flex-none">
          <Link href="/mind?tab=reset">
            <Wind className="size-3.5 text-neon" />
            Reset 90s
          </Link>
        </Button>
        <Button asChild size="sm" className="h-10 flex-1 rounded-xl px-3 text-xs sm:h-9 sm:flex-none">
          <Link href={todayLog ? "/mind" : "/mind?tab=checkin"}>
            {todayLog ? "Apri Mente" : "Check-in"}
            <ArrowRight className="size-3.5" />
          </Link>
        </Button>
      </div>
    </GlassCard>
  )
}
