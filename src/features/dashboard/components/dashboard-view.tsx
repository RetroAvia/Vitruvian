"use client"

import dynamic from "next/dynamic"
import { Activity, CalendarClock, Compass, Gauge, LayoutDashboard, PersonStanding, ScanLine, Stethoscope, TriangleAlert } from "lucide-react"
import Link from "next/link"

import { TimeRangeControl } from "@/components/charts/time-range-control"
import { useSessionUser } from "@/components/layout/session-user-context"
import { EmptyState } from "@/components/shared/empty-state"
import { AdvancedDisclosure, GuidedIntro } from "@/components/shared/experience-banner"
import { GlassCard } from "@/components/shared/glass-card"
import { PageHeader } from "@/components/shared/page-header"
import { SectionHeader } from "@/components/shared/section-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useBiometricReport } from "@/features/biometrics/hooks/use-biometric-report"
import { CheckinBanner } from "@/features/checkin/components/checkin-banner"
import { DailyCoachCard } from "@/features/coach/components/daily-coach-card"
import { ActivityCard } from "@/features/health/components/activity-card"
import { MindDashboardCard } from "@/features/mental/components/mind-dashboard-card"
import { DeloadDashboardBanner } from "@/features/training/components/deload-dashboard-banner"
import { WeeklySummaryCard } from "@/features/training/components/weekly-card"
import { useTraining } from "@/features/training/hooks/use-training"
import { QuickWorkoutCard } from "@/features/training/session/quick-workout"
import { formatDate, formatNumber, shiftISO, todayISO } from "@/lib/format"
import { useUiStore } from "@/stores/ui-store"

import { EnergyCard } from "./energy-card"
import { ExecutionScoreCard } from "./execution-score-card"
import { HealthStatusCard } from "./health-status-card"
import { HeroCard } from "./hero-card"
import { KpiSection } from "./kpi-section"
import { RecompositionHistory } from "./recomposition-history"
import { TodayCard } from "./today-card"

// Grafici e mappa caricati su richiesta: non pesano sul primo caricamento
const BodyMapCard = dynamic(() => import("@/features/body/body-view").then((m) => m.BodyMapCard), { ssr: false, loading: () => <Skeleton className="h-[420px] rounded-2xl" /> })
const CompositionChart = dynamic(() => import("./composition-chart").then((m) => m.CompositionChart), { ssr: false, loading: () => <Skeleton className="h-[420px] rounded-2xl" /> })
const WeightChart = dynamic(() => import("./weight-chart").then((m) => m.WeightChart), { ssr: false, loading: () => <Skeleton className="h-[360px] rounded-2xl" /> })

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

