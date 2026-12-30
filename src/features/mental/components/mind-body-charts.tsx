"use client"

import { Activity, AlertTriangle, BookOpen, Brain, CalendarClock, TrendingUp } from "lucide-react"
import { useMemo, useState } from "react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { ChartCard, LegendItem, Segmented } from "@/components/charts/chart-card"
import { ChartTooltip } from "@/components/charts/chart-tooltip"
import { GlassCard } from "@/components/shared/glass-card"
import type { HealthDay } from "@/features/health/engine/health"
import { formatDate, relativeDay, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"

import type { CognitiveDailyLoad, MentalDailyLog } from "../api/mental"
import type { CorrelationInsight } from "../engine/correlations"

type ChartView = "mood_sleep" | "stress_clarity" | "study_energy"

export function MindBodyCharts({
  mentalLogs,
  healthDays,
  cognitiveLoads,
  insights,
}: {
  mentalLogs: MentalDailyLog[]
  healthDays: HealthDay[]
  cognitiveLoads: CognitiveDailyLoad[]
  insights: CorrelationInsight[]
}) {
  const [view, setView] = useState<ChartView>("mood_sleep")
  const today = todayISO()

  const chartData = useMemo(() => {
    const mentalByDay = new Map(mentalLogs.map((m) => [m.log_date, m]))
    const healthByDay = new Map(healthDays.map((h) => [h.day, h]))
    const cogByDay = new Map(cognitiveLoads.map((c) => [c.day, c]))

    const allDates = [...new Set([...mentalByDay.keys(), ...healthByDay.keys(), ...cogByDay.keys()])]
      .sort((a, b) => a.localeCompare(b))
      .slice(-21)

    return allDates.map((day) => {
      const m = mentalByDay.get(day)
      const h = healthByDay.get(day)
      const c = cogByDay.get(day)
      return {
        fullDate: day,
        date: day.slice(5).replace("-", "/"),
        umore: m?.mood_score ?? null,
        rimuginio: m?.rumination_score ?? null,
        ansia: m?.anxiety_score ?? null,
        stress: m?.stress_score ?? null,
        lucidita: m?.mental_clarity ?? null,
        energia: m?.energy_score ?? null,
        sonno: h?.sleep_min != null ? Number((h.sleep_min / 60).toFixed(1)) : null,
        studioOre: c ? Number((c.study_minutes / 60).toFixed(1)) : null,
      }
    })
  }, [mentalLogs, healthDays, cognitiveLoads])

  const latestCog = cognitiveLoads[0] ?? null
  const isCogToday = latestCog?.day === today
  const studyPct =
    latestCog?.study_target_minutes && latestCog.study_target_minutes > 0
      ? Math.min(100, Math.round((latestCog.study_minutes / latestCog.study_target_minutes) * 100))
      : null

  const hasEnoughPoints = useMemo(() => {
    if (view === "mood_sleep") return chartData.filter((d) => d.umore !== null || d.sonno !== null || d.rimuginio !== null).length >= 2
    if (view === "stress_clarity") return chartData.filter((d) => d.ansia !== null || d.stress !== null || d.lucidita !== null).length >= 2
    return chartData.filter((d) => d.energia !== null || d.studioOre !== null).length >= 2
  }, [chartData, view])

  const comparableDays = useMemo(() => {
    const healthDaysSet = new Set(healthDays.filter((h) => h.sleep_min != null).map((h) => h.day))
    return mentalLogs.filter((l) => healthDaysSet.has(l.log_date)).length
  }, [mentalLogs, healthDays])

  const legend =
    view === "mood_sleep" ? (
      <>
        <LegendItem color="var(--gain)" label="Umore (1–5)" />
        <LegendItem color="var(--warn)" label="Rimuginio (1–5)" />
        <LegendItem color="var(--neon)" label="Sonno (h)" dashed />
      </>
    ) : view === "stress_clarity" ? (
      <>
        <LegendItem color="var(--danger)" label="Ansia (1–5)" />
        <LegendItem color="var(--warn)" label="Stress (1–5)" />
        <LegendItem color="var(--bia)" label="Lucidità (1–5)" dashed />
      </>
    ) : (
      <>
        <LegendItem color="var(--gain)" label="Energia mentale (1–5)" />
        <LegendItem color="var(--neon)" label="Studio (h)" dashed />
      </>
    )

  return (
    <div className="space-y-4">
      {/* ArachnoForge Cognitive Load Banner */}
      {latestCog && (
        <GlassCard accent="neon" className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-neon/15 text-neon ring-1 ring-inset ring-neon/25">
                <BookOpen className="size-4" />
              </span>
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">Carico cognitivo · ArachnoForge</p>
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium",
                      isCogToday ? "border-gain/35 bg-gain/10 text-gain" : "border-border/70 bg-background/50 text-muted-foreground",
                    )}
                  >
                    {isCogToday ? "Oggi" : `Ultimo dato: ${relativeDay(latestCog.day)}`}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {Math.round(latestCog.study_minutes)} min studiati · {latestCog.study_sessions} session{latestCog.study_sessions === 1 ? "e" : "i"}
                  {latestCog.study_target_minutes ? ` · Target ${latestCog.study_target_minutes} min` : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {latestCog.next_exam_label && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-bia/35 bg-bia/10 px-2.5 py-1 text-[11px] font-medium text-bia">
                  <CalendarClock className="size-3.5" />
                  {latestCog.next_exam_label}
                  {latestCog.next_exam_days != null ? ` · ${latestCog.next_exam_days} gg` : ""}
                </span>
              )}
              {latestCog.recovery_day_active && (
                <span className="rounded-full border border-warn/40 bg-warn/15 px-2.5 py-1 text-[11px] font-semibold text-warn">
                  Recovery Day attivo
                </span>
              )}
            </div>
          </div>

          {studyPct !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Avanzamento target giornaliero</span>
                <span className="font-mono font-semibold tabular text-foreground">{studyPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-neon transition-all duration-500" style={{ width: `${studyPct}%` }} />
              </div>
            </div>
          )}
        </GlassCard>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Theme-safe ChartCard */}
        <ChartCard
          title="Trend Corpo & Mente (21 giorni)"
          description="Timeline unificata di check-in mentale, sonno (Apple Salute) e ore di studio."
          legend={legend}
          actions={
            <Segmented<ChartView>
              label="Vista grafico corpo e mente"
              value={view}
              onChange={setView}
              options={[
                { value: "mood_sleep", label: "Sonno" },
                { value: "stress_clarity", label: "Stress" },
                { value: "study_energy", label: "Studio" },
              ]}
            />
          }
        >
          {!hasEnoughPoints ? (
            <div className="surface-inset flex h-60 flex-col items-center justify-center rounded-xl px-4 text-center">
              <Activity className="mb-2 size-6 text-muted-foreground/60" />
              <p className="text-xs font-medium text-foreground/85">Dati insufficienti per questa vista</p>
              <p className="mt-1 max-w-xs text-[11px] text-muted-foreground">
                Registra almeno 2 giornate di check-in, sonno o studio per visualizzare le curve incrociate.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="left" domain={[0, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickLine={false} axisLine={false} />
                  {(view === "mood_sleep" || view === "study_energy") && (
                    <YAxis yAxisId="right" orientation="right" domain={[0, 10]} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickLine={false} axisLine={false} />
                  )}
                  <Tooltip
                    content={({ active, payload }) => {
                      const row = payload?.[0]?.payload as (typeof chartData)[number] | undefined
                      if (!active || !row) return null
                      const items =
                        view === "mood_sleep"
                          ? [
                              { label: "Umore", value: row.umore, unit: "/5", digits: 0, color: "var(--gain)" },
                              { label: "Rimuginio", value: row.rimuginio, unit: "/5", digits: 0, color: "var(--warn)" },
                              { label: "Sonno", value: row.sonno, unit: "h", digits: 1, color: "var(--neon)" },
                            ]
                          : view === "stress_clarity"
                            ? [
                                { label: "Ansia", value: row.ansia, unit: "/5", digits: 0, color: "var(--danger)" },
                                { label: "Stress", value: row.stress, unit: "/5", digits: 0, color: "var(--warn)" },
                                { label: "Lucidità", value: row.lucidita, unit: "/5", digits: 0, color: "var(--bia)" },
                              ]
                            : [
                                { label: "Energia", value: row.energia, unit: "/5", digits: 0, color: "var(--gain)" },
                                { label: "Studio", value: row.studioOre, unit: "h", digits: 1, color: "var(--neon)" },
                              ]
                      return <ChartTooltip active={active} date={row.fullDate} items={items} />
                    }}
                  />
                  {view === "mood_sleep" && (
                    <>
                      <Line yAxisId="left" type="monotone" dataKey="umore" stroke="var(--gain)" strokeWidth={2.25} dot={{ r: 2.5 }} activeDot={{ r: 5 }} connectNulls />
                      <Line yAxisId="left" type="monotone" dataKey="rimuginio" stroke="var(--warn)" strokeWidth={2.25} dot={{ r: 2.5 }} activeDot={{ r: 5 }} connectNulls />
                      <Line yAxisId="right" type="monotone" dataKey="sonno" stroke="var(--neon)" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 2 }} connectNulls />
                    </>
                  )}
                  {view === "stress_clarity" && (
                    <>
                      <Line yAxisId="left" type="monotone" dataKey="ansia" stroke="var(--danger)" strokeWidth={2.25} dot={{ r: 2.5 }} activeDot={{ r: 5 }} connectNulls />
                      <Line yAxisId="left" type="monotone" dataKey="stress" stroke="var(--warn)" strokeWidth={2.25} dot={{ r: 2.5 }} activeDot={{ r: 5 }} connectNulls />
                      <Line yAxisId="left" type="monotone" dataKey="lucidita" stroke="var(--bia)" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 2 }} connectNulls />
                    </>
                  )}
                  {view === "study_energy" && (
                    <>
                      <Line yAxisId="left" type="monotone" dataKey="energia" stroke="var(--gain)" strokeWidth={2.25} dot={{ r: 2.5 }} activeDot={{ r: 5 }} connectNulls />
                      <Line yAxisId="right" type="monotone" dataKey="studioOre" stroke="var(--neon)" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 2 }} connectNulls />
                    </>
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        {/* Statistical Correlations */}
        <GlassCard accent="bia" className="flex flex-col space-y-4 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-bia/15 text-bia ring-1 ring-inset ring-bia/25">
                <Brain className="size-4" />
              </span>
              <div>
                <h3 className="font-display text-sm font-semibold">Correlazioni Personali</h3>
                <p className="text-[11px] text-muted-foreground">Pattern reali estratti dai tuoi dati (soglia anti-rumore).</p>
              </div>
            </div>
            {insights.length > 0 && (
              <span className="rounded-full border border-bia/30 bg-bia/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-bia">
                {insights.length}
              </span>
            )}
          </div>

          {insights.length === 0 ? (
            <div className="surface-inset flex flex-1 flex-col justify-center space-y-3 rounded-2xl p-4">
              <p className="text-xs font-semibold text-foreground">Raccolta dati in corso</p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                Quando avrai almeno 4 giornate comparabili tra check-in, sonno, caffeina o sessioni di respiro, qui appariranno i pattern statistici personali.
              </p>
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-muted-foreground">Giorni comparabili (mente + sonno)</span>
                  <span className="font-mono font-semibold tabular text-foreground">{Math.min(4, comparableDays)}/4</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-bia transition-all duration-500" style={{ width: `${Math.min(100, (comparableDays / 4) * 100)}%` }} />
                </div>
              </div>
              {mentalLogs.length > 0 && (
                <p className="text-[10.5px] text-muted-foreground">
                  Ultimo check-in registrato: {formatDate(mentalLogs[0].log_date, "medium")}.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {insights.map((ins) => {
                const isWarn = ins.direction === "warning"
                const isPos = ins.direction === "positive"
                return (
                  <div
                    key={ins.id}
                    className={cn(
                      "surface-inset relative flex items-start justify-between gap-3 overflow-hidden rounded-2xl border-l-2 p-3.5",
                      isWarn ? "border-l-warn" : isPos ? "border-l-gain" : "border-l-neon",
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      {isWarn ? (
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
                      ) : (
                        <TrendingUp className={cn("mt-0.5 size-4 shrink-0", isPos ? "text-gain" : "text-neon")} />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground">{ins.title}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{ins.detail}</p>
                        <p className="mt-1 font-mono text-[10px] text-muted-foreground/80">Campione: n={ins.sampleSize}</p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular",
                        isWarn
                          ? "border-warn/35 bg-warn/12 text-warn"
                          : isPos
                            ? "border-gain/35 bg-gain/12 text-gain"
                            : "border-border bg-background/60 text-foreground",
                      )}
                    >
                      {ins.deltaLabel}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  )
}
