import { parseDecimal } from "@/features/checkups/schemas/checkup-form"
import { isNum } from "@/lib/format"
import type { ExerciseAlternative } from "@/types/domain"

import { resolveExercise } from "../engine/analysis"
import { resolveEffectiveSetScheme } from "../engine/techniques"
import type { PlanPayload, SchemeStep, Technique, TrainingTree } from "../types"

export interface SchemeDraftStep {
  reps: string
  loadPct: string
}

export interface EEx {
  key: string
  code: string
  name: string
  primary: string | null
  secondary: string[]
  pattern: string | null
  sets: string
  repsMin: string
  repsMax: string
  rest: string
  rir: string
  load: string
  minutes: string
  tempo: string
  technique: Technique
  setScheme: SchemeDraftStep[] | null
  superset: string
  notes: string
  alternatives: ExerciseAlternative[]
}

export interface EDay {
  key: string
  id: string | null
  label: string
  dow: string
  focus: string
  exercises: EEx[]
}

export interface EPlan {
  id: string | null
  name: string
  goal: string
  split: string
  coach: string
  daysPerWeek: string
  validFrom: string | null
  validTo: string | null
  notes: string
  active: boolean
  days: EDay[]
}

let seq = 0
export const k = () => `e${Date.now().toString(36)}${(seq++).toString(36)}`
export const s = (v: number | null | undefined) => (isNum(v) ? String(v).replace(".", ",") : "")
export const n = (v: string) => {
  const x = parseDecimal(v)
  return isNum(x) ? x : null
}

