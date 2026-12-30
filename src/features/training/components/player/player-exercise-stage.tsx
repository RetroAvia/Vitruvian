"use client"

import { Disc2, Flame, Info, Link2, RefreshCw, Repeat2, ShieldAlert, ShieldCheck, StickyNote, Trophy, X } from "lucide-react"
import { useEffect, useState } from "react"

import { MuscleFigure } from "@/components/body/muscle-figure"
import { Emoji } from "@/components/shared/emoji"
import { Input } from "@/components/ui/input"
import { parseDecimal } from "@/features/checkups/schemas/checkup-form"
import type { LivePrStatus, WorkoutCoachCue } from "@/features/coach/engine/auto-coach"
import { isNum } from "@/lib/format"
import { cn } from "@/lib/utils"

import { exerciseEmoji, resolveExercise } from "../../engine/analysis"
import { MUSCLES, type Muscle } from "../../engine/catalog"
import { DELOAD_PRESETS, type DeloadPreset } from "../../engine/deload"
import { exerciseCues } from "../../engine/exercise-info"
import type { SessionReadinessAdvice } from "../../engine/muscle-fatigue"
import type { TrainingPhaseInfo } from "../../engine/phase"
import { type platesPerSide, TECHNIQUES } from "../../engine/techniques"
import { readPersonalCue, writePersonalCue } from "../../session/exercise-cues-store"
import type { ExerciseAlternative } from "@/types/domain"
import { PlateCalculator } from "../plate-calculator"
import { BestInPlanCard, CoachProgressionCard, LastTime } from "./player-cards"
import { PlayerSetList } from "./player-set-list"
import { fmtKg, type PExercise, type PSet } from "./player-types"

