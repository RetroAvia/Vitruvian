"use client"

import { useId } from "react"

import { formatNumber } from "@/lib/format"
import { useCountUp } from "@/lib/use-count-up"
import { cn } from "@/lib/utils"

/** Anello di punteggio 0–100 con riempimento e numero animati. */
export function ScoreRing({
  score,
  size = 120,
  stroke = 10,
  label,
  tone = "auto",
  valueClassName,
  className,
}: {
  score: number | null
  size?: number
  stroke?: number
  label?: string
  tone?: "auto" | "gain" | "neon" | "warn" | "danger"
  valueClassName?: string
  className?: string
}) {
  const gid = useId().replace(/:/g, "")
  const gradId = `score-ring-${gid}`
  const animated = useCountUp(score)
  const r = (size - stroke) / 2
  const outerR = Math.max(0, size / 2 - 1)
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(100, animated ?? 0))
  const autoColor = score === null ? "var(--muted-foreground)" : score >= 75 ? "var(--gain)" : score >= 50 ? "var(--warn)" : "var(--danger)"
  const color = tone === "auto" ? autoColor : `var(--${tone})`
  const valueSize = valueClassName ?? (size <= 68 ? "text-lg" : size <= 96 ? "text-2xl" : "text-3xl")
  const ariaLabel = score === null ? `${label ?? "Punteggio"}: non disponibile` : `${label ?? "Punteggio"}: ${Math.round(score)} su 100`

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className={cn("relative grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} />
            <stop offset="100%" stopColor="var(--neon)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={outerR} fill="none" stroke="var(--border)" strokeWidth="1" opacity="0.65" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={Math.max(0, r - stroke * 0.85)}
          fill="none"
          stroke="var(--foreground)"
          strokeWidth="1"
          strokeDasharray="1.5 6.5"
          opacity="0.16"
        />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={stroke} opacity="0.8" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out dark:[filter:drop-shadow(0_0_8px_color-mix(in_oklab,currentColor_38%,transparent))]"
          style={{ color }}
        />
      </svg>
      <div aria-hidden="true" className="relative text-center">
        <p className={cn("font-display font-semibold leading-none tabular", valueSize)}>
          {score === null ? "—" : formatNumber(animated, 0)}
        </p>
        {label && <p className="mt-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>}
      </div>
    </div>
  )
}
