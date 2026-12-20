"use client"

import { ArrowRight, Brain, Wind } from "lucide-react"
import Link from "next/link"
import { useMemo } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { useHealthDays } from "@/features/health/api/health"
import { summarizeHealth } from "@/features/health/engine/health"
import { todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"

import { useCognitiveDailyLoad, useMentalDailyLogs, useThoughtJournal } from "../api/mental"
import { computeMindBodyReadiness } from "../engine/readiness"

const BAND_LABEL = {
  peak: { text: "Picco", cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" },
  steady: { text: "Solido", cls: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300" },
  caution: { text: "Attenzione", cls: "border-amber-500/40 bg-amber-500/10 text-amber-300" },
  overload: { text: "Sovraccarico", cls: "border-rose-500/40 bg-rose-500/10 text-rose-300" },
} as const

export function MindDashboardCard() {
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

  const readiness = useMemo(
    () =>
      computeMindBodyReadiness({
        sleepHours7d: healthSummary?.sleep_min?.avg7 ?? null,
        sleepHoursToday: healthDays.find((h) => h.day === today)?.sleep_min != null ? healthDays.find((h) => h.day === today)!.sleep_min! / 60 : null,
        hrv7d: healthSummary?.hrv_ms?.avg7 ?? null,
        hrv28d: healthSummary?.hrv_ms?.avg28 ?? null,
        rhr7d: healthSummary?.resting_hr?.avg7 ?? null,
        rhr28d: healthSummary?.resting_hr?.avg28 ?? null,
        mentalLog: todayLog,
        cognitiveLoad: todayCog,
      }),
    [healthSummary, healthDays, today, todayLog, todayCog],
  )

  const meta = BAND_LABEL[readiness.band]

  return (
    <GlassCard className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl border border-primary/40 bg-primary/10">
          <span className="font-mono text-lg font-bold leading-none text-foreground">{readiness.score}</span>
          <span className="mt-0.5 text-[9px] uppercase tracking-wider text-muted-foreground">Mind</span>
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Brain className="size-4 text-primary" />
            <h3 className="font-display text-sm font-semibold">Readiness Corpo &amp; Mente</h3>
            <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-medium", meta.cls)}>{meta.text}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {todayLog
              ? `Umore ${todayLog.mood_score ?? "—"}/5 · Rimuginio ${todayLog.rumination_score ?? "—"}/5`
              : "Check-in mentale di oggi non ancora registrato"}
            {parkedCount > 0 ? ` · ${parkedCount} pensieri in attesa` : ""}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild size="sm" variant="outline" className="gap-1.5 rounded-lg">
          <Link href="/mind">
            <Wind className="size-3.5 text-cyan-400" />
            Reset 90s
          </Link>
        </Button>
        <Button asChild size="sm" className="gap-1.5 rounded-lg">
          <Link href="/mind">
            {todayLog ? "Apri Mente" : "Check-in 15s"}
            <ArrowRight className="size-3.5" />
          </Link>
        </Button>
      </div>
    </GlassCard>
  )
}