export function DashboardView() {
  const user = useSessionUser()
  const experienceMode = useUiStore((s) => s.experienceMode)
  const { report, profile, isPending, error } = useBiometricReport()
  const training = useTraining()
  const workouts14d = training.workouts.filter((w) => w.workout_date >= shiftISO(todayISO(), -13)).length
  const firstName = cleanFirstName(user.displayName, user.email)
  const greeting = `${greetingForHour(new Date().getHours())}${firstName ? `, ${firstName}` : ""}`

  const header = (
    <PageHeader
      icon={LayoutDashboard}
      eyebrow={greeting}
      title="Dashboard"
      description={
        report?.latest
          ? `${report.chronological.length} controlli dal ${formatDate(report.chronological[0]?.checkup_date, "medium")} al ${formatDate(report.latest.checkup_date, "medium")}`
          : "Il punto della situazione sulla tua composizione corporea."
      }
    />
  )

  if (isPending) {
    return (
      <>
        {header}
        <div className="space-y-6">
          <Skeleton className="h-64 rounded-2xl" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-36 rounded-2xl" />
            ))}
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
  // Il banner copre già l'avviso "dati vecchi": niente doppioni nella lista
  const insights = report ? (stale ? report.insights.filter((i) => i.id !== "stale") : report.insights) : []
  const jumpLinks = latest
    ? [
        { href: "#sec-body", label: "Corpo" },
        { href: "#sec-today", label: "Quadro" },
        { href: "#sec-kpi", label: "Indicatori" },
        ...(experienceMode === "pro"
          ? [
              { href: "#sec-trend", label: "Andamento" },
              { href: "#sec-analysis", label: "Analisi" },
            ]
          : []),
      ]
    : [{ href: "#sec-today", label: "Quadro" }]

  return (
    <>
      {header}
      <nav aria-label="Vai rapido alle sezioni" className="no-scrollbar -mx-3 mb-4 flex gap-1.5 overflow-x-auto px-3 pb-1 sm:mx-0 sm:mb-5 sm:px-0">
        {jumpLinks.map((j) => (
          <a
            key={j.href}
            href={j.href}
            className="surface-inset inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-medium text-muted-foreground outline-none transition-colors hover:border-neon/35 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            {j.label}
          </a>
        ))}
      </nav>
      <div className="space-y-5 sm:space-y-10">
        <div className="space-y-3 sm:space-y-4">
          <CheckinBanner />
          <DeloadDashboardBanner />
          {stale && report && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn/30 bg-warn/[0.08] px-4 py-3 text-sm shadow-[var(--shadow-card)]"
            >
              <span className="flex items-center gap-2">
                <CalendarClock className="size-4 shrink-0 text-warn" />
                Ultimo controllo {report.daysSinceLatest} giorni fa: i dati potrebbero non riflettere la situazione attuale.
              </span>
              <Button asChild size="sm" variant="outline" className="rounded-lg">
                <Link href="/checkups?new=1">Aggiungi visita</Link>
              </Button>
            </div>
          )}
          {!latest && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neon/25 bg-neon/[0.06] px-4 py-3 text-sm shadow-[var(--shadow-card)]">
              <span className="flex items-center gap-2">
                <ScanLine className="size-4 shrink-0 text-neon" />
                <span>
                  Nessuna visita o BIA ancora registrata: puoi comunque usare allenamenti, dieta, skincare e Coach AI fin da subito.
                </span>
              </span>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" className="rounded-lg">
                  <Link href="/checkups?new=1">Prima visita</Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="rounded-lg">
                  <Link href="/bridge">Importa con AI</Link>
                </Button>
              </div>
            </div>
          )}
          <GuidedIntro
            title="Il tuo centro di controllo giornaliero"
            description="Qui vedi subito cosa fare oggi senza perderti tra i grafici. Quando vuoi approfondire, apri le sezioni tecniche con un tocco."
            steps={[
              "Leggi i consigli del Coach qui sotto",
              "Avvia l'allenamento o spunta i pasti",
              "Fai un check-in mentale rapido di 15s",
            ]}
          />
          <DailyCoachCard />
          <div className="grid gap-3.5 lg:grid-cols-2">
            <QuickWorkoutCard />
            <MindDashboardCard />
          </div>
          {experienceMode === "pro" && latest && report && (
            <GlassCard className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-4 sm:gap-3 sm:p-4">
              <div className="surface-inset rounded-xl px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">FFMI</p>
                <p className="mt-0.5 font-display text-lg font-semibold tabular">{formatNumber(report.latestBia?.ffmi ?? latest.ffmi, 2)}</p>
              </div>
              <div className="surface-inset rounded-xl px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">WHtR (Vita/Alt.)</p>
                <p className="mt-0.5 font-display text-lg font-semibold tabular">{formatNumber(latest.waist_to_height, 3)}</p>
              </div>
              <div className="surface-inset rounded-xl px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">TDEE stimato</p>
                <p className="mt-0.5 font-display text-lg font-semibold tabular">
                  {formatNumber(report.energy.tdee, 0)}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">kcal</span>
                </p>
              </div>
              <div className="surface-inset rounded-xl px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Sedute 14gg</p>
                <p className="mt-0.5 font-display text-lg font-semibold tabular">{workouts14d}</p>
              </div>
            </GlassCard>
          )}
          <ExecutionScoreCard hasAnyCheckup={Boolean(latest)} />
          {latest && report && <HeroCard report={report} profile={profile} user={user} />}
        </div>

        {latest && report && (
          <section id="sec-body" aria-labelledby="sec-body-title" className="scroll-mt-24">
            <SectionHeader id="sec-body-title" icon={PersonStanding} title="Il tuo corpo" description="Circonferenze e variazioni degli ultimi mesi, cuore e analisi in un colpo d'occhio." />
            <BodyMapCard />
          </section>
        )}

        <section id="sec-today" aria-labelledby="sec-today-title" className="scroll-mt-24">
          <SectionHeader
            id="sec-today-title"
            icon={Compass}
            title="Il tuo quadro"
            description="Indice di salute, le azioni più utili adesso e cosa c'è in programma oggi."
          />
          <TodayCard />
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <ActivityCard />
            <WeeklySummaryCard />
          </div>
        </section>

        {latest && report && (
          <>
            <section id="sec-kpi" aria-labelledby="sec-kpi-title" className="scroll-mt-24">
              <SectionHeader
                id="sec-kpi-title"
                icon={Gauge}
                title="Indicatori"
                description="Valori dell'ultima misura. Passa sul simbolo ⓘ per la spiegazione di ogni termine."
              />
              <KpiSection report={report} />
            </section>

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
                  <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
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
                <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
                  <HealthStatusCard insights={insights} notes={report.notes} />
                  <RecompositionHistory intervals={report.intervals} />
                </div>
              </section>
            </AdvancedDisclosure>
          </>
        )}
      </div>
    </>
  )
}