export function PlayerExerciseStage({
  userId,
  ex,
  supersetPartners,
  figure,
  sex,
  isPro,
  isDeload,
  deloadPreset,
  scopedPlan,
  phaseInfo,
  showCues,
  showPlates,
  showRpe,
  gridCols,
  types,
  activeSet,
  plates,
  sessionTonnageKg,
  doneSets,
  totalSets,
  livePr,
  coachCue,
  readinessAdvice,
  readinessDismissed,
  onToggleCues,
  onTogglePlates,
  onApplyAlternative,
  onScaleDeload,
  onApplyReadinessDrop,
  onDismissReadiness,
  onCopyLast,
  onCopyBestSet,
  onCopyBestSession,
  onApplyAdviceLoad,
  onSparkCoach,
  onUpdateEx,
  onUpdateSet,
  onToggleSet,
  onToggleRpe,
  onReplace,
  onRemove,
}: {
  userId: string
  ex: PExercise
  supersetPartners: string[]
  figure: "male" | "female"
  sex: "male" | "female" | null
  isPro: boolean
  isDeload: boolean
  deloadPreset: DeloadPreset
  scopedPlan: boolean
  phaseInfo: TrainingPhaseInfo
  showCues: boolean
  showPlates: boolean
  showRpe: boolean
  gridCols: string
  types: PExercise["sets"][number]["type"][]
  activeSet: number
  plates: ReturnType<typeof platesPerSide> | null
  sessionTonnageKg: number
  doneSets: number
  totalSets: number
  livePr: LivePrStatus
  coachCue: WorkoutCoachCue | null
  readinessAdvice: SessionReadinessAdvice | null
  readinessDismissed: boolean
  onToggleCues: () => void
  onTogglePlates: () => void
  onApplyAlternative: (alt: ExerciseAlternative) => void
  onScaleDeload: () => void
  onApplyReadinessDrop: (pct: number) => void
  onDismissReadiness: () => void
  onCopyLast: () => void
  onCopyBestSet: (w: number | null, reps: number | null) => void
  onCopyBestSession: () => void
  onApplyAdviceLoad: (weight: number) => void
  onSparkCoach: () => void
  onUpdateEx: (key: string, fn: (e: PExercise) => PExercise) => void
  onUpdateSet: (key: string, idx: number, patch: Partial<PSet>) => void
  onToggleSet: (ex: PExercise, idx: number) => void
  onToggleRpe: () => void
  onReplace: (key: string, muscle: Muscle | null) => void
  onRemove: (key: string) => void
}) {
  const [personalCue, setPersonalCue] = useState("")

  useEffect(() => {
    setPersonalCue(readPersonalCue(userId, ex.code))
  }, [userId, ex.code])

  const handleCueChange = (value: string) => {
    setPersonalCue(value)
    writePersonalCue(userId, ex.code, value)
  }

  return (
    <div key={ex.key} className="animate-page-in space-y-2.5 sm:space-y-4">
      <div className="flex gap-3 sm:gap-4">
        <div className="h-20 w-11 shrink-0 rounded-xl bg-accent/30 p-1 sm:h-28 sm:w-14 sm:rounded-2xl sm:p-1.5">
          <MuscleFigure primary={ex.primary} secondary={ex.secondary} figure={figure} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-tight sm:text-lg">
            <Emoji e={exerciseEmoji(ex.code, ex.name, { muscle_primary: ex.primary, pattern: ex.cardio ? "cardio" : undefined })} className="mr-1" />
            {ex.name}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {ex.primary ? MUSCLES[ex.primary] : ex.cardio ? "Cardio" : "Esercizio personale"}
            {ex.secondary.length > 0 && ` · ${ex.secondary.map((m) => MUSCLES[m].toLowerCase()).join(", ")}`}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5 sm:mt-2">
            {ex.superset !== null && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-bia/15 px-2 py-0.5 text-[11px] font-medium text-bia"
                title={supersetPartners.length ? `Superserie abbinata a ${supersetPartners.join(", ")}` : "Superserie"}
              >
                <Link2 className="size-3" /> SS{ex.superset}
                {supersetPartners.length > 0 && <span className="max-w-[120px] truncate opacity-80">· {supersetPartners[0]}</span>}
              </span>
            )}
            {ex.technique !== "straight" && (
              <span className="rounded-full bg-bia/15 px-2 py-0.5 text-[11px] font-medium text-bia" title={TECHNIQUES[ex.technique].description}>
                {TECHNIQUES[ex.technique].label}
              </span>
            )}
            {ex.setSchemeLabel ? (
              <span className="rounded-full bg-accent/60 px-2 py-0.5 text-[11px]">{ex.setSchemeLabel} rip.</span>
            ) : (
              ex.repsMin && (
                <span className="rounded-full bg-accent/60 px-2 py-0.5 text-[11px]">
                  {ex.repsMin}
                  {ex.repsMax && ex.repsMax !== ex.repsMin ? `–${ex.repsMax}` : ""} rip.
                </span>
              )
            )}
            {!ex.cardio && (
              <span className="rounded-full bg-accent/60 px-2 py-0.5 text-[11px]">
                recupero {Math.floor(ex.rest / 60)}:{String(ex.rest % 60).padStart(2, "0")}
              </span>
            )}
            <button
              type="button"
              onClick={onToggleCues}
              className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] hover:bg-neon/10", showCues ? "bg-neon/15 text-neon" : "text-neon")}
            >
              <Info className="size-3" /> Tecnica
            </button>
            {!ex.cardio && (
              <button
                type="button"
                onClick={onTogglePlates}
                className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] hover:bg-neon/10", showPlates ? "bg-neon/15 text-neon" : "text-muted-foreground")}
              >
                <Disc2 className="size-3" /> Dischi
              </button>
            )}
          </div>
          {!showCues && personalCue && (
            <p className="mt-1.5 flex items-center gap-1 truncate text-[11px] text-muted-foreground">
              <StickyNote className="size-3 shrink-0 text-neon/70" />
              <span className="truncate">{personalCue}</span>
            </p>
          )}
        </div>
      </div>

      {showCues && (
        <div className="animate-page-in surface-inset space-y-2.5 rounded-xl p-3 text-xs">
          <ul className="space-y-1">
            {exerciseCues(ex.code, resolveExercise(ex.code, ex.name).pattern).map((c) => (
              <li key={c}>• {c}</li>
            ))}
            {ex.technique !== "straight" && <li className="pt-1 text-muted-foreground">{TECHNIQUES[ex.technique].description}</li>}
            {ex.notes && <li className="pt-1 italic text-muted-foreground">{ex.notes}</li>}
          </ul>
          <label className="block space-y-1 border-t border-border/60 pt-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <StickyNote className="size-3 text-neon" /> Nota personale setup (persistente)
            </span>
            <Input
              value={personalCue}
              onChange={(e) => handleCueChange(e.target.value)}
              placeholder="Es. panca 30°, pin 4, fermo 1s in basso…"
              className="h-9 rounded-lg text-xs"
            />
          </label>
        </div>
      )}

      {showPlates && !ex.cardio && (
        <PlateCalculator
          key={ex.key}
          initialTargetKg={parseDecimal(ex.sets.find((s) => !s.done)?.weight ?? ex.sets[0]?.weight ?? "")}
          sex={sex}
        />
      )}

      {ex.alternatives && ex.alternatives.length > 0 && !ex.sets.some((s) => s.done) && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-bia/[0.06] px-3 py-2 text-xs ring-1 ring-inset ring-bia/20">
          <span className="font-medium text-bia">Varianti scheda:</span>
          {ex.alternatives.map((alt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onApplyAlternative(alt)}
              title={alt.reason ?? alt.muscle_focus ?? "Sostituisci solo nella seduta di oggi"}
              className="inline-flex items-center gap-1 rounded-lg bg-background/70 px-2 py-0.5 text-[11px] font-medium hover:bg-bia/15"
            >
              <Repeat2 className="size-3 text-bia" /> {alt.name}
              {alt.muscle_focus ? <span className="text-muted-foreground">({alt.muscle_focus})</span> : null}
            </button>
          ))}
        </div>
      )}

      {/* Suggerimento opt-in di adattamento per recupero/sonno/HRV (mai automatico) */}
      {!isDeload && !readinessDismissed && readinessAdvice && (readinessAdvice.level === "amber" || readinessAdvice.level === "red") && !ex.cardio && (
        <div
          className={cn(
            "rounded-xl border px-3 py-2.5 text-xs",
            readinessAdvice.level === "red" ? "border-danger/35 bg-danger/[0.07]" : "border-warn/35 bg-warn/[0.07]",
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2">
              <ShieldAlert className={cn("mt-0.5 size-4 shrink-0", readinessAdvice.level === "red" ? "text-danger" : "text-warn")} />
              <div className="min-w-0">
                <p className={cn("font-semibold", readinessAdvice.level === "red" ? "text-danger" : "text-warn")}>
                  {readinessAdvice.headline} <span className="font-normal text-muted-foreground">· solo consiglio</span>
                </p>
                <p className="mt-0.5 leading-relaxed text-foreground/90">{readinessAdvice.detail}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissReadiness}
              aria-label="Mantieni il piano e nascondi consiglio"
              className="rounded-lg p-1 text-muted-foreground hover:bg-background/50"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap justify-end gap-1.5">
            <button
              type="button"
              onClick={onDismissReadiness}
              className="rounded-lg border border-border/70 bg-background/60 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
            >
              Mantieni piano
            </button>
            {readinessAdvice.suggestedLoadDropPct && (
              <button
                type="button"
                onClick={() => onApplyReadinessDrop(readinessAdvice.suggestedLoadDropPct!)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset",
                  readinessAdvice.level === "red"
                    ? "bg-danger/15 text-danger ring-danger/35 hover:bg-danger/25"
                    : "bg-warn/15 text-warn ring-warn/35 hover:bg-warn/25",
                )}
              >
                Applica −{readinessAdvice.suggestedLoadDropPct}% alle serie rimanenti
              </button>
            )}
          </div>
        </div>
      )}

      {isDeload && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-bia/35 bg-bia/[0.08] px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <ShieldCheck className="size-4 shrink-0 text-bia" />
            <span className="text-foreground/90">
              <strong className="text-bia">Modalità Scarico attiva</strong> · I carichi ridotti non abbassano progressi, trend 1RM o record.
            </span>
          </div>
          {!ex.cardio && ex.sets.some((s) => !s.done && s.type !== 1 && (parseDecimal(s.weight) ?? 0) > 0) && (
            <button
              type="button"
              onClick={onScaleDeload}
              className="shrink-0 rounded-lg bg-background/70 px-2 py-1 text-[11px] font-medium text-bia ring-1 ring-inset ring-bia/30 hover:bg-bia/15"
            >
              Scala −{DELOAD_PRESETS[deloadPreset].loadDropPct}% serie rimanenti
            </button>
          )}
        </div>
      )}

      {ex.last && !ex.cardio && <LastTime last={ex.last} onCopy={onCopyLast} />}

      {ex.bestInPlan && !ex.cardio && (
        <BestInPlanCard
          best={ex.bestInPlan}
          scoped={scopedPlan}
          onCopyBestSet={onCopyBestSet}
          onCopyBestSession={onCopyBestSession}
        />
      )}

      {ex.progression && (
        <CoachProgressionCard
          progression={ex.progression}
          phaseInfo={phaseInfo}
          onApply={isNum(ex.progression.suggestedWeight) ? () => onApplyAdviceLoad(ex.progression!.suggestedWeight!) : undefined}
        />
      )}

      {coachCue && (
        <div
          className={cn(
            "flex items-start justify-between gap-2.5 rounded-xl border p-2.5 text-xs sm:p-3",
            coachCue.accent === "gain"
              ? "border-gain/40 bg-gain/[0.08]"
              : coachCue.accent === "warn"
                ? "border-warn/40 bg-warn/[0.08]"
                : coachCue.accent === "bia"
                  ? "border-bia/40 bg-bia/[0.08]"
                  : "border-neon/35 bg-neon/[0.06]",
          )}
        >
          <div className="min-w-0 space-y-0.5">
            <p
              className={cn(
                "inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.14em]",
                coachCue.accent === "gain" ? "text-gain" : coachCue.accent === "warn" ? "text-warn" : coachCue.accent === "bia" ? "text-bia" : "text-neon",
              )}
            >
              {coachCue.isLivePr ? <Trophy className="size-3" /> : <Flame className="size-3" />}
              {coachCue.badge}
            </p>
            <p className="text-xs font-semibold leading-snug text-foreground sm:text-[13px]">{coachCue.headline}</p>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{coachCue.subtext}</p>
          </div>
          <button
            type="button"
            onClick={onSparkCoach}
            aria-label="Nuova frase del coach"
            className="grid size-7 shrink-0 place-items-center rounded-lg border border-border/60 bg-background/50 text-muted-foreground transition-colors hover:text-foreground"
          >
            <RefreshCw className="size-3" />
          </button>
        </div>
      )}

      {isPro && !ex.cardio && (
        <div className="grid grid-cols-3 gap-2">
          <div className="surface-inset rounded-xl px-2.5 py-2">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Volume live</p>
            <p className="mt-0.5 font-mono text-xs font-semibold tabular text-foreground sm:text-sm">
              {sessionTonnageKg.toLocaleString("it-IT")} kg
            </p>
          </div>
          <div className="surface-inset rounded-xl px-2.5 py-2">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">e1RM oggi</p>
            <p className="mt-0.5 font-mono text-xs font-semibold tabular text-foreground sm:text-sm">
              {livePr.bestTodayE1rm ? `${fmtKg(livePr.bestTodayE1rm)} kg` : "—"}
            </p>
          </div>
          <div className="surface-inset rounded-xl px-2.5 py-2">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Sessione</p>
            <p className="mt-0.5 font-mono text-xs font-semibold tabular text-foreground sm:text-sm">
              {totalSets ? Math.round((doneSets / totalSets) * 100) : 0}%
            </p>
          </div>
        </div>
      )}

      {ex.cardio ? (
        <label className="flex items-center gap-3 text-sm">
          Minuti
          <Input
            inputMode="decimal"
            value={ex.minutes}
            onChange={(e) => onUpdateEx(ex.key, (x) => ({ ...x, minutes: e.target.value }))}
            className="h-12 w-28 rounded-xl text-center text-lg tabular"
          />
          {ex.last?.durationMin ?? ex.last?.sets[0]?.[0] ? (
            <span className="text-xs text-muted-foreground">ultima volta {ex.last?.durationMin ?? ex.last?.sets[0]?.[0]} min</span>
          ) : null}
        </label>
      ) : (
        <PlayerSetList
          ex={ex}
          isDeload={isDeload}
          showRpe={showRpe}
          gridCols={gridCols}
          types={types}
          activeSet={activeSet}
          plates={plates}
          onUpdateEx={onUpdateEx}
          onUpdateSet={onUpdateSet}
          onToggleSet={onToggleSet}
          onToggleRpe={onToggleRpe}
          onReplace={onReplace}
          onRemove={onRemove}
        />
      )}
    </div>
  )
}
