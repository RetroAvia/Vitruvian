"use client"

import { AlertCircle, Brain, ShieldCheck } from "lucide-react"
import { useMemo } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { PageHeader } from "@/components/shared/page-header"
import { useHealthDays } from "@/features/health/api/health"
import { summarizeHealth } from "@/features/health/engine/health"
import { useWorkouts } from "@/features/training/api/training"
import { todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"

import { useCognitiveDailyLoad, useMentalDailyLogs, useRegulationSessions, useThoughtJournal } from "../api/mental"
import { analyzeMindBodyCorrelations } from "../engine/correlations"
import { computeMindBodyReadiness } from "../engine/readiness"
import { BreathingPlayer } from "./breathing-player"
import { MentalCheckinCard } from "./mental-checkin-card"
import { MindBodyCharts } from "./mind-body-charts"
import { ThoughtDrawer } from "./thought-drawer"

const BAND_META = {
  peak: { label: "Picco", color: "text-emerald-300 border-emerald-500/40 bg-emerald-500/10" },
  steady: { label: "Solido", color: "text-cyan-300 border-cyan-500/40 bg-cyan-500/10" },
  caution: { label: "Attenzione", color: "text-amber-300 border-amber-500/40 bg-amber-500/10" },
  overload: { label: "Sovraccarico", color: "text-rose-300 border-rose-500/40 bg-rose-500/10" },
} as const

export function MindView() {
  const today = todayISO()
  const logsQ = useMentalDailyLogs(60)
  const thoughtsQ = useThoughtJournal(80)
  const sessionsQ = useRegulationSessions(40)
  const cognitiveQ = useCognitiveDailyLoad(60)
  const healthQ = useHealthDays(60)
  const workoutsQ = useWorkouts()

  const mentalLogs = logsQ.data?.rows ?? []
  const migrationMissing = Boolean(logsQ.data?.migrationMissing || thoughtsQ.data?.migrationMissing)
  const thoughts = thoughtsQ.data?.rows ?? []
  const sessions = sessionsQ.data ?? []
  const cognitiveLoads = cognitiveQ.data ?? []
  const healthDays = healthQ.data ?? []
  const workouts = workoutsQ.data ?? []

  const todayLog = useMemo(() => mentalLogs.find((l) => l.log_date === today) ?? null, [mentalLogs, today])
  const todayCog = useMemo(() => cognitiveLoads.find((c) => c.day === today) ?? cognitiveLoads[0] ?? null, [cognitiveLoads, today])
  const healthSummary = useMemo(() => summarizeHealth(healthDays, today), [healthDays, today])

  const readiness = useMemo(
    () =>
      computeMindBodyReadiness({
        sleepHours7d: healthSummary?.sleep_min?.avg7 ?? null,
        sleepHoursToday: healthDays.find((h) => h.day === today)?.sleep_min != null ? (healthDays.find((h) => h.day === today)!.sleep_min! / 60) : null,
        hrv7d: healthSummary?.hrv_ms?.avg7 ?? null,
        hrv28d: healthSummary?.hrv_ms?.avg28 ?? null,
        rhr7d: healthSummary?.resting_hr?.avg7 ?? null,
        rhr28d: healthSummary?.resting_hr?.avg28 ?? null,
        mentalLog: todayLog,
        cognitiveLoad: todayCog,
      }),
    [healthSummary, healthDays, today, todayLog, todayCog],
  )

  const insights = useMemo(
    () =>
      analyzeMindBodyCorrelations({
        mentalLogs,
        healthDays,
        workoutsDates: new Set(workouts.map((w) => w.workout_date)),
        sessions,
        cognitiveLoads,
      }),
    [mentalLogs, healthDays, workouts, sessions, cognitiveLoads],
  )

  const bandMeta = BAND_META[readiness.band]

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Benessere Mentale"
        description="Regolazione fisiologica, ristrutturazione pensieri CBT e integrazione reale con corpo, sonno e studio."
        icon={Brain}
      />

      {migrationMissing && (
        <GlassCard className="flex items-start gap-3 border-amber-400/40 bg-amber-500/10 p-4 text-xs text-amber-100">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-300" />
          <div>
            <p className="font-semibold">Migrazione database in attesa</p>
            <p className="mt-0.5 text-amber-100/80">
              Esegui <code>supabase/migrations/20261221000001_mental_wellness_and_bridge.sql</code> sul progetto Supabase di Vitruvian (<code>kftrfinditotlalxawtj</code>) per attivare salvataggio e sync completo.
            </p>
          </div>
        </GlassCard>
      )}

      {/* Hero Mind-Body Readiness */}
      <GlassCard className="grid gap-4 md:grid-cols-4 md:items-center">
        <div className="flex items-center gap-4 md:col-span-2">
          <div className="flex size-20 shrink-0 flex-col items-center justify-center rounded-full border-2 border-primary/50 bg-primary/10">
            <span className="font-mono text-2xl font-bold text-foreground">{readiness.score}</span>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Readiness</span>
          </div>
          <div className="space-y-1">
            <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium", bandMeta.color)}>
              <ShieldCheck className="size-3" /> {bandMeta.label}
            </span>
            <p className="text-xs text-muted-foreground">
              Corpo <strong className="font-mono text-foreground">{readiness.physicalScore}</strong> · Mente{" "}
              <strong className="font-mono text-foreground">{readiness.mentalScore}</strong>
            </p>
            {readiness.signals.length > 0 && (
              <p className="text-[11px] text-amber-300/90">{readiness.signals.slice(0, 2).join(" · ")}</p>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-border/50 bg-background/40 p-3 text-xs">
          <p className="text-muted-foreground">Allenamento consigliato</p>
          <p className="mt-1 font-display text-sm font-semibold capitalize text-foreground">
            {readiness.recommendedTrainingMode === "push"
              ? "Spingi / Progressione"
              : readiness.recommendedTrainingMode === "normal"
                ? "Piano regolare"
                : readiness.recommendedTrainingMode === "reduced"
                  ? "Volume ridotto"
                  : "Scarico attivo"}
          </p>
        </div>
        <div className="rounded-xl border border-border/50 bg-background/40 p-3 text-xs">
          <p className="text-muted-foreground">Studio (ArachnoForge)</p>
          <p className="mt-1 font-display text-sm font-semibold text-foreground">
            {readiness.recommendedStudyCapPct === 0 ? "Capacità piena" : `${readiness.recommendedStudyCapPct}% protettivo`}
          </p>
        </div>
      </GlassCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <MentalCheckinCard todayLog={todayLog} />
        <BreathingPlayer />
      </div>

      <ThoughtDrawer entries={thoughts} />

      <MindBodyCharts
        mentalLogs={mentalLogs}
        healthDays={healthDays}
        cognitiveLoads={cognitiveLoads}
        insights={insights}
      />
    </div>
  )
}
