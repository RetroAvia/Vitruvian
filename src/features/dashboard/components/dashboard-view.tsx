"use client"

import {
  Activity,
  BarChart3,
  CalendarClock,
  Compass,
  Gauge,
  LayoutDashboard,
  PersonStanding,
  ScanLine,
  Stethoscope,
  TriangleAlert,
} from "lucide-react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useEffect, useState, type ReactNode } from "react"

import { TimeRangeControl } from "@/components/charts/time-range-control"
import { useSessionUser } from "@/components/layout/session-user-context"
import { EmptyState } from "@/components/shared/empty-state"
import { AdvancedDisclosure, GuidedIntro } from "@/components/shared/experience-banner"
import { GlassCard } from "@/components/shared/glass-card"
import { PageHeader } from "@/components/shared/page-header"
import { SectionHeader } from "@/components/shared/section-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ProOnly } from "@/core/experience/experience-gate"
import { useBiometricReport } from "@/features/biometrics/hooks/use-biometric-report"
import { CheckinBanner } from "@/features/checkin/components/checkin-banner"
import { DailyCoachCard } from "@/features/coach/components/daily-coach-card"
import { ActivityCard } from "@/features/health/components/activity-card"
import { MindDashboardCard } from "@/features/mental/components/mind-dashboard-card"
import { DeloadDashboardBanner } from "@/features/training/components/deload-dashboard-banner"
import { WeeklySummaryCard } from "@/features/training/components/weekly-card"
import { useTraining } from "@/features/training/hooks/use-training"
import { QuickWorkoutCard } from "@/features/training/session/quick-workout"
import { draftInfo, DRAFT_EVENT } from "@/features/training/session/storage"
import { formatDate, formatNumber, shiftISO, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

import { DAY_CONTEXT_META, DAY_CONTEXT_OPTIONS, resolveDayContext, type ResolvedDayContext } from "../engine/day-context"
import { AdaptiveProtocolCard } from "./adaptive-protocol-card"
import { ExecutionScoreCard } from "./execution-score-card"
import { QuickActionsBar } from "./quick-actions-bar"
import { TodayCard } from "./today-card"
import { UnifiedRoutineCard } from "./unified-routine-card"
import { VitruvianStateCard } from "./vitruvian-state-card"

// Vista analitica Biometria & Grafici: caricata SOLO quando aperta per tenere "Oggi" leggera su mobile
const LazySkeleton = () => <Skeleton className="h-[340px] rounded-2xl" />
const HeroCard = dynamic(() => import("./hero-card").then((m) => m.HeroCard), { ssr: false, loading: LazySkeleton })
const KpiSection = dynamic(() => import("./kpi-section").then((m) => m.KpiSection), { ssr: false, loading: LazySkeleton })
const EnergyCard = dynamic(() => import("./energy-card").then((m) => m.EnergyCard), { ssr: false, loading: LazySkeleton })
const HealthStatusCard = dynamic(() => import("./health-status-card").then((m) => m.HealthStatusCard), { ssr: false, loading: LazySkeleton })
const RecompositionHistory = dynamic(() => import("./recomposition-history").then((m) => m.RecompositionHistory), { ssr: false, loading: LazySkeleton })
const BodyMapCard = dynamic(() => import("@/features/body/body-view").then((m) => m.BodyMapCard), { ssr: false, loading: LazySkeleton })
const CompositionChart = dynamic(() => import("./composition-chart").then((m) => m.CompositionChart), { ssr: false, loading: LazySkeleton })
const WeightChart = dynamic(() => import("./weight-chart").then((m) => m.WeightChart), { ssr: false, loading: LazySkeleton })

const STALE_DAYS = 120

function greetingForHour(hour: number) {
  if (hour < 12) return "Buongiorno"
  if (hour < 18) return "Buon pomeriggio"
  return "Buonasera"
}

function cleanFirstName(displayName: string, email: string) {
  const local = email.split("@")[0] ?? ""
  const name = displayName.trim()
  if (!name || name === local || /\d/.test(name)) return null
  return name.split(/\s+/)[0] ?? null
}

function PairRow({ left, right, breakAt = "lg" }: { left: ReactNode; right: ReactNode; breakAt?: "lg" | "xl" }) {
  return (
    <div className={cn("grid items-stretch gap-4", breakAt === "xl" ? "xl:grid-cols-2" : "lg:grid-cols-2")}>
      <div className="min-w-0 [&>*]:h-full">{left}</div>
      <div className="min-w-0 [&>*]:h-full">{right}</div>
    </div>
  )
}

export function DashboardView() {
  const user = useSessionUser()
  const contextPref = useUiStore((s) => s.dashboardContext)
  const setContextPref = useUiStore((s) => s.setDashboardContext)
  const [viewMode, setViewMode] = useState<"focus" | "biometrics">("focus")
  const [hasActiveWorkout, setHasActiveWorkout] = useState(false)

  useEffect(() => {
    const sync = () => setHasActiveWorkout(Boolean(draftInfo(user.id)))
    sync()
    window.addEventListener(DRAFT_EVENT, sync)
    return () => window.removeEventListener(DRAFT_EVENT, sync)
  }, [user.id])

  const { report, profile, isPending, error } = useBiometricReport()
  const training = useTraining()
  const workouts14d = training.workouts.filter((w) => w.workout_date >= shiftISO(todayISO(), -13)).length

  const hour = new Date().getHours()
  const resolvedContext: ResolvedDayContext = resolveDayContext(contextPref, hour, { hasActiveWorkout })
  const firstName = cleanFirstName(user.displayName, user.email)
  const greeting = `${greetingForHour(hour)}${firstName ? `, ${firstName}` : ""}`

  const contextPill = (
    <div
      className="spatial-segmented inline-flex items-center gap-0.5 rounded-xl p-1"
      role="group"
      aria-label="Contesto dashboard Oggi"
    >
      {DAY_CONTEXT_OPTIONS.map((opt) => {
        const active = contextPref === opt
        return (
          <button
            key={opt}
            type="button"
            aria-pressed={active}
            title={DAY_CONTEXT_META[opt].hint}
            onClick={() => setContextPref(opt)}
            className={cn(
              "rounded-lg px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap transition-colors",
              active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {DAY_CONTEXT_META[opt].label}
          </button>
        )
      })}
    </div>
  )

  const header = (
    <PageHeader
      icon={LayoutDashboard}
      eyebrow={`${greeting} · Modalità ${DAY_CONTEXT_META[resolvedContext].label}`}
      title="Oggi"
      description={
        report?.latest
          ? `${formatDate(todayISO())} · ${DAY_CONTEXT_META[resolvedContext].hint}`
          : `${formatDate(todayISO())} · Il tuo centro operativo per corpo, allenamento e mente.`
      }
      actions={contextPill}
    />
  )

  if (isPending) {
    return (
      <>
        {header}
        <div className="space-y-4">
          <Skeleton className="h-24 rounded-2xl" />
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-56 rounded-2xl" />
            <Skeleton className="h-56 rounded-2xl" />
          </div>
        </div>
      </>
    )
  }

  if (error) {
    return (
      <>
        {header}
        <EmptyState icon={TriangleAlert} title="Impossibile caricare i dati" description={error.message} />
      </>
    )
  }

  const latest = report?.latest ?? null
  const stale = Boolean(latest && report?.daysSinceLatest !== null && (report?.daysSinceLatest ?? 0) > STALE_DAYS)
  const insights = report ? (stale ? report.insights.filter((i) => i.id !== "stale") : report.insights) : []

  const slots = {
    coach: <DailyCoachCard />,
    workout: <QuickWorkoutCard />,
    mind: <MindDashboardCard />,
    today: <TodayCard />,
    execution: <ExecutionScoreCard hasAnyCheckup={Boolean(latest)} />,
    activity: <ActivityCard />,
    weekly: <WeeklySummaryCard />,
  }

  return (
    <>
      {header}
      <QuickActionsBar />

      {latest && report && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div
            className="spatial-segmented inline-flex items-center gap-1 rounded-xl p-1"
            role="group"
            aria-label="Vista Dashboard"
          >
            <button
              type="button"
              aria-pressed={viewMode === "focus"}
              onClick={() => setViewMode("focus")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                viewMode === "focus" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Compass className="size-3.5" />
              Focus Oggi
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "biometrics"}
              onClick={() => setViewMode("biometrics")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                viewMode === "biometrics" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <BarChart3 className="size-3.5" />
              Biometria &amp; Grafici
            </button>
          </div>
          {hasActiveWorkout && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-3 py-1 text-[11px] font-medium text-primary">
              Allenamento in corso
            </span>
          )}
        </div>
      )}

      {viewMode === "focus" ? (
        <div className="space-y-4">
          <CheckinBanner />
          <DeloadDashboardBanner />
          {stale && report && (
            <div
              role="status"
              className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl border-warn/30 bg-warn/[0.06] px-4 py-3 text-sm"
            >
              <span className="flex items-center gap-2">
                <CalendarClock className="size-4 shrink-0 text-warn" />
                Ultimo controllo {report.daysSinceLatest} giorni fa: i dati potrebbero non riflettere la situazione attuale.
              </span>
              <Button asChild size="sm" variant="outline" className="rounded-xl">
                <Link href="/checkups?new=1">Aggiungi visita</Link>
              </Button>
            </div>
          )}
          {!latest && (
            <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-sm">
              <span className="flex items-center gap-2.5">
                <ScanLine className="size-4 shrink-0 text-primary" />
                <span>
                  Nessuna visita o BIA ancora registrata: puoi comunque usare allenamenti, dieta, skincare e Coach AI fin da subito.
                </span>
              </span>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" className="rounded-xl">
                  <Link href="/checkups?new=1">Prima visita</Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="rounded-xl">
                  <Link href="/bridge">Importa con AI</Link>
                </Button>
              </div>
            </div>
          )}

          <GuidedIntro
            title="Il tuo centro operativo giornaliero"
            description="La vista si adatta a Mattina, Palestra e Sera mostrando subito le azioni prioritarie senza muri di grafici."
            steps={[
              "Scegli Auto o una fascia oraria in alto",
              "Completa le azioni rapide in 1 tocco",
              "Apri Biometria & Grafici quando vuoi analizzare i trend",
            ]}
          />

          {latest && report && (
            <ProOnly>
              <GlassCard className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-4 sm:gap-3 sm:p-3.5">
                <div className="surface-inset rounded-xl px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">FFMI</p>
                  <p className="mt-0.5 font-display text-lg font-semibold tabular tracking-tight">
                    {formatNumber(report.latestBia?.ffmi ?? latest.ffmi, 2)}
                  </p>
                </div>
                <div className="surface-inset rounded-xl px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">WHtR</p>
                  <p className="mt-0.5 font-display text-lg font-semibold tabular tracking-tight">
                    {formatNumber(latest.waist_to_height, 3)}
                  </p>
                </div>
                <div className="surface-inset rounded-xl px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">TDEE stimato</p>
                  <p className="mt-0.5 font-display text-lg font-semibold tabular tracking-tight">
                    {formatNumber(report.energy.tdee, 0)}
                    <span className="ml-1 text-[11px] font-normal text-muted-foreground">kcal</span>
                  </p>
                </div>
                <div className="surface-inset rounded-xl px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Sedute 14gg</p>
                  <p className="mt-0.5 font-display text-lg font-semibold tabular tracking-tight">{workouts14d}</p>
                </div>
              </GlassCard>
            </ProOnly>
          )}

          <VitruvianStateCard />
          <AdaptiveProtocolCard hasActiveWorkout={hasActiveWorkout} />
          <UnifiedRoutineCard />

          {resolvedContext === "morning" && (
            <>
              {slots.coach}
              <PairRow left={slots.mind} right={slots.workout} />
              {slots.today}
              {slots.execution}
            </>
          )}

          {resolvedContext === "training" && (
            <>
              <PairRow left={slots.workout} right={slots.mind} />
              {slots.coach}
              {slots.execution}
              {slots.today}
              <PairRow left={slots.weekly} right={slots.activity} breakAt="xl" />
            </>
          )}

          {resolvedContext === "evening" && (
            <>
              <PairRow left={slots.mind} right={slots.workout} />
              {slots.execution}
              {slots.today}
              <PairRow left={slots.activity} right={slots.weekly} breakAt="xl" />
              {slots.coach}
            </>
          )}

          {latest && report && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" className="rounded-xl" onClick={() => setViewMode("biometrics")}>
                <BarChart3 className="size-4" />
                Apri Biometria, Mappa Corporea &amp; Grafici
              </Button>
            </div>
          )}
        </div>
      ) : latest && report ? (
        <div className="animate-page-in space-y-6 sm:space-y-8">
          <HeroCard report={report} profile={profile} user={user} />

          <section id="sec-body" aria-labelledby="sec-body-title" className="scroll-mt-24">
            <SectionHeader
              id="sec-body-title"
              icon={PersonStanding}
              title="Il tuo corpo"
              description="Circonferenze, variazioni recenti, cuore e analisi in un colpo d'occhio."
            />
            <BodyMapCard />
          </section>

          <section id="sec-kpi" aria-labelledby="sec-kpi-title" className="scroll-mt-24">
            <SectionHeader
              id="sec-kpi-title"
              icon={Gauge}
              title="Indicatori"
              description="Valori dell'ultima misura. Passa sul simbolo di informazione per la spiegazione di ogni termine."
            />
            <KpiSection report={report} />
          </section>

          <PairRow left={slots.activity} right={slots.weekly} breakAt="xl" />

          <AdvancedDisclosure
            title="Andamento storico e grafici avanzati"
            subtitle="Composizione corporea, curve di peso e bilancio energetico"
          >
            <section id="sec-trend" aria-labelledby="sec-trend-title" className="scroll-mt-24">
              <SectionHeader
                id="sec-trend-title"
                icon={Activity}
                title="Andamento"
                description="Come sono cambiati peso e composizione nel periodo selezionato."
                actions={<TimeRangeControl />}
              />
              <div className="space-y-4">
                <CompositionChart report={report} />
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                  <WeightChart report={report} />
                  <EnergyCard report={report} profile={profile} />
                </div>
              </div>
            </section>
          </AdvancedDisclosure>

          <AdvancedDisclosure
            title="Analisi biometrica e ricomposizione"
            subtitle="Osservazioni automatiche del motore e storico per intervallo"
          >
            <section id="sec-analysis" aria-labelledby="sec-analysis-title" className="scroll-mt-24">
              <SectionHeader
                id="sec-analysis-title"
                icon={Stethoscope}
                title="Analisi"
                description="Osservazioni automatiche del motore biometrico e storico della ricomposizione."
              />
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                <HealthStatusCard insights={insights} notes={report.notes} />
                <RecompositionHistory intervals={report.intervals} />
              </div>
            </section>
          </AdvancedDisclosure>
        </div>
      ) : null}
    </>
  )
}