export const DOW = ["", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"]
export const RESTS = [30, 45, 60, 75, 90, 120, 150, 180, 240]

export function toSchemeDraft(scheme: SchemeStep[] | null | undefined): SchemeDraftStep[] | null {
  if (!scheme || scheme.length === 0) return null
  return scheme.map((step) => ({
    reps: String(step.reps),
    loadPct: isNum(step.load_pct) ? String(step.load_pct) : "",
  }))
}

export function toSchemeSteps(draft: SchemeDraftStep[] | null): SchemeStep[] | null {
  if (!draft || draft.length === 0) return null
  const out: SchemeStep[] = []
  for (const step of draft) {
    const repsRaw = n(step.reps)
    if (!isNum(repsRaw) || repsRaw <= 0) continue
    const pctRaw = n(step.loadPct)
    out.push({
      reps: Math.max(1, Math.min(100, Math.round(repsRaw))),
      load_pct: isNum(pctRaw) && pctRaw >= 10 && pctRaw <= 150 ? Math.round(pctRaw) : null,
    })
  }
  return out.length > 0 ? out : null
}

export function draftToNumericFallback(draft: SchemeDraftStep[]): SchemeStep[] {
  return draft.map((d) => ({
    reps: Math.max(1, Math.round(n(d.reps) ?? 10)),
    load_pct: isNum(n(d.loadPct)) ? Math.round(n(d.loadPct) as number) : null,
  }))
}

export function fromTree(tree: TrainingTree): EPlan {
  return {
    id: tree.plan.id,
    name: tree.plan.name,
    goal: tree.plan.goal,
    split: tree.plan.split ?? "",
    coach: tree.plan.coach ?? "",
    daysPerWeek: s(tree.plan.days_per_week),
    validFrom: tree.plan.valid_from,
    validTo: tree.plan.valid_to,
    notes: tree.plan.notes ?? "",
    active: tree.plan.is_active,
    days: tree.days.map((d) => ({
      key: k(),
      id: d.id,
      label: d.label,
      dow: s(d.day_of_week),
      focus: d.focus ?? "",
      exercises: d.exercises.map((e) => {
        const effScheme = resolveEffectiveSetScheme(e)
        return {
          key: k(),
          code: e.exercise_code,
          name: e.name,
          primary: e.muscle_primary,
          secondary: e.muscles_secondary,
          pattern: e.pattern,
          sets: s(effScheme?.length || e.sets),
          repsMin: s(e.reps_min),
          repsMax: s(e.reps_max),
          rest: s(e.rest_seconds),
          rir: s(e.target_rir),
          load: s(e.load_kg),
          minutes: s(e.duration_min),
          tempo: e.tempo ?? "",
          technique: e.technique,
          setScheme: toSchemeDraft(effScheme),
          superset: s(e.superset_group),
          notes: e.notes ?? "",
          alternatives: Array.isArray(e.alternatives) ? (e.alternatives as unknown as ExerciseAlternative[]) : [],
        }
      }),
    })),
  }
}

export function fromPayload(p: PlanPayload): EPlan {
  return {
    id: null,
    name: p.name,
    goal: p.goal,
    split: p.split ?? "",
    coach: p.coach ?? "",
    daysPerWeek: s(p.days_per_week),
    validFrom: p.valid_from ?? null,
    validTo: p.valid_to ?? null,
    notes: p.notes ?? "",
    active: true,
    days: p.days.map((d) => ({
      key: k(),
      id: d.id ?? null,
      label: d.label,
      dow: s(d.day_of_week),
      focus: d.focus ?? "",
      exercises: d.exercises.map((e) => {
        const r = resolveExercise(e.code, e.name)
        const effScheme = resolveEffectiveSetScheme(e)
        return {
          key: k(),
          code: e.code,
          name: e.name,
          primary: r.primary,
          secondary: r.secondary,
          pattern: r.pattern,
          sets: s(effScheme?.length || e.sets),
          repsMin: s(e.reps_min),
          repsMax: s(e.reps_max),
          rest: s(e.rest_seconds),
          rir: s(e.target_rir),
          load: s(e.load_kg),
          minutes: s(e.duration_min),
          tempo: e.tempo ?? "",
          technique: e.technique ?? "straight",
          setScheme: toSchemeDraft(effScheme),
          superset: s(e.superset_group),
          notes: e.notes ?? "",
          alternatives: Array.isArray(e.alternatives) ? e.alternatives : [],
        }
      }),
    })),
  }
}

export const emptyPlan = (): EPlan => ({
  id: null,
  name: "",
  goal: "hypertrophy",
  split: "",
  coach: "",
  daysPerWeek: "3",
  validFrom: null,
  validTo: null,
  notes: "",
  active: true,
  days: [{ key: k(), id: null, label: "Giorno A", dow: "", focus: "", exercises: [] }],
})

export function toPayload(p: EPlan): PlanPayload {
  return {
    id: p.id,
    name: p.name.trim(),
    goal: p.goal,
    split: p.split.trim() || null,
    coach: p.coach.trim() || null,
    days_per_week: n(p.daysPerWeek),
    valid_from: p.validFrom,
    valid_to: p.validTo,
    notes: p.notes.trim() || null,
    is_active: p.active,
    days: p.days
      .filter((d) => d.label.trim())
      .map((d) => ({
        id: d.id ?? undefined,
        label: d.label.trim(),
        day_of_week: n(d.dow),
        focus: d.focus.trim() || null,
        exercises: d.exercises.map((e) => {
          const validScheme = toSchemeSteps(e.setScheme)
          const rawMin = n(e.repsMin)
          const rawMax = n(e.repsMax)
          const reps_min = validScheme ? Math.min(...validScheme.map((x) => x.reps)) : rawMin
          const reps_max = validScheme
            ? Math.max(...validScheme.map((x) => x.reps))
            : isNum(rawMax) && isNum(rawMin) && rawMax < rawMin
              ? rawMin
              : rawMax
          return {
            code: e.code,
            name: e.name,
            muscle_primary: e.primary,
            muscles_secondary: e.secondary,
            pattern: e.pattern,
            sets: validScheme ? validScheme.length : n(e.sets),
            reps_min,
            reps_max,
            rest_seconds: n(e.rest),
            target_rir: n(e.rir),
            load_kg: n(e.load),
            duration_min: n(e.minutes),
            tempo: e.tempo.trim() || null,
            technique: e.technique,
            set_scheme: validScheme,
            superset_group: n(e.superset),
            notes: e.notes.trim() || null,
            alternatives: e.alternatives,
          }
        }),
      })),
  }
}
