"use client"

import { Flame, TrendingDown, TrendingUp } from "lucide-react"

import { GlassCard } from "@/components/shared/glass-card"
import { formatNumber } from "@/lib/format"
import { cn } from "@/lib/utils"

import type { AdaptiveTdeeResult } from "../engine/adaptive-tdee"

const CONF_META = {
  high: { label: "Alta", cls: "bg-gain/15 text-gain border-gain/30" },
  medium: { label: "Media", cls: "bg-neon/15 text-neon border-neon/30" },
  low: { label: "Bassa", cls: "bg-warn/15 text-warn border-warn/30" },
} as const

export function AdaptiveTdeeCard({ result }: { result: AdaptiveTdeeResult }) {
  const conf = CONF_META[result.confidence]
  const TrendIcon =
    result.weeklyRateKg !== null && result.weeklyRateKg < -0.08
      ? TrendingDown
      : result.weeklyRateKg !== null && result.weeklyRateKg > 0.08
        ? TrendingUp
        : Flame

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <TrendIcon className="size-3.5 text-primary" />
            TDEE Reale Adattivo &amp; Trend EMA
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{result.explanation}</p>
        </div>
        <span className={cn("rounded-full border px-2 py-0.5 text-[10.5px] font-semibold", conf.cls)}>
          Confidenza {conf.label}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="surface-inset rounded-xl px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">TDEE reale</p>
          <p className="mt-0.5 font-display text-lg font-semibold tabular">
            {result.estimatedTdee !== null ? (
              <>
                {formatNumber(result.estimatedTdee, 0)}
                <span className="ml-1 text-[11px] font-normal text-muted-foreground">kcal</span>
              </>
            ) : (
              "—"
            )}
          </p>
        </div>

        <div className="surface-inset rounded-xl px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">vs Formula</p>
          <p
            className={cn(
              "mt-0.5 font-display text-lg font-semibold tabular",
              result.deltaVsFormula === null
                ? ""
                : Math.abs(result.deltaVsFormula) <= 100
                  ? "text-gain"
                  : "text-warn",
            )}
          >
            {result.deltaVsFormula !== null
              ? `${result.deltaVsFormula > 0 ? "+" : ""}${formatNumber(result.deltaVsFormula, 0)}`
              : "—"}
          </p>
        </div>

        <div className="surface-inset rounded-xl px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Peso Trend EMA</p>
          <p className="mt-0.5 font-display text-lg font-semibold tabular">
            {result.latestTrendKg !== null ? `${formatNumber(result.latestTrendKg, 1)} kg` : "—"}
          </p>
        </div>

        <div className="surface-inset rounded-xl px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Ritmo sett.</p>
          <p className="mt-0.5 font-display text-lg font-semibold tabular">
            {result.weeklyRateKg !== null
              ? `${result.weeklyRateKg > 0 ? "+" : ""}${formatNumber(result.weeklyRateKg, 2)} kg`
              : "—"}
          </p>
        </div>
      </div>
    </GlassCard>
  )
}
