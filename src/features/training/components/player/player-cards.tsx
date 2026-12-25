"use client"

import { ArrowDown, ArrowUp, Copy, Flame, History, Star, Trophy } from "lucide-react"

import { formatNumber, isNum, relativeDay } from "@/lib/format"
import { cn } from "@/lib/utils"

import type { BestSetInPlan, LastPerformance } from "../../engine/analysis"
import type { ExerciseProgressionAdvice, TrainingPhaseInfo } from "../../engine/phase"
import { fmtKg, fmtSet } from "./player-types"

/** 1. "Ultima volta": data e carico reale serie per serie; un tocco copia tutto. */
export function LastTime({ last, onCopy }: { last: LastPerformance; onCopy: () => void }) {
  const all = [...(last.warmups ?? []), ...last.sets]
  return (
    <div className="surface-inset rounded-xl p-2.5 sm:p-3">
      <div className="flex items-center gap-2">
        <History className="size-4 shrink-0 text-neon" />
        <p className="min-w-0 flex-1 text-xs">
          <span className="font-semibold">Ultima volta{last.fromSamePlan ? " (questa scheda)" : ""}</span>
          <span className="text-muted-foreground"> · {relativeDay(last.date)}</span>
        </p>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-neon/10 px-2.5 text-[11px] font-medium text-neon transition-transform hover:bg-neon/15 active:scale-95"
        >
          <Copy className="size-3.5" /> Usa questi
        </button>
      </div>
      <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:pb-0">
        {all.map((s, i) => (
          <span
            key={i}
            className={cn(
              "shrink-0 rounded-lg px-2 py-1 text-xs font-medium tabular ring-1 ring-inset sm:text-sm",
              s[3] === 1 ? "text-warn/90 ring-warn/25" : s[3] === 2 || s[3] === 3 ? "text-bia ring-bia/25" : "bg-background/40 ring-border",
            )}
          >
            {fmtSet(s)}
            {isNum(s[2]) && <span className="ml-1 text-[10px] text-muted-foreground">@{formatNumber(s[2], s[2] % 1 ? 1 : 0)}</span>}
          </span>
        ))}
      </div>
    </div>
  )
}

