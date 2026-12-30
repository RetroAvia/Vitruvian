"use client"

import { Activity, ArrowRight } from "lucide-react"
import Link from "next/link"
import { useMemo } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { formatNumber } from "@/lib/format"
import { cn } from "@/lib/utils"

import { MUSCLES } from "../engine/catalog"
import { sortMusclesByFatigue, type MuscleRecoveryMap } from "../engine/muscle-fatigue"

export function MuscleRecoveryCard({ recovery, compact = false }: { recovery: MuscleRecoveryMap; compact?: boolean }) {
  const sorted = useMemo(() => sortMusclesByFatigue(recovery), [recovery])
  const readyCount = sorted.filter((m) => m.recoveryPct >= 80).length
  const fatiguedCount = sorted.filter((m) => m.recoveryPct < 55).length
  const shown = compact ? sorted.slice(0, 6) : sorted

  if (compact) {
    return (
      <GlassCard className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-neon" />
            <h3 className="text-sm font-semibold">Recupero muscolare</h3>
          </div>
          <div className="flex items-center gap-2 text-[11px] tabular">
            <span className="rounded-full bg-gain/15 px-2 py-0.5 font-medium text-gain">{readyCount} pronti</span>
            {fatiguedCount > 0 && <span className="rounded-full bg-warn/15 px-2 py-0.5 font-medium text-warn">{fatiguedCount} affaticati</span>}
            <Link href="/body" className="inline-flex items-center gap-1 font-medium text-neon hover:underline">
              Mappa <ArrowRight className="size-3" />
            </Link>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {shown.map((item) => {
            const barCls =
              item.recoveryPct >= 80 ? "bg-gain" : item.recoveryPct >= 55 ? "bg-neon" : item.recoveryPct >= 30 ? "bg-warn" : "bg-danger"
            const txtCls =
              item.recoveryPct >= 80 ? "text-gain" : item.recoveryPct >= 55 ? "text-neon" : item.recoveryPct >= 30 ? "text-warn" : "text-danger"
            return (
              <div key={item.muscle} className="surface-inset rounded-xl px-2.5 py-2">
                <div className="flex items-baseline justify-between gap-1">
                  <span className="truncate text-[11px] font-medium text-foreground">{MUSCLES[item.muscle]}</span>
                  <span className={cn("shrink-0 text-[11px] font-semibold tabular", txtCls)}>{item.recoveryPct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className={cn("h-full rounded-full transition-[width] duration-500", barCls)} style={{ width: `${Math.max(4, item.recoveryPct)}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      </GlassCard>
    )
  }

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Activity className="size-4 text-neon" /> Stato recupero per muscolo
          </h3>
          <p className="text-xs text-muted-foreground">Stima da serie allenanti (7 gg), RPE, scarichi e sonno/HRV.</p>
        </div>
        <div className="flex items-center gap-2 text-xs tabular">
          <span className="rounded-full bg-gain/15 px-2.5 py-0.5 font-medium text-gain">{readyCount} pronti</span>
          {fatiguedCount > 0 && <span className="rounded-full bg-warn/15 px-2.5 py-0.5 font-medium text-warn">{fatiguedCount} in recupero</span>}
          <Link href="/body" className="inline-flex items-center gap-1 font-medium text-neon hover:underline">
            Mappa corporea <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((item) => {
          const barCls =
            item.recoveryPct >= 80 ? "bg-gain" : item.recoveryPct >= 55 ? "bg-neon" : item.recoveryPct >= 30 ? "bg-warn" : "bg-danger"
          const txtCls =
            item.recoveryPct >= 80 ? "text-gain" : item.recoveryPct >= 55 ? "text-neon" : item.recoveryPct >= 30 ? "text-warn" : "text-danger"
          return (
            <div key={item.muscle} className="surface-inset rounded-xl p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-xs font-semibold">{MUSCLES[item.muscle]}</span>
                <span className={cn("text-sm font-semibold tabular", txtCls)}>{item.recoveryPct}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className={cn("h-full rounded-full transition-[width] duration-500", barCls)} style={{ width: `${Math.max(4, item.recoveryPct)}%` }} />
              </div>
              <p className="mt-1.5 text-[10.5px] text-muted-foreground tabular">
                {item.recentSets72h > 0 ? `${formatNumber(item.recentSets72h, 1)} serie (72h)` : item.recentSets7d > 0 ? `${formatNumber(item.recentSets7d, 1)} serie (7g)` : "Riposato"}
                {item.estimatedReadyHours > 0 ? ` · ~${item.estimatedReadyHours}h` : " · pronto"}
              </p>
            </div>
          )
        })}
      </div>
    </GlassCard>
  )
}
