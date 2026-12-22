import { formatNumber, isNum } from "@/lib/format"
import type { CalendarPeriod, ExerciseAlternative } from "@/types/domain"

import {
  bestSetInPlan,
  lastPerformanceInPlan,
  previousSet,
  resolveExercise,
  type BestSetInPlan,
  type LastPerformance,
} from "../../engine/analysis"
import type { Muscle } from "../../engine/catalog"
import { deloadWeight, type DeloadPreset } from "../../engine/deload"
import {
  evaluateExerciseProgression,
  exerciseHistoryInPlan,
  type ExerciseProgressionAdvice,
  type TrainingPhaseInfo,
} from "../../engine/phase"
import { formatSetScheme, planSets, resolveEffectiveSetScheme } from "../../engine/techniques"
import { newId, readDraftRaw } from "../../session/storage"
import type { CompactSet, SetType, Technique, TrainingExercise, TrainingTree, Workout, WorkoutSummary } from "../../types"
import type { PickedExercise } from "../exercise-picker"
import type { RestState } from "../player-timers"

export interface PSet {
  label: string
  target: string
  /** ripetizioni suggerite direttamente dalla scheda (es. 10 per "8–10" o step di schema) */
  plannedReps?: number | null
  reps: string
  weight: string
  rpe: string
  done: boolean
  type: SetType
  rest: number
}

export interface PExercise {
  key: string
  code: string
  name: string
  primary: Muscle | null
  secondary: Muscle[]
  cardio: boolean
  strength: boolean
  technique: Technique
  notes: string | null
  superset: number | null
  rest: number
  repsMin: number | null
  repsMax: number | null
  setSchemeLabel?: string | null
  sets: PSet[]
  minutes: string
  progression: ExerciseProgressionAdvice | null
  last: LastPerformance | null
  bestInPlan: BestSetInPlan | null
  alternatives?: ExerciseAlternative[]
}

export interface Draft {
  version: 3
  /** sessione salvata in modifica (null = nuova) */
  id: string | null
  /** id generato sul telefono per le nuove sessioni: invio idempotente anche offline */
  clientId: string
  rest: RestState | null
  date: string
  title: string
  planId: string | null
  planDayId: string | null
  startedAt: number
  /** timestamp originali preservati quando si modifica una sessione salvata */
  originalStartedAt?: string | null
  originalEndedAt?: string | null
  notes: string
  sessionRpe: string
  duration: string
  current: number
  exercises: PExercise[]
  /** colonna RPE visibile (facoltativa per lasciare spazio a "Precedente") */
  showRpe?: boolean
  /** sessione svolta in settimana/modalità di scarico */
  isDeload?: boolean
  deloadPreset?: DeloadPreset
}

export interface Ctx {
  recent: Workout[]
  summaries: WorkoutSummary[]
  date: string
  tree: TrainingTree | null
  planId: string | null
  planDayId: string | null
  planDayIds?: Set<string>
  deloadPeriods: CalendarPeriod[]
  isDeload: boolean
  deloadPreset: DeloadPreset
  phaseInfo: TrainingPhaseInfo
}

export interface Result {
  minutes: number | null
  durationMin: number
  sets: number
  volume: number
  prs: string[]
  changes: Array<{ name: string; pct: number }>
  /** salvata sul telefono, in attesa di rete */
  queued: boolean
  /** id della sessione salvata (per riaprirla in modifica) */
  id: string
  /** kcal stimate per Apple Fitness */
  kcal: number | null
  startedAtLabel: string
  activityLabel: string
  /** URL Comandi Rapidi iOS "Vitruvian Fitness" */
  shortcutUrl: string
  appleStatus: "idle" | "launched" | "synced"
  isDeload: boolean
}

export const SET_BADGE: Partial<Record<number, string>> = { 1: "R", 2: "D", 3: "RP", 4: "F" }
export const TYPE_NAME: Record<SetType, "normal" | "warmup" | "drop" | "rest_pause" | "failure"> = {
  0: "normal",
  1: "warmup",
  2: "drop",
  3: "rest_pause",
  4: "failure",
}