/** 2. Serie migliore esatta collegata ESCLUSIVAMENTE alla scheda attiva, con copia 1-tap e replica completa. */
export function BestInPlanCard({
  best,
  scoped,
  onCopyBestSet,
  onCopyBestSession,
}: {
  best: BestSetInPlan
  scoped: boolean
  onCopyBestSet: (weight: number | null, reps: number | null) => void
  onCopyBestSession: () => void
}) {
  const headline =
    best.kind === "load" && isNum(best.weight) && isNum(best.reps)
      ? `${best.setNumber ? `Serie ${best.setNumber} · ` : ""}${fmtKg(best.weight)} kg × ${best.reps} rip.${isNum(best.rpe) ? ` @${formatNumber(best.rpe, best.rpe % 1 ? 1 : 0)}` : ""}`
      : best.kind === "reps" && isNum(best.reps)
        ? `${best.setNumber ? `Serie ${best.setNumber} · ` : ""}${best.reps} rip.`
        : isNum(best.durationMin)
          ? `${best.durationMin} min`
          : null
  if (!headline) return null
  const sessionSets = best.sessionSets ?? []
  return (
    <div className="rounded-xl border border-warn/25 bg-warn/[0.06] p-2.5 text-xs sm:p-3">
      <div className="flex items-center gap-2">
        <Trophy className="size-4 shrink-0 text-warn" />
        <p className="min-w-0 flex-1">
          <span className="font-semibold">Serie migliore{scoped ? " (questa scheda)" : ""}</span>
          <span className="text-muted-foreground"> · {relativeDay(best.date)}</span>
        </p>
        {best.kind !== "duration" && (
          <button
            type="button"
            onClick={onCopyBestSession}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-warn/15 px-2.5 text-[11px] font-medium text-warn transition-transform hover:bg-warn/25 active:scale-95"
            title={sessionSets.length > 1 ? "Replica tutte le serie della sessione migliore" : "Copia peso e ripetizioni nella serie attiva"}
          >
            <Copy className="size-3.5" /> Replica
          </button>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <button
          type="button"
          onClick={() => best.kind !== "duration" && onCopyBestSet(best.weight, best.reps)}
          disabled={best.kind === "duration"}
          className="text-left text-sm font-semibold text-foreground tabular hover:text-warn disabled:cursor-default disabled:hover:text-foreground"
          title={best.kind !== "duration" ? "Tocca per copiare questa serie nella serie attiva" : undefined}
        >
          {headline}
        </button>
        {best.kind === "load" && isNum(best.e1rm) && <span className="text-[11px] text-muted-foreground tabular">1RM st. {fmtKg(best.e1rm)} kg</span>}
      </div>
      {sessionSets.length > 1 && (
        <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:pb-0">
          {sessionSets.map((s, idx) => {
            const isWin = best.setNumber === idx + 1
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onCopyBestSet(s[1], s[0])}
                title="Tocca per copiare questa serie nella serie attiva"
                className={cn(
                  "shrink-0 rounded-lg px-2 py-1 text-xs font-medium tabular ring-1 ring-inset transition-all active:scale-95",
                  isWin
                    ? "bg-warn/15 text-foreground ring-warn/50 hover:bg-warn/25"
                    : "bg-background/40 text-muted-foreground ring-border hover:text-foreground hover:ring-warn/40",
                )}
              >
                {isWin && <Star className="mr-1 inline size-3 fill-current align-[-1px]" aria-hidden />}S{idx + 1} {fmtSet(s)}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** 3. Consiglio del Coach: fase rilevata + stato di stallo/progressione + applica carico. */
export function CoachProgressionCard({
  progression,
  phaseInfo,
  onApply,
}: {
  progression: ExerciseProgressionAdvice
  phaseInfo: TrainingPhaseInfo
  onApply?: () => void
}) {
  const tone =
    progression.status === "ready_to_increase" || progression.status === "progressing"
      ? "bg-gain/[0.07] ring-gain/25"
      : progression.status === "stall_fatigue" || progression.status === "deload_needed"
        ? "bg-warn/[0.08] ring-warn/30"
        : progression.status === "stall_plateau"
          ? "bg-bia/[0.08] ring-bia/30"
          : "bg-neon/[0.05] ring-neon/20"
  const Icon =
    progression.status === "ready_to_increase"
      ? ArrowUp
      : progression.status === "stall_fatigue" || progression.status === "deload_needed"
        ? ArrowDown
        : Flame
  const iconCls =
    progression.status === "ready_to_increase" || progression.status === "progressing"
      ? "text-gain"
      : progression.status === "stall_fatigue" || progression.status === "deload_needed"
        ? "text-warn"
        : progression.status === "stall_plateau"
          ? "text-bia"
          : "text-neon"

  return (
    <div className={cn("space-y-1.5 rounded-xl p-2.5 text-xs ring-1 ring-inset sm:space-y-2 sm:p-3", tone)}>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <Icon className={cn("size-3.5 shrink-0", iconCls)} />
          <span className="font-semibold">{progression.statusLabel}</span>
        </div>
        <span className="rounded-full bg-background/60 px-2 py-0.5 text-[10px] font-medium text-muted-foreground ring-1 ring-inset ring-border/70">
          Fase: {phaseInfo.label}
        </span>
      </div>
      <p className="leading-relaxed text-foreground/90">{progression.reason}</p>
      {onApply && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onApply}
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-background/70 px-2.5 text-[11px] font-medium text-neon ring-1 ring-inset ring-neon/30 transition-transform hover:bg-neon/10 active:scale-95"
          >
            {progression.actionLabel}
          </button>
        </div>
      )}
    </div>
  )
}
