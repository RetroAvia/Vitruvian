"use client"

import { ArrowDownRight, ArrowUpRight, Info, Sparkles } from "lucide-react"
import { useMemo } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { useHealthDays } from "@/features/health/api/health"
import { metricValue } from "@/features/health/engine/health"
import { useCognitiveDailyLoad, useMentalDailyLogs } from "@/features/mental/api/mental"
import { useWorkouts } from "@/features/training/api/training"
import { cn } from "@/lib/utils"

import { analyzeN1Correlations, type N1DailyPoint } from "../engine/n1-correlations"

export function N1CorrelationsCard() {
  const healthQ = useHealthDays(90)
  const mentalQ = useMentalDailyLogs(60)
  const cogQ = useCognitiveDailyLoad(60)
  const workoutsQ = useWorkouts()

  const result = useMemo(() => {
    const map = new Map<string, N1DailyPoint>()
    const get = (d: string) => {
      let row = map.get(d)
      if (!row) {
        row = { date: d }
        map.set(d, row)
      }
      return row
    }

    for (const h of healthQ.data ?? []) {
      const r = get(h.day)
      r.sleep_h = metricValue(h, "sleep_min")
      r.hrv_ms = h.hrv_ms
      r.steps = h.steps
      r.active_kcal = h.active_kcal
    }
    for (const m of mentalQ.data?.rows ?? []) {
      const r = get(m.log_date)
      r.mood = m.mood_score
      r.stress = m.stress_score
      r.energy = m.energy_score
    }
    for (const c of cogQ.data ?? []) {
      const r = get(c.day)
      r.study_min = c.study_minutes
    }
    for (const w of workoutsQ.data ?? []) {
      const r = get(w.workout_date)
      r.training_sets = (r.training_sets ?? 0) + (w.total_sets ?? 0)
    }

    return analyzeN1Correlations([...map.values()])
  }, [healthQ.data, mentalQ.data, cogQ.data, workoutsQ.data])

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Sparkles className="size-4 text-primary" />
            Correlazioni Personali N=1
          </h2>
          <p className="text-xs text-muted-foreground">
            Pearson r &amp; Spearman ρ (lag-0 e lag-1) con soglia rigorosa n ≥ 14 e p ≤ 0,05
          </p>
        </div>
      </div>

      {result.correlations.length === 0 ? (
        <div className="surface-inset space-y-2 rounded-xl p-4 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">Ancora nessuna correlazione statisticamente significativa.</p>
          <p>Il motore evita falsi positivi: promuove solo relazioni con almeno 14 giorni appaiati, |r| ≥ 0,30 e p ≤ 0,05.</p>
          {result.insufficient.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {result.insufficient.map((p) => (
                <span key={`${p.xLabel}-${p.yLabel}-${p.lag}`} className="rounded-full bg-muted px-2.5 py-0.5 text-[10.5px] tabular">
                  {p.xLabel} ↔ {p.yLabel}: {p.n}/{p.needed} gg
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-2.5 md:grid-cols-2">
          {result.correlations.map((c) => {
            const Icon = c.direction === "positive" ? ArrowUpRight : ArrowDownRight
            return (
              <div key={c.id} className="surface-inset rounded-xl p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold">
                    <Icon className={cn("size-3.5", c.direction === "positive" ? "text-gain" : "text-warn")} />
                    {c.xLabel} ↔ {c.yLabel}
                    {c.lag === 1 && <span className="text-[10px] font-normal text-muted-foreground">(+1g)</span>}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-semibold tabular",
                      c.confidence === "high" ? "bg-gain/15 text-gain" : "bg-neon/15 text-neon",
                    )}
                  >
                    r={c.pearsonR.toFixed(2)} · n={c.n}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{c.summary}</p>
              </div>
            )
          })}
        </div>
      )}

      <p className="mt-3 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
        <Info className="size-3 shrink-0" />
        {result.disclaimer}
      </p>
    </GlassCard>
  )
}
