"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import { ArrowDown, ArrowUp, ChevronDown, Copy, LoaderCircle, Plus, Save, SlidersHorizontal, Trash2, X } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { MuscleFigure } from "@/components/body/muscle-figure"
import { Emoji } from "@/components/shared/emoji"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { parseDecimal } from "@/features/checkups/schemas/checkup-form"
import { useProfile } from "@/features/profile/api/profile"
import { isNum } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import type { ExerciseAlternative } from "@/types/domain"

import { useSaveTrainingPlan } from "../api/training"
import { exerciseEmoji, resolveExercise } from "../engine/analysis"
import { MUSCLES } from "../engine/catalog"
import { defaultSetScheme, resizeSetScheme, SCHEME_PRESETS, TECHNIQUES } from "../engine/techniques"
import { GOAL_LABELS, type PlanPayload, type SchemeStep, type Technique, type TrainingTree } from "../types"
import { ExercisePicker, type PickedExercise } from "./exercise-picker"

interface SchemeDraftStep {
  reps: string
  loadPct: string
}

interface EEx {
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
interface EDay {
  key: string
  id: string | null
  label: string
  dow: string
  focus: string
  exercises: EEx[]
}
interface EPlan {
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
const k = () => `e${Date.now().toString(36)}${(seq++).toString(36)}`
const s = (v: number | null | undefined) => (isNum(v) ? String(v).replace(".", ",") : "")
const n = (v: string) => {
  const x = parseDecimal(v)
  return isNum(x) ? x : null
}
const DOW = ["", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"]
const RESTS = [30, 45, 60, 75, 90, 120, 150, 180, 240]

function toSchemeDraft(scheme: SchemeStep[] | null | undefined): SchemeDraftStep[] | null {
  if (!scheme || scheme.length === 0) return null
  return scheme.map((step) => ({
    reps: String(step.reps),
    loadPct: isNum(step.load_pct) ? String(step.load_pct) : "",
  }))
}

function toSchemeSteps(draft: SchemeDraftStep[] | null): SchemeStep[] | null {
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

function draftToNumericFallback(draft: SchemeDraftStep[]): SchemeStep[] {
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
      exercises: d.exercises.map((e) => ({
        key: k(),
        code: e.exercise_code,
        name: e.name,
        primary: e.muscle_primary,
        secondary: e.muscles_secondary,
        pattern: e.pattern,
        sets: s(e.set_scheme?.length || e.sets),
        repsMin: s(e.reps_min),
        repsMax: s(e.reps_max),
        rest: s(e.rest_seconds),
        rir: s(e.target_rir),
        load: s(e.load_kg),
        minutes: s(e.duration_min),
        tempo: e.tempo ?? "",
        technique: e.technique,
        setScheme: toSchemeDraft(e.set_scheme),
        superset: s(e.superset_group),
        notes: e.notes ?? "",
        alternatives: Array.isArray(e.alternatives) ? (e.alternatives as unknown as ExerciseAlternative[]) : [],
      })),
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
        return {
          key: k(),
          code: e.code,
          name: e.name,
          primary: r.primary,
          secondary: r.secondary,
          pattern: r.pattern,
          sets: s(e.set_scheme?.length || e.sets),
          repsMin: s(e.reps_min),
          repsMax: s(e.reps_max),
          rest: s(e.rest_seconds),
          rir: s(e.target_rir),
          load: s(e.load_kg),
          minutes: s(e.duration_min),
          tempo: e.tempo ?? "",
          technique: e.technique ?? "straight",
          setScheme: toSchemeDraft(e.set_scheme ?? null),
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

function toPayload(p: EPlan): PlanPayload {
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

/** Editor completo della scheda: giorni, esercizi, serie personalizzate, tecniche, superserie. */
export function PlanEditor({
  open,
  onOpenChange,
  initial,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  initial: EPlan | null
  onSaved?: (id: string) => void
}) {
  const { data: profile } = useProfile()
  const figure = profile?.sex === "female" ? "female" : "male"
  const save = useSaveTrainingPlan()
  const [plan, setPlan] = useState<EPlan>(emptyPlan)
  const [dayIdx, setDayIdx] = useState(0)
  const [picker, setPicker] = useState(false)
  const [showLoadPct, setShowLoadPct] = useState<Record<string, boolean>>({})
  const [showAdvanced, setShowAdvanced] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (open) {
      setPlan(initial ?? emptyPlan())
      setDayIdx(0)
      setShowLoadPct({})
      setShowAdvanced({})
    }
  }, [open, initial])

  const day = plan.days[dayIdx]
  const setDay = (fn: (d: EDay) => EDay) => setPlan((p) => ({ ...p, days: p.days.map((d, i) => (i === dayIdx ? fn(d) : d)) }))
  const setEx = (key: string, patch: Partial<EEx>) => setDay((d) => ({ ...d, exercises: d.exercises.map((e) => (e.key === key ? { ...e, ...patch } : e)) }))
  const move = <T,>(arr: T[], i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= arr.length) return arr
    const copy = [...arr]
    ;[copy[i], copy[j]] = [copy[j] as T, copy[i] as T]
    return copy
  }

  function addExercise(p: PickedExercise) {
    const cardio = p.pattern === "cardio"
    const strength = Boolean(resolveExercise(p.code, p.name).strength)
    setDay((d) => ({
      ...d,
      exercises: [
        ...d.exercises,
        {
          key: k(),
          code: p.code,
          name: p.name,
          primary: p.primary,
          secondary: p.secondary,
          pattern: p.pattern,
          sets: cardio ? "" : "3",
          repsMin: cardio ? "" : strength ? "6" : "10",
          repsMax: cardio ? "" : strength ? "8" : "12",
          rest: cardio ? "" : strength ? "150" : "90",
          rir: cardio ? "" : "2",
          load: "",
          minutes: cardio ? "20" : "",
          tempo: "",
          technique: "straight",
          setScheme: null,
          superset: "",
          notes: "",
          alternatives: [],
        },
      ],
    }))
  }

  function handleSetsChange(e: EEx, rawSets: string) {
    const numSets = n(rawSets)
    if (e.setScheme && isNum(numSets) && numSets >= 1) {
      const resized = resizeSetScheme(draftToNumericFallback(e.setScheme), numSets, Math.round(n(e.repsMin) ?? 10))
      setEx(e.key, { sets: rawSets, setScheme: toSchemeDraft(resized) })
    } else {
      setEx(e.key, { sets: rawSets })
    }
  }

  function handleTechniqueChange(e: EEx, nextTech: Technique) {
    if (nextTech === "pyramid" || nextTech === "reverse_pyramid") {
      const setsNum = Math.max(1, Math.round(n(e.sets) ?? 4))
      const matchesOldDefault =
        !e.setScheme ||
        JSON.stringify(toSchemeSteps(e.setScheme)) === JSON.stringify(defaultSetScheme(e.technique, e.setScheme.length, n(e.repsMin), n(e.repsMax)))
      if (matchesOldDefault) {
        const generated = defaultSetScheme(nextTech, setsNum, n(e.repsMin), n(e.repsMax))
        setEx(e.key, {
          technique: nextTech,
          sets: String(generated.length),
          setScheme: toSchemeDraft(generated),
        })
        return
      }
    }
    setEx(e.key, { technique: nextTech })
  }

  function defaultPctFor(tech: Technique, total: number, index: number): string {
    if (tech === "pyramid") return total === 1 ? "100" : String(Math.round(80 + (20 * index) / (total - 1)))
    if (tech === "reverse_pyramid") return String(Math.max(60, Math.round(100 - 10 * index)))
    return ""
  }

  function toggleCustomScheme(e: EEx) {
    if (e.setScheme) {
      const valid = toSchemeSteps(e.setScheme)
      const minR = valid ? Math.min(...valid.map((x) => x.reps)) : n(e.repsMin)
      const maxR = valid ? Math.max(...valid.map((x) => x.reps)) : n(e.repsMax)
      setEx(e.key, {
        setScheme: null,
        repsMin: s(minR),
        repsMax: s(maxR),
      })
    } else {
      const setsNum = Math.max(1, Math.round(n(e.sets) ?? 3))
      const generated = defaultSetScheme(e.technique, setsNum, n(e.repsMin), n(e.repsMax))
      setEx(e.key, {
        sets: String(generated.length),
        setScheme: toSchemeDraft(generated),
      })
    }
  }

  async function onSave() {
    for (const d of plan.days) {
      for (const e of d.exercises) {
        if (e.setScheme && e.setScheme.some((st) => {
          const r = n(st.reps)
          return !isNum(r) || r <= 0
        })) {
          return toast.error(`Inserisci le ripetizioni in tutte le serie di ${e.name}`)
        }
      }
    }
    const payload = toPayload(plan)
    if (!payload.name) return toast.error("Dai un nome alla scheda")
    if (payload.days.length === 0 || payload.days.every((d) => d.exercises.length === 0)) return toast.error("Aggiungi almeno un esercizio")
    try {
      const id = await save.mutateAsync(payload)
      playSound("success")
      toast.success(plan.id ? "Scheda aggiornata" : "Scheda creata")
      onSaved?.(id)
      onOpenChange(false)
    } catch (e) {
      playSound("error")
      toast.error("Salvataggio non riuscito", { description: e instanceof Error ? e.message : undefined })
    }
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm" />
        <DialogPrimitive.Content onInteractOutside={(e) => e.preventDefault()} className="fixed inset-0 z-50 flex flex-col bg-background outline-none sm:inset-4 sm:mx-auto sm:max-w-4xl sm:rounded-3xl sm:border sm:shadow-2xl">
          <header className="flex items-center gap-3 border-b px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:pt-4">
            <DialogPrimitive.Close className="grid size-11 place-items-center rounded-xl text-muted-foreground hover:bg-accent" aria-label="Chiudi senza salvare">
              <X className="size-5" />
            </DialogPrimitive.Close>
            <DialogPrimitive.Title className="flex-1 text-base font-semibold">{plan.id ? "Modifica scheda" : "Nuova scheda"}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Giorni, esercizi, serie e tecniche</DialogPrimitive.Description>
            <Button className="h-10 rounded-xl px-4" onClick={() => void onSave()} disabled={save.isPending}>
              {save.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
              Salva
            </Button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto p-3.5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] sm:p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1 text-xs text-muted-foreground sm:col-span-2">
                Nome
                <Input value={plan.name} onChange={(e) => setPlan({ ...plan, name: e.target.value })} className="h-10 rounded-xl text-base sm:text-sm" placeholder="Es. Upper Lower inverno" />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Obiettivo
                <NativeSelect value={plan.goal} onChange={(e) => setPlan({ ...plan, goal: e.target.value })} className="h-10">
                  {Object.entries(GOAL_LABELS).map(([key, v]) => (
                    <option key={key} value={key}>
                      {v}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Allenamenti/settimana
                <NativeSelect value={plan.daysPerWeek} onChange={(e) => setPlan({ ...plan, daysPerWeek: e.target.value })} className="h-10">
                  {[1, 2, 3, 4, 5, 6, 7].map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Divisione
                <Input value={plan.split} onChange={(e) => setPlan({ ...plan, split: e.target.value })} className="h-10 rounded-xl text-base sm:text-sm" placeholder="Es. Push / Pull / Legs" />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Preparatore
                <Input value={plan.coach} onChange={(e) => setPlan({ ...plan, coach: e.target.value })} className="h-10 rounded-xl text-base sm:text-sm" />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground sm:col-span-2">
                Note
                <Input value={plan.notes} onChange={(e) => setPlan({ ...plan, notes: e.target.value })} className="h-10 rounded-xl text-base sm:text-sm" />
              </label>
            </div>
            <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-2.5 text-sm">
              <input type="checkbox" checked={plan.active} onChange={(e) => setPlan({ ...plan, active: e.target.checked })} className="size-4 accent-[var(--neon)]" />
              Scheda attiva (quella proposta ogni giorno)
            </label>

            {/* Giorni */}
            <div className="-mx-3.5 mt-4 flex gap-1.5 overflow-x-auto px-3.5 pb-1 [scrollbar-width:none] sm:-mx-4 sm:px-4">
              {plan.days.map((d, i) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setDayIdx(i)}
                  className={cn("h-10 shrink-0 rounded-xl border px-3 text-sm font-medium", i === dayIdx ? "border-neon/50 bg-neon/10 text-neon" : "text-muted-foreground")}
                >
                  {d.label || `Giorno ${i + 1}`} <span className="text-[11px] opacity-70">{d.exercises.length}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPlan((p) => ({ ...p, days: [...p.days, { key: k(), id: null, label: `Giorno ${String.fromCharCode(65 + p.days.length)}`, dow: "", focus: "", exercises: [] }] }))
                  setDayIdx(plan.days.length)
                }}
                className="flex h-10 shrink-0 items-center gap-1 rounded-xl border border-dashed px-3 text-sm text-muted-foreground"
              >
                <Plus className="size-4" /> Giorno
              </button>
            </div>

            {day && (
              <div className="mt-3 space-y-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_150px_1fr_auto]">
                  <Input aria-label="Nome del giorno" value={day.label} onChange={(e) => setDay((d) => ({ ...d, label: e.target.value }))} className="h-10 rounded-xl text-base sm:text-sm" />
                  <NativeSelect aria-label="Giorno della settimana" value={day.dow} onChange={(e) => setDay((d) => ({ ...d, dow: e.target.value }))} className="h-10">
                    <option value="">A rotazione</option>
                    {DOW.slice(1).map((x, i) => (
                      <option key={x} value={i + 1}>
                        {x}
                      </option>
                    ))}
                  </NativeSelect>
                  <Input aria-label="Focus del giorno" placeholder="Focus (es. petto e tricipiti)" value={day.focus} onChange={(e) => setDay((d) => ({ ...d, focus: e.target.value }))} className="h-10 rounded-xl text-base sm:text-sm" />
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="size-10 rounded-xl" aria-label="Duplica giorno" onClick={() => {
                      setPlan((p) => ({ ...p, days: [...p.days, { ...day, id: null, key: k(), label: `${day.label} (copia)`, exercises: day.exercises.map((e) => ({ ...e, key: k() })) }] }))
                      setDayIdx(plan.days.length)
                    }}>
                      <Copy className="size-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="size-10 rounded-xl text-danger" aria-label="Elimina giorno" disabled={plan.days.length === 1} onClick={() => {
                      setPlan((p) => ({ ...p, days: p.days.filter((_, i) => i !== dayIdx) }))
                      setDayIdx(Math.max(0, dayIdx - 1))
                    }}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>

                {day.exercises.map((e, i) => {
                  const cardio = e.pattern === "cardio"
                  const hasScheme = Boolean(e.setScheme)
                  const pctOpen = Boolean(showLoadPct[e.key] || e.setScheme?.some((st) => st.loadPct.trim().length > 0))
                  const advOpen = Boolean(showAdvanced[e.key] || e.rir || e.superset || e.tempo || e.notes)
                  const presets =
                    e.technique === "pyramid"
                      ? SCHEME_PRESETS.pyramid
                      : e.technique === "reverse_pyramid"
                        ? SCHEME_PRESETS.reverse_pyramid
                        : SCHEME_PRESETS.custom

                  return (
                    <div key={e.key} className="surface-inset rounded-2xl p-3">
                      <div className="flex items-start gap-2.5">
                        <div className="h-14 w-7 shrink-0">
                          <MuscleFigure primary={(e.primary as never) ?? null} secondary={e.secondary as never} figure={figure} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">
                            {e.superset && <span className="mr-1 rounded bg-bia/15 px-1 text-[10px] text-bia">SS{e.superset}</span>}
                            <Emoji e={exerciseEmoji(e.code ?? "", e.name, { muscle_primary: (e.primary as never) ?? null, pattern: cardio ? "cardio" : undefined })} className="mr-1" />
                            {e.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">{e.primary ? MUSCLES[e.primary as keyof typeof MUSCLES] : cardio ? "Cardio" : "—"}</p>
                        </div>
                        <div className="flex">
                          <Button variant="ghost" size="icon" className="size-9 rounded-lg" aria-label="Sposta su" onClick={() => setDay((d) => ({ ...d, exercises: move(d.exercises, i, -1) }))}>
                            <ArrowUp className="size-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="size-9 rounded-lg" aria-label="Sposta giù" onClick={() => setDay((d) => ({ ...d, exercises: move(d.exercises, i, 1) }))}>
                            <ArrowDown className="size-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="size-9 rounded-lg text-danger" aria-label="Rimuovi esercizio" onClick={() => setDay((d) => ({ ...d, exercises: d.exercises.filter((x) => x.key !== e.key) }))}>
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>

                      {cardio ? (
                        <label className="mt-2.5 flex items-center gap-2 text-xs text-muted-foreground">
                          Minuti
                          <Input inputMode="numeric" value={e.minutes} onChange={(x) => setEx(e.key, { minutes: x.target.value })} className="h-10 w-24 rounded-lg text-center text-base sm:text-sm" />
                        </label>
                      ) : (
                        <div className="mt-2.5 space-y-2.5">
                          <div className={cn("grid gap-2", hasScheme ? "grid-cols-3 sm:grid-cols-5" : "grid-cols-3 sm:grid-cols-6")}>
                            <Field label="Serie" value={e.sets} onChange={(v) => handleSetsChange(e, v)} />
                            {!hasScheme && (
                              <>
                                <Field label="Rip. min" value={e.repsMin} onChange={(v) => setEx(e.key, { repsMin: v })} />
                                <Field label="Rip. max" value={e.repsMax} onChange={(v) => setEx(e.key, { repsMax: v })} />
                              </>
                            )}
                            <label className="space-y-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                              Recupero
                              <NativeSelect value={e.rest} onChange={(x) => setEx(e.key, { rest: x.target.value })} className="h-10">
                                <option value="">—</option>
                                {e.rest && !RESTS.includes(Number(e.rest)) && (
                                  <option value={e.rest}>
                                    {Math.floor(Number(e.rest) / 60)}:{String(Number(e.rest) % 60).padStart(2, "0")}
                                  </option>
                                )}
                                {RESTS.map((r) => (
                                  <option key={r} value={r}>
                                    {Math.floor(r / 60)}:{String(r % 60).padStart(2, "0")}
                                  </option>
                                ))}
                              </NativeSelect>
                            </label>
                            <Field label="Carico kg" value={e.load} onChange={(v) => setEx(e.key, { load: v })} />
                            <label className="col-span-3 space-y-1 text-[10px] uppercase tracking-wider text-muted-foreground sm:col-span-2">
                              Tecnica
                              <NativeSelect value={e.technique} onChange={(x) => handleTechniqueChange(e, x.target.value as Technique)} className="h-10">
                                {(Object.keys(TECHNIQUES) as Technique[]).map((t) => (
                                  <option key={t} value={t}>
                                    {TECHNIQUES[t].label}
                                  </option>
                                ))}
                              </NativeSelect>
                            </label>
                          </div>

                          {/* Toggle rapido schema serie personalizzato */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleCustomScheme(e)}
                              className={cn(
                                "inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                                hasScheme ? "border-neon/40 bg-neon/10 text-neon" : "border-border text-muted-foreground hover:text-foreground",
                              )}
                            >
                              <SlidersHorizontal className="size-3.5" />
                              {hasScheme ? "Usa rip. uguali" : "Personalizza ripetizioni per serie"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowAdvanced((s0) => ({ ...s0, [e.key]: !advOpen }))}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground"
                            >
                              Dettagli avanzati <ChevronDown className={cn("size-3.5 transition-transform", advOpen && "rotate-180")} />
                            </button>
                          </div>

                          {/* Editor libero per-serie (piramide, piramide inversa, o schema custom) */}
                          {hasScheme && e.setScheme && (
                            <div className="space-y-2 rounded-xl border border-neon/25 bg-background/45 p-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="text-[11px] font-semibold text-foreground">Ripetizioni serie per serie</span>
                                <div className="flex flex-wrap items-center gap-1">
                                  {presets.map((pr) => (
                                    <button
                                      key={pr.label}
                                      type="button"
                                      onClick={() =>
                                        setEx(e.key, {
                                          sets: String(pr.reps.length),
                                          setScheme: pr.reps.map((r, idx) => ({
                                            reps: String(r),
                                            loadPct: pctOpen ? defaultPctFor(e.technique, pr.reps.length, idx) : "",
                                          })),
                                        })
                                      }
                                      className="rounded-md border bg-card/80 px-2 py-0.5 text-[11px] font-medium tabular text-muted-foreground hover:border-neon/40 hover:text-foreground"
                                    >
                                      {pr.label}
                                    </button>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextOpen = !pctOpen
                                      setShowLoadPct((p0) => ({ ...p0, [e.key]: nextOpen }))
                                      if (nextOpen && e.setScheme && e.setScheme.every((st) => !st.loadPct.trim()) && (e.technique === "pyramid" || e.technique === "reverse_pyramid")) {
                                        const len = e.setScheme.length
                                        setEx(e.key, {
                                          setScheme: e.setScheme.map((st, idx) => ({ ...st, loadPct: defaultPctFor(e.technique, len, idx) })),
                                        })
                                      }
                                    }}
                                    className={cn(
                                      "rounded-md border px-2 py-0.5 text-[11px] font-medium",
                                      pctOpen ? "border-neon/40 bg-neon/10 text-neon" : "text-muted-foreground hover:text-foreground",
                                    )}
                                  >
                                    % carico
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                                {e.setScheme.map((step, idx) => (
                                  <div key={idx} className="relative flex flex-col gap-1 rounded-lg border bg-card/70 p-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[10px] font-semibold text-muted-foreground">S{idx + 1}</span>
                                      {e.setScheme && e.setScheme.length > 1 && (
                                        <button
                                          type="button"
                                          aria-label={`Rimuovi serie ${idx + 1}`}
                                          onClick={() => {
                                            const next = e.setScheme!.filter((_, j) => j !== idx)
                                            setEx(e.key, { sets: String(next.length), setScheme: next })
                                          }}
                                          className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-danger/10 hover:text-danger"
                                        >
                                          <X className="size-3" />
                                        </button>
                                      )}
                                    </div>
                                    <Input
                                      aria-label={`Serie ${idx + 1} ripetizioni`}
                                      inputMode="numeric"
                                      value={step.reps}
                                      placeholder="10"
                                      onChange={(ev) => {
                                        const val = ev.target.value.replace(/[^\d]/g, "")
                                        const next = e.setScheme!.map((st, j) => (j === idx ? { ...st, reps: val } : st))
                                        setEx(e.key, { setScheme: next })
                                      }}
                                      className="h-11 rounded-lg px-1 text-center text-base font-semibold tabular"
                                    />
                                    {pctOpen && (
                                      <Input
                                        aria-label={`Serie ${idx + 1} percentuale carico`}
                                        inputMode="numeric"
                                        value={step.loadPct}
                                        placeholder="%"
                                        onChange={(ev) => {
                                          const val = ev.target.value.replace(/[^\d]/g, "")
                                          const next = e.setScheme!.map((st, j) => (j === idx ? { ...st, loadPct: val } : st))
                                          setEx(e.key, { setScheme: next })
                                        }}
                                        className="h-8 rounded-md px-1 text-center text-xs tabular text-muted-foreground"
                                      />
                                    )}
                                  </div>
                                ))}
                                {e.setScheme.length < 20 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const last = e.setScheme![e.setScheme!.length - 1]
                                      const next = [...e.setScheme!, { reps: last?.reps || "10", loadPct: last?.loadPct || "" }]
                                      setEx(e.key, { sets: String(next.length), setScheme: next })
                                    }}
                                    className="flex min-h-[66px] flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed text-xs text-muted-foreground hover:border-neon/40 hover:text-neon"
                                  >
                                    <Plus className="size-4" />
                                    <span>Serie</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {advOpen && (
                            <div className="grid grid-cols-3 gap-2 border-t border-border/50 pt-2 sm:grid-cols-6">
                              <Field label="RIR" value={e.rir} onChange={(v) => setEx(e.key, { rir: v })} />
                              <label className="space-y-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                                Superserie
                                <NativeSelect value={e.superset} onChange={(x) => setEx(e.key, { superset: x.target.value })} className="h-10">
                                  <option value="">—</option>
                                  {[1, 2, 3, 4, 5].map((g) => (
                                    <option key={g} value={g}>
                                      SS{g}
                                    </option>
                                  ))}
                                </NativeSelect>
                              </label>
                              <label className="space-y-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                                Tempo
                                <Input value={e.tempo} onChange={(x) => setEx(e.key, { tempo: x.target.value })} className="h-10 rounded-lg px-2 text-center text-sm normal-case tracking-normal" placeholder="3-1-1-0" />
                              </label>
                              <label className="col-span-3 space-y-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                                Note
                                <Input value={e.notes} onChange={(x) => setEx(e.key, { notes: x.target.value })} className="h-10 rounded-lg text-base normal-case tracking-normal sm:text-sm" placeholder="Es. presa stretta, pausa al petto" />
                              </label>
                            </div>
                          )}

                          {e.technique !== "straight" && <p className="text-[11px] text-muted-foreground">{TECHNIQUES[e.technique].description}</p>}
                        </div>
                      )}
                    </div>
                  )
                })}
                <Button variant="outline" className="h-11 w-full rounded-xl border-dashed" onClick={() => setPicker(true)}>
                  <Plus className="size-4" /> Aggiungi esercizio a {day.label || "questo giorno"}
                </Button>
              </div>
            )}
          </div>
          <ExercisePicker open={picker} onOpenChange={setPicker} onPick={addExercise} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="space-y-1 text-[10px] uppercase tracking-wider text-muted-foreground">
      {label}
      <Input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className="h-10 rounded-lg px-1 text-center text-base tabular sm:text-sm" />
    </label>
  )
}

export type { EPlan }
