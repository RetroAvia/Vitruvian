"use client"

import dynamic from "next/dynamic"
import { Activity, Gauge, Layers, Ruler, ScanLine, TriangleAlert } from "lucide-react"
import { useMemo } from "react"
import Link from "next/link"

import { filterByRange } from "@/components/charts/chart-utils"
import { TimeRangeControl } from "@/components/charts/time-range-control"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"
import { SectionHeader } from "@/components/shared/section-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { METRICS } from "@/features/biometrics/engine/metrics"
import { segmentByProtocol } from "@/features/biometrics/engine/segments"
import { useBiometricReport } from "@/features/biometrics/hooks/use-biometric-report"
import { useUiStore } from "@/stores/ui-store"

import { SegmentsTable } from "./segments-table"

// Grafici caricati su richiesta: Recharts non pesa sul primo caricamento
const CircumferenceChart = dynamic(() => import("./circumference-chart").then((m) => m.CircumferenceChart), { ssr: false, loading: () => <Skeleton className="h-[420px] rounded-2xl" /> })
const MetricSparklineCard = dynamic(() => import("./metric-sparkline-card").then((m) => m.MetricSparklineCard), { ssr: false, loading: () => <Skeleton className="h-40 rounded-2xl" /> })
const RecompositionMap = dynamic(() => import("./recomposition-map").then((m) => m.RecompositionMap), { ssr: false, loading: () => <Skeleton className="h-[380px] rounded-2xl" /> })
const N1CorrelationsCard = dynamic(() => import("./n1-correlations-card").then((m) => m.N1CorrelationsCard), { ssr: false, loading: () => <Skeleton className="h-44 rounded-2xl" /> })

export function TrendsView() {
  const { report, isPending, error } = useBiometricReport()
  const range = useUiStore((s) => s.timeRange)
  const rows = useMemo(() => (report ? filterByRange(report.chronological, range) : []), [report, range])
  const filteredIds = useMemo(() => new Set(rows.map((r) => r.id)), [rows])
  const filteredSegments = useMemo(() => (range === "all" ? (report?.segments ?? []) : segmentByProtocol(rows)), [range, report?.segments, rows])
  const filteredIntervals = useMemo(
    () => (report?.intervals ?? []).filter((iv) => filteredIds.has(iv.to.id) && (!iv.from || filteredIds.has(iv.from.id))),
    [report?.intervals, filteredIds],
  )

  const header = (
    <PageHeader
      icon={Activity}
      title="Trend"
      description="Circonferenze, indici e ricomposizione nel tempo. Le linee dei valori BIA si interrompono al cambio di strumento perché i valori non sono confrontabili."
      actions={<TimeRangeControl />}
    />
  )

  if (isPending) {
    return (
      <>
        {header}
        <Skeleton className="h-96 rounded-2xl" />
      </>
    )
  }
  if (error || !report) {
    return (
      <>
        {header}
        <EmptyState icon={TriangleAlert} title="Impossibile caricare i dati" description={error?.message} />
      </>
    )
  }
  if (report.chronological.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={Activity}
          title="Nessuna visita registrata"
          description="Inserisci le prime visite per vedere grafici delle circonferenze, indici BIA e ricomposizione nel tempo."
          action={
            <Button asChild className="rounded-xl">
              <Link href="/checkups?new=1">Aggiungi la prima visita</Link>
            </Button>
          }
        />
      </>
    )
  }

  return (
    <>
      {header}
      <div className="space-y-10">
        <section aria-labelledby="t-circ">
          <SectionHeader id="t-circ" icon={Ruler} title="Circonferenze" description="Misure indipendenti dallo strumento BIA: confrontabili su tutto lo storico." />
          <CircumferenceChart checkups={report.chronological} />
        </section>

        <section id="ricomposizione" aria-labelledby="t-recomp" className="scroll-mt-24">
          <SectionHeader id="t-recomp" icon={ScanLine} title="Ricomposizione" description="Come si sono mosse insieme massa grassa e massa magra a ogni intervallo." />
          <RecompositionMap last={filteredIntervals.at(-1) ?? report.lastRecomp} intervals={filteredIntervals} segments={filteredSegments} />
        </section>

        <section aria-labelledby="t-index">
          <SectionHeader id="t-index" icon={Gauge} title="Indici" description="Una metrica per grafico, ciascuna sulla sua scala." />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <MetricSparklineCard
            metric={METRICS.fat_pct}
            checkups={rows}
            segments={filteredSegments}
            color="var(--series-2)"
          />
          <MetricSparklineCard
            metric={METRICS.ffm}
            checkups={rows}
            segments={filteredSegments}
            color="var(--series-1)"
          />
          <MetricSparklineCard
            metric={METRICS.ffmi}
            checkups={rows}
            segments={filteredSegments}
            color="var(--series-3)"
            note="FFMI = massa magra / altezza²"
          />
          <MetricSparklineCard
            metric={METRICS.whtr}
            checkups={rows}
            segments={filteredSegments}
            color="var(--series-1)"
            band={{ from: 0.4, to: 0.5, label: "Area verde: range salutare 0,40–0,50" }}
            step={0.01}
          />
          <MetricSparklineCard metric={METRICS.bmr} checkups={rows} segments={filteredSegments} color="var(--series-5)" step={50} />
          <MetricSparklineCard metric={METRICS.visceral} checkups={rows} segments={filteredSegments} color="var(--series-4)" />
          </div>
        </section>

        <section id="correlazioni" aria-labelledby="t-n1" className="scroll-mt-24">
          <N1CorrelationsCard />
        </section>

        <section aria-labelledby="t-seg">
          <SectionHeader id="t-seg" icon={Layers} title="Bilancio per strumento" description="Prima e ultima visita di ogni strumento BIA: qui i confronti sono sempre validi." />
          <SegmentsTable segments={filteredSegments} />
        </section>
      </div>
    </>
  )
}