/** numero progressivo tra le serie allenanti */
export const workingIndex = (sets: Array<{ type: SetType }>, i: number) => sets.slice(0, i + 1).filter((x) => x.type === 0).length
export const fmtKg = (v: number) => formatNumber(v, v % 1 ? (v * 10) % 1 ? 2 : 1 : 0)
/** "80 × 8" (o solo ripetizioni a corpo libero) */
export const fmtSet = (s: CompactSet) => (s[1] ? `${fmtKg(s[1])} × ${s[0]}` : `${s[0]} rip.`)
export const num = (v: number | null | undefined) => (isNum(v) ? String(v).replace(".", ",") : "")

let seq = 0
export const newKey = () => `k${Date.now().toString(36)}${(seq++).toString(36)}`

/** Bozza salvata (nuova sessione o modifica di una salvata). */
export function readDraft(userId: string, edit = false): Draft | null {
  const d = readDraftRaw(userId, edit) as (Partial<Omit<Draft, "version">> & { version?: number }) | null
  if (!d || (d.version !== 2 && d.version !== 3) || !Array.isArray(d.exercises)) return null
  return { ...(d as Draft), version: 3, clientId: d.clientId ?? newId(), rest: d.rest && d.rest.until > Date.now() ? d.rest : null }
}

export function prefillFromLast(
  last: LastPerformance | null,
  types: SetType[],
  idx: number,
  fallback: number | null,
  deloadOpts?: { preset: DeloadPreset; name: string; pattern: string } | null,
): string {
  const prev = previousSet(last, types, idx)
  const rawKg = prev && isNum(prev[1]) && prev[1] > 0 ? prev[1] : fallback
  if (!isNum(rawKg) || rawKg <= 0) return ""
  if (deloadOpts && types[idx] !== 1) {
    return num(deloadWeight(rawKg, deloadOpts.preset, deloadOpts.name, deloadOpts.pattern))
  }
  return num(rawKg)
}

export function findPlanExercise(tree: TrainingTree | null, planDayId: string | null, code: string): TrainingExercise | null {
  if (!tree) return null
  const orderedDays = planDayId
    ? [...tree.days.filter((d) => d.id === planDayId), ...tree.days.filter((d) => d.id !== planDayId)]
    : tree.days
  for (const d of orderedDays) {
    const found = d.exercises.find((ex) => resolveExercise(ex.exercise_code, ex.name, ex).code === code)
    if (found) return found
  }
  return null
}

export function fromPlan(e: TrainingExercise, ctx: Ctx): PExercise {
  const r = resolveExercise(e.exercise_code, e.name, e)
  const scope = {
    planId: ctx.planId,
    planDayId: ctx.planDayId,
    planDayIds: ctx.planDayIds,
    beforeDate: ctx.date,
    deloadPeriods: ctx.deloadPeriods,
  }
  const last = lastPerformanceInPlan(r.code, ctx.recent, ctx.summaries, scope)
  const bestInPlan = bestSetInPlan(r.code, ctx.recent, ctx.summaries, scope)
  const historyInPlan = exerciseHistoryInPlan(r.code, ctx.recent, ctx.summaries, scope)
  const effScheme = resolveEffectiveSetScheme(e)
  const progression =
    r.pattern === "cardio"
      ? null
      : evaluateExerciseProgression({
          name: e.name,
          strength: r.strength,
          pattern: r.pattern,
          repsMin: e.reps_min,
          repsMax: e.reps_max,
          setScheme: effScheme,
          loadKg: e.load_kg,
          historyInPlan,
          phaseInfo: ctx.phaseInfo,
          deloadPreset: ctx.deloadPreset,
        })
  // Costruisce la struttura della scheda usando il carico base o l'ultima seduta:
  // ogni serie viene poi precompilata ESATTAMENTE con il carico effettivo della settimana scorsa (scalato se scarico attivo).
  const baseLoad = e.load_kg ?? last?.sets[0]?.[1] ?? null
  const planned = r.pattern === "cardio" ? [] : planSets({ ...e, name: e.name, pattern: r.pattern }, baseLoad, r.strength)
  const types = planned.map((p) => p.type)
  const deloadOpts = ctx.isDeload ? { preset: ctx.deloadPreset, name: e.name, pattern: r.pattern } : null
  return {
    key: newKey(),
    code: r.code,
    name: e.name,
    primary: r.primary,
    secondary: r.secondary,
    cardio: r.pattern === "cardio",
    strength: r.strength,
    technique: e.technique,
    notes: e.notes,
    superset: e.superset_group,
    rest: e.rest_seconds ?? (r.strength ? 150 : 90),
    repsMin: e.reps_min,
    repsMax: e.reps_max,
    setSchemeLabel: formatSetScheme(effScheme),
    sets: planned.map((p, i) => ({
      label: p.label,
      target: p.target,
      plannedReps: p.reps,
      reps: "",
      weight: prefillFromLast(last, types, i, p.weight, deloadOpts),
      rpe: "",
      done: false,
      type: p.type,
      rest: p.rest,
    })),
    minutes: r.pattern === "cardio" ? num(last?.durationMin ?? e.duration_min) : "",
    progression,
    last,
    bestInPlan,
    alternatives: Array.isArray(e.alternatives) ? (e.alternatives as unknown as ExerciseAlternative[]) : [],
  }
}

