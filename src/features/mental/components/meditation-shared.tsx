"use client"

import { Eye, EyeOff } from "lucide-react"

import { cn } from "@/lib/utils"

import type { MeditationEyeMode } from "../engine/meditation"

export const ACCENT_RING = {
  neon: "var(--neon)",
  gain: "var(--gain)",
  warn: "var(--warn)",
  bia: "var(--bia)",
} as const

export function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

export function Scale10Picker({
  label,
  value,
  onChange,
  tone = "neutral",
  lowLabel,
  highLabel,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  tone?: "stress" | "positive" | "neutral"
  lowLabel: string
  highLabel: string
}) {
  const toneCls =
    tone === "stress"
      ? value <= 3
        ? "text-gain"
        : value >= 7
          ? "text-warn"
          : "text-neon"
      : tone === "positive"
        ? value >= 7
          ? "text-gain"
          : value <= 3
            ? "text-warn"
            : "text-neon"
        : "text-foreground"

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className={cn("font-mono text-[11px] font-semibold tabular", toneCls)}>{value}/10</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="hidden w-12 text-[10px] text-muted-foreground sm:inline">{lowLabel}</span>
        <input
          type="range"
          min={1}
          max={10}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={label}
          className="h-2 flex-1 cursor-pointer accent-primary"
        />
        <span className="hidden w-12 text-right text-[10px] text-muted-foreground sm:inline">{highLabel}</span>
      </div>
    </div>
  )
}

export function EyeModeSelector({
  value,
  onChange,
  highlightOpen,
  compact = false,
}: {
  value: MeditationEyeMode
  onChange: (next: MeditationEyeMode) => void
  highlightOpen?: boolean
  compact?: boolean
}) {
  return (
    <div className={cn("space-y-2", compact && "space-y-1.5")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Modalità sguardo
        </p>
        {highlightOpen && value !== "open_soft" && (
          <span className="rounded-full border border-bia/40 bg-bia/10 px-2 py-0.5 text-[10px] font-medium text-bia">
            Sguardo morbido consigliato se sei vigile
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Modalità sguardo">
        <button
          type="button"
          role="radio"
          aria-checked={value === "open_soft"}
          onClick={() => onChange("open_soft")}
          className={cn(
            "flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-all active:scale-[0.99]",
            value === "open_soft"
              ? "border-gain/55 bg-gain/12 text-foreground shadow-[0_0_20px_-14px_var(--gain)]"
              : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
          )}
        >
          <span
            className={cn(
              "mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl",
              value === "open_soft" ? "bg-gain/20 text-gain" : "bg-muted/60 text-muted-foreground",
            )}
          >
            <Eye className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-foreground">Occhi aperti, sguardo morbido</span>
            {!compact && (
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                Luce tenue e punto fermo in basso, con brevi ancoraggi calmi alla stanza reale.
              </span>
            )}
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={value === "closed"}
          onClick={() => onChange("closed")}
          className={cn(
            "flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-all active:scale-[0.99]",
            value === "closed"
              ? "border-bia/55 bg-bia/12 text-foreground shadow-[0_0_20px_-14px_var(--bia)]"
              : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
          )}
        >
          <span
            className={cn(
              "mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl",
              value === "closed" ? "bg-bia/20 text-bia" : "bg-muted/60 text-muted-foreground",
            )}
          >
            <EyeOff className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-foreground">Occhi chiusi</span>
            {!compact && (
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                Palpebre morbide o socchiuse quando ti senti pienamente rilassato e al sicuro.
              </span>
            )}
          </span>
        </button>
      </div>
    </div>
  )
}
