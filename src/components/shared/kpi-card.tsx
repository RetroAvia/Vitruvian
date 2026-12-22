"use client"

import type { LucideIcon } from "lucide-react"

import type { GlossaryKey } from "@/config/glossary"

import { formatNumber } from "@/lib/format"
import { useCountUp } from "@/lib/use-count-up"
import { cn } from "@/lib/utils"

import { DeltaPill, type Polarity } from "./delta-pill"
import { GlassCard } from "./glass-card"
import { InfoTip } from "./info-tip"

export type Accent = "neon" | "gain" | "warn" | "bia" | "danger"

const ACCENT_CLASSES: Record<Accent, { icon: string; glow: string; radial: string }> = {
  neon: { icon: "text-neon bg-neon/12 ring-neon/30", glow: "bg-neon/25", radial: "[background:radial-gradient(circle_at_top_right,color-mix(in_oklab,var(--neon)_14%,transparent),transparent_68%)]" },
  gain: { icon: "text-gain bg-gain/12 ring-gain/30", glow: "bg-gain/25", radial: "[background:radial-gradient(circle_at_top_right,color-mix(in_oklab,var(--gain)_14%,transparent),transparent_68%)]" },
  warn: { icon: "text-warn bg-warn/12 ring-warn/30", glow: "bg-warn/25", radial: "[background:radial-gradient(circle_at_top_right,color-mix(in_oklab,var(--warn)_14%,transparent),transparent_68%)]" },
  bia: { icon: "text-bia bg-bia/12 ring-bia/30", glow: "bg-bia/25", radial: "[background:radial-gradient(circle_at_top_right,color-mix(in_oklab,var(--bia)_14%,transparent),transparent_68%)]" },
  danger: { icon: "text-danger bg-danger/12 ring-danger/30", glow: "bg-danger/25", radial: "[background:radial-gradient(circle_at_top_right,color-mix(in_oklab,var(--danger)_14%,transparent),transparent_68%)]" },
}

interface KpiCardProps {
  label: string
  value: number | null | undefined
  unit?: string
  digits?: number
  icon: LucideIcon
  accent?: Accent
  delta?: number | null
  deltaDigits?: number
  polarity?: Polarity
  /** Testo sotto il delta (es. "vs visita precedente") */
  caption?: string
  info?: GlossaryKey
  className?: string
}

export function KpiCard({
  label,
  value,
  unit,
  digits = 1,
  icon: Icon,
  accent = "neon",
  delta,
  deltaDigits,
  polarity = "neutral",
  caption,
  info,
  className,
}: KpiCardProps) {
  const a = ACCENT_CLASSES[accent]
  const shown = useCountUp(value)

  return (
    <GlassCard accent={accent} className={cn("hover-lift group relative overflow-hidden p-3.5 sm:p-5", className)}>
      <div aria-hidden className={cn("pointer-events-none absolute inset-0 opacity-75 transition-opacity group-hover:opacity-100", a.radial)} />
      <div
        aria-hidden
        className={cn(
          "absolute -right-10 -top-10 hidden size-32 rounded-full opacity-35 blur-3xl transition-opacity group-hover:opacity-65 sm:block",
          a.glow,
        )}
      />
      <div className="relative flex items-center justify-between gap-2 sm:gap-3">
        <p className="flex min-w-0 items-center gap-1 text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground sm:gap-1.5 sm:text-[11px] sm:tracking-[0.14em]">
          <span className="truncate">{label}</span>
          {info && <InfoTip term={info} />}
        </p>
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-xl ring-1 ring-inset sm:size-8", a.icon)}>
          <Icon className="size-3.5 sm:size-4" />
        </span>
      </div>
      <p className="relative mt-2.5 font-display text-2xl font-semibold tabular tracking-tight sm:mt-4 sm:text-3xl">
        <span className="sr-only">{formatNumber(value, digits)}</span>
        <span aria-hidden>{formatNumber(shown, digits)}</span>
        {unit && <span className="ml-1 text-sm font-medium text-muted-foreground sm:text-base">{unit}</span>}
      </p>
      <div className="relative mt-1.5 flex flex-wrap items-center gap-1.5 sm:mt-2 sm:gap-2">
        <DeltaPill value={delta} digits={deltaDigits ?? digits} polarity={polarity} />
        {caption && <span className="truncate text-[11px] text-muted-foreground sm:text-xs">{caption}</span>}
      </div>
    </GlassCard>
  )
}