export function fromPicked(p: PickedExercise, ctx: Ctx): PExercise {
  const r = resolveExercise(p.code, p.name, { muscle_primary: p.primary, muscles_secondary: p.secondary, pattern: p.pattern })
  const scope = {
    planId: ctx.planId,
    planDayId: ctx.planDayId,
    planDayIds: ctx.planDayIds,
    beforeDate: ctx.date,
    deloadPeriods: ctx.deloadPeriods,
  }
  const last = lastPerformanceInPlan(r.code, ctx.recent, ctx.summaries, scope)
  const bestInPlan = bestSetInPlan(r.code, ctx.recent, ctx.summaries, scope)
  const historyInPlan = exerciseHistoryInPlan(r.code, ctx.recent, ctx.summaries, scope)
  const progression =
    p.pattern === "cardio"
      ? null
      : evaluateExerciseProgression({
          name: p.name,
          strength: r.strength,
          pattern: p.pattern,
          repsMin: null,
          repsMax: null,
          historyInPlan,
          phaseInfo: ctx.phaseInfo,
          deloadPreset: ctx.deloadPreset,
        })
  const count = Math.max(last?.sets.length ?? 3, 1)
  return {
    key: newKey(),
    code: p.code,
    name: p.name,
    primary: p.primary,
    secondary: p.secondary,
    cardio: p.pattern === "cardio",
    strength: r.strength,
    technique: "straight",
    notes: null,
    superset: null,
    rest: r.strength ? 150 : 90,
    repsMin: null,
    repsMax: null,
    sets:
      p.pattern === "cardio"
        ? []
        : Array.from({ length: count }, (_, i) => {
            const rawKg = last?.sets[i]?.[1] ?? null
            const weightKg = ctx.isDeload && isNum(rawKg) && rawKg > 0 ? deloadWeight(rawKg, ctx.deloadPreset, p.name, r.pattern) : rawKg
            return {
              label: `Serie ${i + 1}`,
              target: "",
              plannedReps: null,
              reps: "",
              weight: num(weightKg),
              rpe: "",
              done: false,
              type: 0 as SetType,
              rest: r.strength ? 150 : 90,
            }
          }),
    minutes: "",
    progression,
    last,
    bestInPlan,
  }
}

export function fromWorkout(w: Workout, ctx: Ctx): PExercise[] {
  const scope = {
    planId: w.plan_id ?? ctx.planId,
    planDayId: w.plan_day_id,
    planDayIds: ctx.planDayIds,
    beforeDate: w.workout_date,
    excludeWorkoutId: w.id,
    deloadPeriods: ctx.deloadPeriods,
  }
  return w.exercises.map((e) => {
    const r = resolveExercise(e.c, e.n)
    const planEx = findPlanExercise(ctx.tree, w.plan_day_id, r.code)
    const effScheme = planEx ? resolveEffectiveSetScheme(planEx) : null
    const planned = planEx && r.pattern !== "cardio" ? planSets({ ...planEx, name: planEx.name, pattern: r.pattern }, planEx.load_kg, r.strength) : []
    return {
      key: newKey(),
      code: e.c,
      name: e.n,
      primary: r.primary,
      secondary: r.secondary,
      cardio: r.pattern === "cardio",
      strength: r.strength,
      technique: planEx?.technique ?? ("straight" as Technique),
      notes: planEx?.notes ?? null,
      superset: planEx?.superset_group ?? null,
      rest: planEx?.rest_seconds ?? (r.strength ? 150 : 90),
      repsMin: planEx?.reps_min ?? null,
      repsMax: planEx?.reps_max ?? null,
      setSchemeLabel: formatSetScheme(effScheme),
      sets: (e.s ?? []).map((s, i) => {
        const ps = planned[i]
        return {
          label: ps?.label ?? (s[3] === 1 ? "Riscaldamento" : s[3] === 2 ? "Drop" : s[3] === 3 ? "Rest-pause" : `Serie ${i + 1}`),
          target: ps?.target ?? "",
          plannedReps: ps?.reps ?? null,
          reps: num(s[0]),
          weight: num(s[1]),
          rpe: num(s[2]),
          done: true,
          type: s[3],
          rest: ps?.rest ?? 90,
        }
      }),
      minutes: num(e.m ?? null),
      progression: null,
      last: lastPerformanceInPlan(r.code, ctx.recent, ctx.summaries, scope),
      bestInPlan: bestSetInPlan(r.code, ctx.recent, ctx.summaries, scope),
    }
  })
}

