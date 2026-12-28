"use client"

import { ArrowRight, Clock, Compass, Play, TrendingDown } from "lucide-react"
import { memo } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { Button } from "@/components/ui/button"
import { relativeDay } from "@/lib/format"
import { cn } from "@/lib/utils"

import {
  type computePathProgress,
  type extractMeditationStats,
  type getMomentRecommendation,
  MEDITATION_LEVELS,
  MEDITATION_MOMENTS,
  MEDITATION_PATHS,
  type MeditationLevel,
  type MeditationMomentId,
  type MeditationPathId,
  type MeditationProgram,
} from "../engine/meditation"

type MeditationStats = ReturnType<typeof extractMeditationStats>
type MomentRec = ReturnType<typeof getMomentRecommendation>
type PathProgress = ReturnType<typeof computePathProgress>

export const MeditationConsistencyStrip = memo(function MeditationConsistencyStrip({
  stats,
}: {
  stats: MeditationStats
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
      <GlassCard className="p-3.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Costanza 7gg · 30gg</p>
        <p className="mt-1 font-display text-2xl font-semibold tabular text-foreground">
          {stats.activeDays7d}
          <span className="text-xs font-normal text-muted-foreground">/7 · </span>
          <span className="text-lg text-gain">{stats.activeDays30d}</span>
          <span className="text-xs font-normal text-muted-foreground">/30</span>
        </p>
        <div className="mt-2 flex items-center gap-1" aria-label="Ultimi 14 giorni">
          {stats.last14Days.map((d) => (
            <span
              key={d.date}
              title={`${d.date}: ${d.practiced ? `${d.minutes} min` : "riposo"}`}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-colors",
                d.practiced ? "bg-gain/85" : "bg-muted/70",
              )}
            />
          ))}
        </div>
      </GlassCard>
      <GlassCard className="p-3.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Minuti totali</p>
        <p className="mt-1 font-display text-2xl font-semibold tabular text-foreground">
          {stats.totalMinutes}
          <span className="ml-1 text-xs font-normal text-muted-foreground">min</span>
        </p>
        <p className="mt-1.5 text-[10.5px] text-muted-foreground">Nessuna streak punitiva: ogni pausa conta.</p>
      </GlassCard>
      <GlassCard className="p-3.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Sessioni</p>
        <p className="mt-1 font-display text-2xl font-semibold tabular text-foreground">{stats.totalSessions}</p>
        <p className="mt-1.5 text-[10.5px] text-muted-foreground">
          {stats.avgFocusGain10 != null ? `Focus medio +${stats.avgFocusGain10.toFixed(1)}` : "Check 1–10 attivo"}
        </p>
      </GlassCard>
      <GlassCard className="p-3.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Impatto medio</p>
        <p className="mt-1 flex items-center gap-1 font-display text-2xl font-semibold tabular text-gain">
          {stats.avgStressDrop10 != null
            ? `${stats.avgStressDrop10 >= 0 ? "-" : "+"}${Math.abs(stats.avgStressDrop10).toFixed(1)}`
            : stats.avgTensionDrop != null
              ? `-${stats.avgTensionDrop.toFixed(1)}`
              : "—"}
          {(stats.avgStressDrop10 != null || stats.avgTensionDrop != null) && <TrendingDown className="size-4" />}
        </p>
        <p className="mt-1.5 text-[10.5px] text-muted-foreground">
          {stats.avgStressDrop10 != null ? "Variazione stress (1–10)" : "Riduzione tensione media"}
        </p>
      </GlassCard>
    </div>
  )
})

export const MeditationMomentCard = memo(function MeditationMomentCard({
  momentId,
  onSelectMoment,
  momentRec,
  onApplyMoment,
}: {
  momentId: MeditationMomentId
  onSelectMoment: (id: MeditationMomentId) => void
  momentRec: MomentRec
  onApplyMoment: () => void
}) {
  return (
    <GlassCard accent="gain" className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="size-4 text-gain" />
          <p className="text-xs font-semibold text-foreground">Consiglio per questo momento</p>
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {MEDITATION_MOMENTS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMoment(m.id)}
              className={cn(
                "shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                momentId === m.id
                  ? "border-gain/50 bg-gain/15 text-foreground"
                  : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
              )}
            >
              {m.shortLabel}
            </button>
          ))}
        </div>
      </div>
      <div className="surface-inset flex flex-wrap items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-xs">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="font-semibold text-foreground">
            {momentRec.moment.label} → {momentRec.program.title}{" "}
            <span className="font-mono text-[11px] text-gain">({momentRec.durationMin} min)</span>
          </p>
          <p className="text-[11.5px] text-muted-foreground">{momentRec.reason}</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onApplyMoment}
          className="shrink-0 gap-1.5 rounded-xl border-gain/40 text-gain hover:bg-gain/12"
        >
          <Play className="size-3.5" /> Applica consiglio
        </Button>
      </div>
    </GlassCard>
  )
})

