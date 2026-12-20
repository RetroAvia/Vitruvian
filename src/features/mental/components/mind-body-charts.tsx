"use client"

import { Activity, AlertTriangle, Brain, BookOpen, TrendingUp } from "lucide-react"
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { GlassCard } from "@/components/shared/glass-card"
import type { HealthDay } from "@/features/health/engine/health"

import type { CognitiveDailyLoad, MentalDailyLog } from "../api/mental"
import type { CorrelationInsight } from "../engine/correlations"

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
  const healthByDay = new Map(healthDays.map((h) => [h.day, h]))
  const cogByDay = new Map(cognitiveLoads.map((c) => [c.day, c]))

  const chartData = [...mentalLogs]
    .sort((a, b) => a.log_date.localeCompare(b.log_date))
    .slice(-21)
    .map((l) => {
      const h = healthByDay.get(l.log_date)
      const c = cogByDay.get(l.log_date)
      return {
        date: l.log_date.slice(5),
        umore: l.mood_score,
        rimuginio: l.rumination_score,
        sonno: h?.sleep_min != null ? Number((h.sleep_min / 60).toFixed(1)) : null,
        studioOre: c ? Number((c.study_minutes / 60).toFixed(1)) : null,
      }
    })

  const latestCog = cognitiveLoads[0]

  return (
    <div className="space-y-4">
      {latestCog && (
        <GlassCard className="flex flex-wrap items-center justify-between gap-3 border-cyan-500/20 bg-cyan-500/[0.04] p-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="size-4 text-cyan-400" />
            <div>
              <p className="text-xs font-semibold text-foreground">
                Carico cognitivo da ArachnoForge ({latestCog.day})
              </p>
              <p className="text-[11px] text-muted-foreground">
                {Math.round(latestCog.study_minutes)} min studiati · {latestCog.study_sessions} sessioni
                {latestCog.next_exam_label
                  ? ` · Esame: ${latestCog.next_exam_label} (fra ${latestCog.next_exam_days ?? "?"} gg)`
                  : ""}
              </p>
            </div>
          </div>
          {latestCog.recovery_day_active && (
            <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
              Recovery Day attivo
            </span>
          )}
        </GlassCard>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard className="space-y-3">
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-primary" />
            <h3 className="font-display text-sm font-semibold">Corpo vs Mente (ultimi 21 giorni)</h3>
          </div>
          {chartData.length < 2 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              Registra almeno 2 check-in giornalieri per vedere i trend incrociati sonno / umore / rimuginio.
            </p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="date" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                  <YAxis yAxisId="left" domain={[0, 5]} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 10]} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#141110",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line yAxisId="left" type="monotone" dataKey="umore" name="Umore (1-5)" stroke="#34d399" strokeWidth={2} connectNulls />
                  <Line yAxisId="left" type="monotone" dataKey="rimuginio" name="Rimuginio (1-5)" stroke="#f59e0b" strokeWidth={2} connectNulls />
                  <Line yAxisId="right" type="monotone" dataKey="sonno" name="Sonno (h)" stroke="#22d3ee" strokeWidth={2} strokeDasharray="4 4" connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </GlassCard>

        <GlassCard className="space-y-3">
          <div className="flex items-center gap-2">
            <Brain className="size-4 text-amber-400" />
            <h3 className="font-display text-sm font-semibold">Correlazioni Rilevate</h3>
          </div>
          {insights.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              Man mano che accumuli giorni di check-in, sonno e allenamenti, qui appariranno pattern statistici reali (minimo 4 giorni comparabili).
            </p>
          ) : (
            <div className="space-y-2.5">
              {insights.map((ins) => (
                <div
                  key={ins.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-border/60 bg-background/40 p-3"
                >
                  <div className="flex items-start gap-2.5">
                    {ins.direction === "warning" ? (
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" />
                    ) : (
                      <TrendingUp className="mt-0.5 size-4 shrink-0 text-emerald-400" />
                    )}
                    <div>
                      <p className="text-xs font-semibold text-foreground">{ins.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{ins.detail}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-border bg-background/80 px-2 py-0.5 font-mono text-[11px] text-foreground">
                    {ins.deltaLabel}
                  </span>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  )
}