/** "Ripeti sessione": stessi esercizi e serie, obiettivi presi dalla scheda se presente, carichi = ultima volta. */
export function repeatWorkout(w: Workout, ctx: Ctx): PExercise[] {
  const scope = {
    planId: w.plan_id ?? ctx.planId,
    planDayId: w.plan_day_id,
    planDayIds: ctx.planDayIds,
    beforeDate: ctx.date,
    deloadPeriods: ctx.deloadPeriods,
  }
  return w.exercises.map((e) => {
    const r = resolveExercise(e.c, e.n)
    const planEx = findPlanExercise(ctx.tree, w.plan_day_id, r.code)
    const effScheme = planEx ? resolveEffectiveSetScheme(planEx) : null
    const planned = planEx && r.pattern !== "cardio" ? planSets({ ...planEx, name: planEx.name, pattern: r.pattern }, planEx.load_kg, r.strength) : []
    const last = lastPerformanceInPlan(r.code, ctx.recent, ctx.summaries, scope)
    const bestInPlan = bestSetInPlan(r.code, ctx.recent, ctx.summaries, scope)
    const historyInPlan = exerciseHistoryInPlan(r.code, ctx.recent, ctx.summaries, scope)
    const progression =
      r.pattern === "cardio"
        ? null
        : evaluateExerciseProgression({
            name: e.n,
            strength: r.strength,
            pattern: r.pattern,
            repsMin: planEx?.reps_min ?? null,
            repsMax: planEx?.reps_max ?? null,
            setScheme: effScheme,
            loadKg: planEx?.load_kg ?? null,
            historyInPlan,
            phaseInfo: ctx.phaseInfo,
            deloadPreset: ctx.deloadPreset,
          })
    const rest = planEx?.rest_seconds ?? (r.strength ? 150 : 90)
    let n = 0
    return {
      key: newKey(),
      code: e.c,
      name: e.n,
      primary: r.primary,
      secondary: r.secondary,
      cardio: r.pattern === "cardio",
      strength: r.strength,
      technique: planEx?.technique ?? ("straight" as Technique),
      notes: planEx?.notes ?? null,
      superset: planEx?.superset_group ?? null,
      rest,
      repsMin: planEx?.reps_min ?? null,
      repsMax: planEx?.reps_max ?? null,
      setSchemeLabel: formatSetScheme(effScheme),
      sets: (e.s ?? []).map((s, idx) => {
        const ps = planned[idx]
        const rawKg = s[1]
        const weightKg =
          ctx.isDeload && s[3] !== 1 && isNum(rawKg) && rawKg > 0 ? deloadWeight(rawKg, ctx.deloadPreset, e.n, r.pattern) : rawKg
        return {
          label: ps?.label ?? (s[3] === 1 ? "Riscaldamento" : s[3] === 2 ? "Drop" : s[3] === 3 ? "Rest-pause" : `Serie ${++n}`),
          target: ps?.target ?? "",
          plannedReps: ps?.reps ?? null,
          reps: "",
          weight: num(weightKg),
          rpe: "",
          done: false,
          type: s[3],
          rest: ps?.rest ?? (s[3] === 2 || s[3] === 3 ? 15 : s[3] === 1 ? 60 : rest),
        }
      }),
      minutes: num(e.m ?? null),
      progression,
      last,
      bestInPlan,
    }
  })
}
