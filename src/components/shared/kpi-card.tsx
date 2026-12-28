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

const ACCENT_ICON: Record<Accent, string> = {
  neon: "text-neon bg-neon/10",
  gain: "text-gain bg-gain/10",
  warn: "text-warn bg-warn/10",
  bia: "text-bia bg-bia/10",
  danger: "text-danger bg-danger/10",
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
  const iconStyle = ACCENT_ICON[accent]
  const shown = useCountUp(value)

  return (
    <GlassCard accent={accent} className={cn("hover-lift flex min-h-[128px] flex-col justify-between p-4 sm:min-h-[144px] sm:p-5", className)}>
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <p className="flex min-w-0 items-center gap-1 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground sm:gap-1.5">
          <span className="truncate">{label}</span>
          {info && <InfoTip term={info} />}
        </p>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl", iconStyle)}>
          <Icon className="size-4" strokeWidth={2} />
        </span>
      </div>
      <div className="mt-3">
        <p className="font-display text-[26px] font-semibold leading-none tabular tracking-tight sm:text-[32px]">
          <span className="sr-only">{formatNumber(value, digits)}</span>
          <span aria-hidden>{formatNumber(shown, digits)}</span>
          {unit && <span className="ml-1 text-sm font-medium text-muted-foreground sm:text-base">{unit}</span>}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:gap-2">
          <DeltaPill value={delta} digits={deltaDigits ?? digits} polarity={polarity} />
          {caption && <span className="truncate text-[11.5px] text-muted-foreground">{caption}</span>}
        </div>
      </div>
    </GlassCard>
  )
}