export const MeditationLevelPathsCard = memo(function MeditationLevelPathsCard({
  level,
  pathId,
  pathProgress,
  levelPrograms,
  selectedProgramId,
  onSelectLevel,
  onSelectPath,
  onApplyPathNextDay,
  onSelectProgram,
}: {
  level: MeditationLevel
  pathId: MeditationPathId
  pathProgress: PathProgress
  levelPrograms: MeditationProgram[]
  selectedProgramId: string
  onSelectLevel: (next: MeditationLevel) => void
  onSelectPath: (next: MeditationPathId) => void
  onApplyPathNextDay: () => void
  onSelectProgram: (id: string) => void
}) {
  const levelMeta = MEDITATION_LEVELS[level]

  return (
    <GlassCard accent="bia" className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-bia">
            Percorso progressivo a 3 livelli
          </p>
          <h2 className="mt-0.5 flex items-center gap-1.5 font-display text-base font-semibold tracking-tight sm:text-lg">
            Studio di Meditazione
            <InfoTip term="nsdr" />
          </h2>
        </div>
        <div
          className="grid grid-cols-3 gap-1 rounded-2xl border border-border/70 bg-background/45 p-1"
          role="tablist"
          aria-label="Livello meditazione"
        >
          {(["beginner", "intermediate", "advanced"] as MeditationLevel[]).map((lvl) => {
            const active = level === lvl
            return (
              <button
                key={lvl}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectLevel(lvl)}
                className={cn(
                  "rounded-xl px-3 py-1.5 text-xs font-semibold transition-all active:scale-95",
                  active
                    ? "bg-bia/18 text-foreground ring-1 ring-inset ring-bia/40"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {MEDITATION_LEVELS[lvl].label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="surface-inset flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs">
        <p className="max-w-2xl text-muted-foreground">
          <strong className="text-foreground">{levelMeta.badge}:</strong> {levelMeta.description}
        </p>
        <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground">
          <span className="rounded-full border border-border/70 bg-background/50 px-2 py-0.5">
            {levelMeta.durationRange}
          </span>
          <span className="rounded-full border border-border/70 bg-background/50 px-2 py-0.5">
            {levelMeta.guidanceDensity}
          </span>
        </div>
      </div>

      {/* Guided Paths 7 / 14 / 30 days */}
      <div className="surface-inset space-y-2.5 rounded-2xl p-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {MEDITATION_PATHS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPath(p.id)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  pathId === p.id
                    ? "border-bia/50 bg-bia/15 text-foreground"
                    : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                )}
              >
                {p.label.split(" · ")[0]}
              </button>
            ))}
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            {pathProgress.completedDays}/{pathProgress.targetDays} giorni ({pathProgress.pct}%)
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted/70">
          <div
            className="h-full rounded-full bg-bia transition-all duration-500"
            style={{ width: `${Math.max(3, pathProgress.pct)}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-muted-foreground">
            <strong className="text-foreground">Giorno {pathProgress.nextDay.day}:</strong> {pathProgress.nextDay.focus} (
            {pathProgress.nextDay.durationMin} min)
          </p>
          <button
            type="button"
            onClick={onApplyPathNextDay}
            className="inline-flex items-center gap-1 font-semibold text-bia hover:underline"
          >
            Carica giorno {pathProgress.nextDay.day} <ArrowRight className="size-3" />
          </button>
        </div>
      </div>

      {/* 4 Practices Grid */}
      <div className="grid gap-3 md:grid-cols-2">
        {levelPrograms.map((p) => {
          const active = selectedProgramId === p.id
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectProgram(p.id)}
              className={cn(
                "flex flex-col justify-between gap-2.5 rounded-2xl border p-4 text-left transition-all active:scale-[0.99]",
                active
                  ? "border-neon/55 bg-neon/[0.08] shadow-[0_0_24px_-12px_var(--neon)]"
                  : "surface-inset hover:border-foreground/20",
              )}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full border border-border/70 bg-background/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                    {p.category}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-muted-foreground">
                    <Clock className="size-3" /> {p.durationsMin[0]}–{p.durationsMin[p.durationsMin.length - 1]} min
                  </span>
                </div>
                <p className="font-display text-sm font-semibold text-foreground sm:text-[15px]">{p.title}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">{p.subtitle}</p>
              </div>
              <p className="text-[11px] text-foreground/80">
                <span className="font-semibold text-neon">Quando usarla:</span> {p.whenToUse}
              </p>
            </button>
          )
        })}
      </div>
    </GlassCard>
  )
})

export const MeditationRecentHistory = memo(function MeditationRecentHistory({
  recent,
}: {
  recent: MeditationStats["recent"]
}) {
  if (recent.length === 0) return null

  return (
    <details className="text-xs">
      <summary className="cursor-pointer select-none font-medium text-muted-foreground transition-colors hover:text-foreground">
        Cronologia meditazioni recenti ({recent.length})
      </summary>
      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
        {recent.slice(0, 10).map((s, idx) => (
          <div
            key={`${s.completedAt}-${idx}`}
            className="surface-inset flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{s.title}</p>
              <p className="text-[10.5px] text-muted-foreground">
                {MEDITATION_LEVELS[s.level].label} · {Math.max(1, Math.round(s.durationSec / 60))} min
                {s.eyeMode === "open_soft" ? " · Occhi aperti" : s.eyeMode === "closed" ? " · Occhi chiusi" : ""}
                {s.completedAt ? ` · ${relativeDay(s.completedAt.slice(0, 10))}` : ""}
              </p>
              {s.userNote && <p className="mt-0.5 truncate text-[10.5px] italic text-muted-foreground">{s.userNote}</p>}
            </div>
            {s.stressBefore10 != null && s.stressAfter10 != null ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gain/30 bg-gain/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-gain">
                {s.stressBefore10} <ArrowRight className="size-2.5" /> {s.stressAfter10}
              </span>
            ) : (
              s.anxietyBefore != null &&
              s.anxietyAfter != null && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gain/30 bg-gain/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-gain">
                  {s.anxietyBefore} <ArrowRight className="size-2.5" /> {s.anxietyAfter}
                </span>
              )
            )}
          </div>
        ))}
      </div>
    </details>
  )
})
