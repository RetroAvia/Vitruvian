"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import { CloudOff, LoaderCircle, Plus, X } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { useExperienceTier } from "@/core/experience/use-experience-tier"
import { parseDecimal } from "@/features/checkups/schemas/checkup-form"
import { buildWorkoutCoachCue, computeSessionTonnage, detectLivePr } from "@/features/coach/engine/auto-coach"
import type { HealthMetric, MetricSummary } from "@/features/health/engine/health"
import { useProfile } from "@/features/profile/api/profile"
import { isNum, todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { useUiStore } from "@/stores/ui-store"
import type { CalendarPeriod, ExerciseAlternative } from "@/types/domain"

import { useMarkWorkoutAppleSynced, useSaveWorkout, useWorkoutDetail } from "../api/training"
import {
  APPLE_ACTIVITY_LABELS,
  buildAppleFitnessShortcutUrl,
  estimateActiveKcal,
  formatLocalShortcutDate,
  inferActivityType,
} from "../engine/apple-fitness"
import { bestSetInPlan, e1rm, previousSet, resolveExercise } from "../engine/analysis"
import type { Muscle } from "../engine/catalog"
import {
  activeDeloadPeriod,
  DELOAD_NOTE_TAG,
  DELOAD_PRESETS,
  deloadWeight,
  extractDeloadPreset,
  isDeloadWorkout,
  stripDeloadTag,
  type DeloadPreset,
} from "../engine/deload"
import { computeMuscleRecovery, evaluateSessionReadiness } from "../engine/muscle-fatigue"
import type { TrainingPhaseInfo } from "../engine/phase"
import { BARBELL_EXERCISES, platesPerSide, resolveRepsOnCheck } from "../engine/techniques"
import { useRestNotifications } from "../session/rest-push"
import { isNetworkError, newId, queueWorkout, writeDraftRaw } from "../session/storage"
import { useWorkoutSession } from "../session/workout-session"
import type { TrainingDay, TrainingTree, Workout, WorkoutPayload, WorkoutSummary } from "../types"
import { ExercisePicker, type PickedExercise } from "./exercise-picker"
import { useWakeLock, type RestState } from "./player-timers"
import { ConfirmSheet, ResultScreen } from "./player/player-dialogs"
import { PlayerExerciseStage } from "./player/player-exercise-stage"
import { PlayerHeader } from "./player/player-header"
import { PlayerFooter, PlayerSessionMetaFields } from "./player/player-session-footer"
import {
  fmtKg,
  fromPicked,
  fromPlan,
  fromWorkout,
  num,
  readDraft,
  repeatWorkout,
  TYPE_NAME,
  type Ctx,
  type Draft,
  type PExercise,
  type PSet,
  type Result,
} from "./player/player-types"

export function WorkoutPlayer({
  userId,
  open,
  onOpenChange,
  ready = true,
  day,
  tree = null,
  planId = null,
  planDayIds,
  deloadPeriods = [],
  health = null,
  phaseInfo,
  weightKg = null,
  editId,
  repeatId = null,
  recent,
  summaries,
}: {
  userId: string
  open: boolean
  onOpenChange: (o: boolean) => void
  ready?: boolean
  day: TrainingDay | null
  tree?: TrainingTree | null
  planId?: string | null
  planDayIds?: Set<string>
  deloadPeriods?: CalendarPeriod[]
  health?: Record<HealthMetric, MetricSummary> | null
  phaseInfo: TrainingPhaseInfo
  weightKg?: number | null
  editId: string | null
  repeatId?: string | null
  recent: Workout[]
  summaries: WorkoutSummary[]
}) {
  const { data: profile } = useProfile()
  const figure = profile?.sex === "female" ? "female" : "male"
  const { mode: experienceMode, isPro } = useExperienceTier()
  const autoLaunchApple = useUiStore((s) => s.autoLaunchAppleFitness)
  const setAutoLaunchApple = useUiStore((s) => s.setAutoLaunchAppleFitness)
  const coachTone = useUiStore((s) => s.coachTone)
  const autoCoachEnabled = useUiStore((s) => s.autoCoachEnabled)
  const save = useSaveWorkout()
  const markAppleSynced = useMarkWorkoutAppleSynced()
  const detailQ = useWorkoutDetail(open ? (editId ?? repeatId) : null)

  const [draft, setDraft] = useState<Draft | null>(null)
  const [restored, setRestored] = useState(false)
  const [saving, setSaving] = useState(false)
  const [ask, setAsk] = useState<"finish" | "close" | null>(null)
  const [picker, setPicker] = useState(false)
  const [replacing, setReplacing] = useState<{ key: string; muscle: Muscle | null } | null>(null)
  const [showCues, setShowCues] = useState(false)
  const [showPlates, setShowPlates] = useState(false)
  const [readinessDismissed, setReadinessDismissed] = useState(false)
  const [coachSpark, setCoachSpark] = useState(0)
  const [result, setResult] = useState<Result | null>(null)

  const rest = draft?.rest ?? null
  const setRest = useCallback((r: RestState | null) => setDraft((d) => (d ? { ...d, rest: r } : d)), [])

  useWakeLock(open && !result)

  const restInfo = useMemo(() => {
    if (!draft || !rest) return null
    const ex = draft.exercises[draft.current]
    if (!ex) return null
    const done = ex.sets.filter((x) => x.done).length
    const next = ex.sets.find((x) => !x.done)
    const after = draft.exercises[draft.current + 1]
    const nextTxt = next
      ? `prossima: ${next.reps || next.target || "?"} rip.${next.weight ? ` × ${next.weight} kg` : ""}`
      : after
        ? `poi: ${after.name}`
        : "ultimo esercizio"
    return `${ex.name} · ${done}/${ex.sets.length} serie · ${nextTxt}`
  }, [draft, rest])
  useRestNotifications(userId, rest, restInfo, Boolean(draft) && !result && !draft?.id)

  const makeCtx = useCallback(
    (overrides?: Partial<Ctx>): Ctx => {
      const date = overrides?.date ?? draft?.date ?? todayISO()
      const activePeriod = activeDeloadPeriod(date, deloadPeriods)
      return {
        recent,
        summaries,
        date,
        tree,
        planId: overrides?.planId ?? draft?.planId ?? planId,
        planDayId: overrides?.planDayId ?? draft?.planDayId ?? day?.id ?? null,
        planDayIds,
        deloadPeriods,
        isDeload: overrides?.isDeload ?? Boolean(activePeriod || phaseInfo.phase === "deload"),
        deloadPreset: overrides?.deloadPreset ?? extractDeloadPreset(activePeriod),
        phaseInfo,
      }
    },
    [draft?.date, draft?.planId, draft?.planDayId, deloadPeriods, recent, summaries, tree, planId, day?.id, planDayIds, phaseInfo],
  )

  const build = useCallback((): Draft | null => {
    const date = todayISO()
    const baseCtx = makeCtx({ date, planId, planDayId: day?.id ?? null })
    if (editId) {
      const w = detailQ.data
      if (!w) return null
      const editPeriod = activeDeloadPeriod(w.workout_date, deloadPeriods)
      const editIsDeload = isDeloadWorkout(w, deloadPeriods)
      const editPreset = extractDeloadPreset(editPeriod)
      return {
        version: 3,
        id: w.id,
        clientId: w.id,
        rest: null,
        date: w.workout_date,
        title: w.title,
        planId: w.plan_id ?? planId,
        planDayId: w.plan_day_id,
        startedAt: Date.now(),
        originalStartedAt: w.started_at ?? null,
        originalEndedAt: w.ended_at ?? null,
        notes: stripDeloadTag(w.notes),
        sessionRpe: num(w.session_rpe),
        duration: num(w.duration_min),
        current: 0,
        isDeload: editIsDeload,
        deloadPreset: editPreset,
        exercises: fromWorkout(w, {
          ...baseCtx,
          date: w.workout_date,
          planId: w.plan_id ?? planId,
          planDayId: w.plan_day_id,
          isDeload: editIsDeload,
          deloadPreset: editPreset,
        }),
      }
    }
    if (repeatId) {
      const w = detailQ.data
      if (!w) return null
      return {
        version: 3,
        id: null,
        clientId: newId(),
        rest: null,
        date,
        title: w.title,
        planId: w.plan_id ?? planId,
        planDayId: w.plan_day_id,
        startedAt: Date.now(),
        notes: "",
        sessionRpe: "",
        duration: "",
        current: 0,
        isDeload: baseCtx.isDeload,
        deloadPreset: baseCtx.deloadPreset,
        exercises: repeatWorkout(w, { ...baseCtx, planId: w.plan_id ?? planId, planDayId: w.plan_day_id }),
      }
    }
    return {
      version: 3,
      id: null,
      clientId: newId(),
      rest: null,
      date,
      title: day?.label ?? "Sessione libera",
      planId,
      planDayId: day?.id ?? null,
      startedAt: Date.now(),
      notes: "",
      sessionRpe: "",
      duration: "",
      current: 0,
      isDeload: baseCtx.isDeload,
      deloadPreset: baseCtx.deloadPreset,
      exercises: (day?.exercises ?? []).map((e) => fromPlan(e, baseCtx)),
    }
  }, [editId, repeatId, detailQ.data, day, planId, deloadPeriods, makeCtx])

  const buildRef = useRef(build)
  buildRef.current = build
  const draftRef = useRef(draft)
  draftRef.current = draft
  const openRef = useRef(open)
  openRef.current = open
  const warnedQuota = useRef(false)
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!open) {
      setResult(null)
      setDraft(null)
      setReadinessDismissed(false)
      return
    }
    const cur = draftRef.current
    if (cur && (cur.id === editId || (!editId && !cur.id))) return
    const saved = readDraft(userId, Boolean(editId))
    if (saved && (editId ? saved.id === editId : !saved.id)) {
      setDraft(saved)
      setRestored(true)
      return
    }
    if (!ready) return
    const d = buildRef.current()
    if (d) {
      setDraft(d)
      setRestored(false)
    }
  }, [open, editId, ready, userId])

  useEffect(() => {
    if (!open || !draft || result) return
    if (!writeDraftRaw(userId, draft, Boolean(draft.id)) && !warnedQuota.current) {
      warnedQuota.current = true
      toast.warning("Memoria del browser piena", { description: "La bozza non viene salvata sul dispositivo: non chiudere l'app fino alla fine." })
    }
  }, [draft, open, result, userId])

  useEffect(
    () => () => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current)
    },
    [],
  )

  const update = (fn: (d: Draft) => Draft) => setDraft((d) => (d ? fn(d) : d))
  const updateEx = (key: string, fn: (e: PExercise) => PExercise) => update((d) => ({ ...d, exercises: d.exercises.map((e) => (e.key === key ? fn(e) : e)) }))
  const updateSet = (key: string, i: number, patch: Partial<PSet>) => updateEx(key, (e) => ({ ...e, sets: e.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) }))

  const ex = draft?.exercises[draft.current] ?? null
  const totalSets = draft?.exercises.reduce((n, e) => n + e.sets.length, 0) ?? 0
  const doneSets = draft?.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0) ?? 0

  const muscleRecovery = useMemo(
    () => computeMuscleRecovery({ workouts: summaries, recent, today: todayISO(), health, deloadPeriods }),
    [summaries, recent, health, deloadPeriods],
  )

  const readinessAdvice = useMemo(() => {
    if (!draft || !ex || draft.id || ex.cardio) return null
    const targets = [ex.primary, ...ex.secondary].filter((m): m is Muscle => Boolean(m))
    if (targets.length === 0) return null
    return evaluateSessionReadiness({ targetMuscles: targets, recovery: muscleRecovery, health, isDeload: Boolean(draft.isDeload) })
  }, [draft, ex, muscleRecovery, health])

  const supersetPartners = useMemo(() => {
    if (!draft || !ex || ex.superset === null) return []
    return draft.exercises.filter((other) => other.key !== ex.key && other.superset === ex.superset).map((o) => o.name)
  }, [draft, ex])

  function go(i: number) {
    if (advanceTimer.current) {
      clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    if (!draft) return
    update((d) => ({ ...d, current: Math.max(0, Math.min(d.exercises.length - 1, i)) }))
    setShowCues(false)
  }

  function moveExercise(from: number, to: number) {
    update((d) => {
      if (to < 0 || to >= d.exercises.length || from === to) return d
      const next = [...d.exercises]
      const [moved] = next.splice(from, 1)
      if (!moved) return d
      next.splice(to, 0, moved)
      return { ...d, exercises: next, current: to }
    })
    playSound("tap")
  }

  function toggleSet(e: PExercise, i: number) {
    const s = e.sets[i]
    if (!s || !draft) return
    const done = !s.done
    const prev = previousSet(e.last, e.sets.map((x) => x.type), i)
    updateSet(e.key, i, {
      done,
      reps: done && !s.reps ? resolveRepsOnCheck(s, prev) : s.reps,
      weight: done && !s.weight && prev?.[1] ? num(prev[1]) : s.weight,
    })
    playSound(done ? "check" : "uncheck")
    if (!done) return

    const idx = draft.exercises.findIndex((x) => x.key === e.key)
    if (e.superset !== null) {
      const group = draft.exercises.map((x, j) => ({ x, j })).filter(({ x }) => x.superset === e.superset)
      const pos = group.findIndex(({ j }) => j === idx)
      const nextInGroup = group[pos + 1]
      if (nextInGroup) {
        update((d) => ({ ...d, current: nextInGroup.j }))
        return
      }
      const first = group[0]
      if (first && first.j !== idx && first.x.sets.some((x) => !x.done)) update((d) => ({ ...d, current: first.j }))
    }
    const restS = s.rest ?? e.rest
    if (restS > 0) {
      setRest({
        until: Date.now() + restS * 1000,
        total: restS,
        label: e.sets.slice(i + 1).find((x) => !x.done)?.label ?? draft.exercises[idx + 1]?.name ?? "Ultima serie fatta",
      })
    }
    const allDone = e.sets.every((x, j) => (j === i ? true : x.done))
    if (allDone && e.superset === null && idx < draft.exercises.length - 1) {
      if (advanceTimer.current) clearTimeout(advanceTimer.current)
      advanceTimer.current = setTimeout(() => go(idx + 1), 400)
    }
  }

  function replacePicked(p: PickedExercise, key: string) {
    const ctx = makeCtx({ isDeload: Boolean(draft?.isDeload), deloadPreset: draft?.deloadPreset ?? "standard" })
    update((d) => ({
      ...d,
      exercises: d.exercises.map((x) => {
        if (x.key !== key) return x
        const n = fromPicked(p, ctx)
        if (n.cardio || x.cardio) return { ...n, key: x.key }
        const sets = x.sets.map((st, i) => ({
          ...st,
          done: false,
          reps: "",
          rpe: "",
          weight: n.sets[Math.min(i, n.sets.length - 1)]?.weight ?? "",
        }))
        return { ...n, key: x.key, sets, rest: x.rest, superset: x.superset, repsMin: x.repsMin, repsMax: x.repsMax, setSchemeLabel: x.setSchemeLabel, technique: x.technique, notes: x.notes }
      }),
    }))
    toast.success(`Sostituito con ${p.name}`)
  }

  function addPicked(p: PickedExercise) {
    const ctx = makeCtx({ isDeload: Boolean(draft?.isDeload), deloadPreset: draft?.deloadPreset ?? "standard" })
    update((d) => ({ ...d, exercises: [...d.exercises, fromPicked(p, ctx)], current: d.exercises.length }))
    playSound("tap")
  }

  function applyAlternative(alt: ExerciseAlternative, key: string) {
    const resolved = resolveExercise(alt.code ?? "", alt.name)
    replacePicked({ code: resolved.code, name: alt.name, primary: resolved.primary, secondary: resolved.secondary, pattern: resolved.pattern }, key)
  }

  function copyLast(e: PExercise) {
    const t = e.sets.map((x) => x.type)
    updateEx(e.key, (x) => ({
      ...x,
      sets: x.sets.map((s, i) => {
        const p = previousSet(e.last, t, i)
        return s.done || !p ? s : { ...s, weight: isNum(p[1]) ? num(p[1]) : s.weight, reps: p[0] ? String(p[0]) : s.reps }
      }),
    }))
    playSound("tap")
  }

  function applyAdviceLoad(e: PExercise, weight: number) {
    updateEx(e.key, (x) => ({ ...x, sets: x.sets.map((s) => (s.done || s.type === 1 ? s : { ...s, weight: num(weight) })) }))
    playSound("tap")
    toast.success(`Applicato ${fmtKg(weight)} kg alle serie rimanenti`)
  }

  function copyBestSet(e: PExercise, weight: number | null, reps: number | null) {
    const targetIdx = e.sets.findIndex((s) => !s.done && s.type !== 1)
    if (targetIdx < 0) return toast.info("Tutte le serie di questo esercizio sono già completate")
    updateSet(e.key, targetIdx, {
      ...(isNum(weight) && weight > 0 ? { weight: num(weight) } : {}),
      ...(isNum(reps) && reps > 0 ? { reps: String(reps) } : {}),
    })
    playSound("tap")
    toast.success(`Copiata nella ${e.sets[targetIdx]?.label ?? "serie attiva"}`)
  }

  function copyBestSession(e: PExercise) {
    const best = e.bestInPlan
    if (!best) return
    const sessionSets = best.sessionSets
    if (sessionSets && sessionSets.length > 0) {
      updateEx(e.key, (x) => {
        let wIdx = 0
        return {
          ...x,
          sets: x.sets.map((s) => {
            if (s.type === 1) return s
            const src = sessionSets[Math.min(wIdx++, sessionSets.length - 1)]
            if (s.done || !src) return s
            return { ...s, weight: isNum(src[1]) && src[1] > 0 ? num(src[1]) : s.weight, reps: src[0] > 0 ? String(src[0]) : s.reps }
          }),
        }
      })
      playSound("tap")
      toast.success("Serie della sessione migliore replicate")
      return
    }
    copyBestSet(e, best.weight, best.reps)
  }

  function scaleUndoneByPct(pct: number, label: string) {
    update((d) => ({
      ...d,
      exercises: d.exercises.map((e) => ({
        ...e,
        sets: e.sets.map((s) => {
          if (s.done || s.type === 1) return s
          const w = parseDecimal(s.weight)
          if (!isNum(w) || w <= 0) return s
          const scaled = Math.max(0.5, Math.round((w * (1 - pct / 100)) / 0.5) * 0.5)
          return { ...s, weight: num(scaled) }
        }),
      })),
    }))
    setReadinessDismissed(true)
    playSound("tap")
    toast.success(label)
  }

  function scaleUndoneForDeload(preset: DeloadPreset = draft?.deloadPreset ?? "standard") {
    update((d) => ({
      ...d,
      exercises: d.exercises.map((e) => ({
        ...e,
        sets: e.sets.map((s) => {
          if (s.done || s.type === 1) return s
          const w = parseDecimal(s.weight)
          if (!isNum(w) || w <= 0) return s
          return { ...s, weight: num(deloadWeight(w, preset, e.name, e.cardio ? "cardio" : "")) }
        }),
      })),
    }))
    playSound("tap")
    toast.success(`Carichi scalati (${DELOAD_PRESETS[preset].description})`)
  }

  function requestFinish() {
    if (!draft || saving) return
    if (draft.id) void onFinish()
    else setAsk("finish")
  }

  async function onFinish() {
    if (!draft || saving) return
    const ticked = draft.exercises.some((e) => e.sets.some((s) => s.done))
    const clamp = (v: number | null, max: number) => (isNum(v) && v > 0 ? Math.min(v, max) : null)
    const exercises: WorkoutPayload["exercises"] = draft.exercises
      .map((e) => ({
        code: e.code,
        name: e.name,
        sets: e.cardio
          ? isNum(parseDecimal(e.minutes)) && (parseDecimal(e.minutes) as number) > 0
            ? [{ reps: null, weight_kg: null, duration_min: parseDecimal(e.minutes) as number }]
            : []
          : e.sets
              .filter((s) => !ticked || draft.id || s.done)
              .map((s) => ({ reps: parseDecimal(s.reps), weight_kg: parseDecimal(s.weight), rpe: parseDecimal(s.rpe), type: TYPE_NAME[s.type] }))
              .filter((s) => isNum(s.reps) && s.reps > 0)
              .map((s) => ({ reps: Math.min(Math.round(s.reps as number), 999), weight_kg: clamp(s.weight_kg, 999), rpe: clamp(s.rpe, 10), type: s.type })),
      }))
      .filter((e) => e.sets.length > 0)
    if (exercises.length === 0) {
      playSound("error")
      return toast.error("Nessuna serie da salvare", { description: "Inserisci le ripetizioni di almeno una serie." })
    }
    const elapsed = Math.round((Date.now() - draft.startedAt) / 60_000)
    const duration = parseDecimal(draft.duration)
    const minutes = isNum(duration) && duration > 0 ? Math.min(Math.round(duration), 600) : !draft.id && elapsed >= 1 && elapsed <= 300 ? elapsed : null
    const effectiveMin = minutes ?? 45
    const sessionRpe = clamp(parseDecimal(draft.sessionRpe), 10)
    const endedMs = Date.now()
    const startedAtIso = draft.id
      ? (draft.originalStartedAt ?? new Date(draft.startedAt || endedMs - effectiveMin * 60_000).toISOString())
      : new Date(draft.startedAt || endedMs - effectiveMin * 60_000).toISOString()
    const endedAtIso = draft.id ? (draft.originalEndedAt ?? new Date(endedMs).toISOString()) : new Date(endedMs).toISOString()
    const activityType = inferActivityType(exercises, draft.title)
    const estActiveKcal = estimateActiveKcal({ durationMin: effectiveMin, weightKg, sessionRpe, activityType })
    const isDeload = Boolean(draft.isDeload)
    const cleanNotes = stripDeloadTag(draft.notes)
    const hasDeloadPeriod = Boolean(activeDeloadPeriod(draft.date, deloadPeriods))
    const finalNotes = isDeload && !hasDeloadPeriod ? (cleanNotes ? `${DELOAD_NOTE_TAG} ${cleanNotes}` : DELOAD_NOTE_TAG) : cleanNotes || null
    const payload: WorkoutPayload & { id: string } = {
      id: draft.id ?? draft.clientId,
      is_new: !draft.id,
      workout_date: draft.date,
      plan_day_id: draft.planDayId,
      plan_id: draft.planId ?? null,
      title: draft.title.trim() || "Allenamento",
      duration_min: minutes,
      session_rpe: sessionRpe,
      notes: finalNotes,
      started_at: draft.id ? (draft.originalStartedAt ?? null) : startedAtIso,
      ended_at: draft.id ? (draft.originalEndedAt ?? null) : endedAtIso,
      activity_type: activityType,
      est_active_kcal: estActiveKcal,
      is_deload: isDeload,
      exercises,
    }
    setSaving(true)
    let queued = false
    try {
      try {
        if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("offline")
        await save.mutateAsync(payload)
      } catch (err) {
        if (!(isNetworkError(err) || (err instanceof Error && err.message === "offline")) || !queueWorkout(userId, payload)) throw err
        queued = true
      }
      const prs: string[] = []
      const changes: Result["changes"] = []
      let sets = 0
      let volume = 0
      for (const e of exercises) {
        const working = e.sets.filter((s) => s.type !== "warmup")
        sets += working.length
        volume += working.reduce((a, s) => a + (s.weight_kg ?? 0) * (s.reps ?? 0), 0)
        if (!isDeload) {
          const code = resolveExercise(e.code, e.name).code
          const best = Math.max(0, ...working.map((s) => e1rm(s.weight_kg, s.reps) ?? 0))
          const bestReps = Math.max(0, ...working.map((s) => s.reps ?? 0))
          const prevBest = bestSetInPlan(code, recent, summaries, { planId: draft.planId ?? null, planDayIds, excludeWorkoutId: draft.id ?? payload.id, deloadPeriods })
          if (prevBest?.kind === "load" && isNum(prevBest.e1rm) && best > prevBest.e1rm + 0.01) prs.push(e.name)
          else if (prevBest?.kind === "reps" && isNum(prevBest.reps) && bestReps > prevBest.reps) prs.push(e.name)
          const p = draft.exercises.find((x) => x.code === e.code)?.last
          const lastBest = p ? Math.max(0, ...p.sets.map((s) => e1rm(s[1], s[0]) ?? 0)) : 0
          if (best > 0 && lastBest > 0) changes.push({ name: e.name, pct: ((best - lastBest) / lastBest) * 100 })
        }
      }
      writeDraftRaw(userId, null, Boolean(draft.id))
      const startedAtLabel = formatLocalShortcutDate(startedAtIso)
      const activityLabel = APPLE_ACTIVITY_LABELS[activityType]
      const shortcutUrl = buildAppleFitnessShortcutUrl({
        id: payload.id,
        title: payload.title,
        date: startedAtLabel,
        startedAt: startedAtIso,
        endedAt: endedAtIso,
        durationMin: effectiveMin,
        activityType,
        appleActivity: activityLabel,
        activeKcal: estActiveKcal,
      })
      const onAppleDevice = typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent)
      let appleStatus: Result["appleStatus"] = "idle"
      if (!queued && autoLaunchApple && onAppleDevice) {
        appleStatus = "launched"
        window.location.href = shortcutUrl
      }
      playSound(prs.length ? "celebrate" : "success")
      if (openRef.current) {
        setResult({ minutes, durationMin: effectiveMin, sets, volume, prs, changes, queued, id: payload.id, kcal: estActiveKcal, startedAtLabel, activityLabel, shortcutUrl, appleStatus, isDeload })
      } else {
        toast.success("Allenamento salvato")
      }
    } catch (err) {
      playSound("error")
      toast.error("Salvataggio non riuscito", { description: `${err instanceof Error ? err.message : ""} La sessione resta salvata sul telefono: riprova.`.trim() })
    } finally {
      setSaving(false)
    }
  }

  function discard() {
    if (!ready) return
    writeDraftRaw(userId, null, Boolean(editId))
    setDraft(build())
    setRestored(false)
  }

  const showRpe = Boolean(draft?.showRpe)
  const gridCols = showRpe
    ? "grid-cols-[20px_minmax(0,1fr)_56px_48px_42px_42px] sm:grid-cols-[26px_minmax(0,1fr)_76px_64px_56px_48px]"
    : "grid-cols-[24px_minmax(0,1fr)_66px_58px_44px] sm:grid-cols-[28px_minmax(0,1fr)_84px_72px_48px]"
  const types = ex?.sets.map((s) => s.type) ?? []
  const activeSet = ex?.sets.findIndex((s) => !s.done) ?? -1
  const nextWeight = ex?.sets.find((s) => !s.done && s.type !== 1)?.weight
  const plates = ex && BARBELL_EXERCISES.has(ex.code) ? platesPerSide(parseDecimal(nextWeight ?? "") ?? 0) : null
  const sessionTonnage = useMemo(() => (draft ? computeSessionTonnage(draft.exercises) : { tonnageKg: 0, workingSetsDone: 0 }), [draft])
  const livePr = useMemo(() => (ex ? detectLivePr(ex) : { beaten: false, proximityPct: null, bestTodayE1rm: null, targetHint: null }), [ex])
  const coachCue = useMemo(() => {
    if (!draft || !ex || !autoCoachEnabled) return null
    return buildWorkoutCoachCue({
      exerciseName: ex.name,
      doneInExercise: ex.sets.filter((s) => s.done && s.type !== 1).length,
      totalInExercise: ex.sets.filter((s) => s.type !== 1).length,
      doneInSession: doneSets,
      totalInSession: totalSets,
      sessionTonnageKg: sessionTonnage.tonnageKg,
      isDeload: Boolean(draft.isDeload),
      isCardio: Boolean(ex.cardio),
      prStatus: livePr,
      tone: coachTone,
      experienceMode,
      sparkIndex: coachSpark,
    })
  }, [draft, ex, autoCoachEnabled, doneSets, totalSets, sessionTonnage.tonnageKg, livePr, coachTone, experienceMode, coachSpark])

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => (!o && saving ? undefined : onOpenChange(o))}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm" />
        <DialogPrimitive.Content
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed inset-0 z-50 flex flex-col bg-background outline-none sm:inset-4 sm:mx-auto sm:max-w-3xl sm:rounded-3xl sm:border sm:shadow-2xl"
        >
          <DialogPrimitive.Title className="sr-only">Allenamento in corso</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Registro delle serie con timer di recupero</DialogPrimitive.Description>

          {result ? (
            <ResultScreen
              result={result}
              autoLaunch={autoLaunchApple}
              onToggleAutoLaunch={setAutoLaunchApple}
              onLaunchApple={() => setResult((r) => (r ? { ...r, appleStatus: "launched" } : r))}
              onConfirmAppleSynced={() => {
                setResult((r) => (r ? { ...r, appleStatus: "synced" } : r))
                if (!result.queued) markAppleSynced.mutate(result.id)
                playSound("check")
              }}
              onClose={() => onOpenChange(false)}
              onEdit={() => {
                const id = result.id
                onOpenChange(false)
                setTimeout(() => useWorkoutSession.getState().start({ kind: "edit", id }), 80)
              }}
            />
          ) : !draft ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
              {detailQ.isError || (detailQ.fetchStatus === "paused" && !detailQ.data) ? (
                <>
                  <CloudOff className="size-8 text-muted-foreground" />
                  <p className="max-w-xs text-sm text-muted-foreground">
                    {detailQ.isError ? "Sessione non trovata: forse è stata eliminata." : "Questa sessione non è salvata sul dispositivo: serve la connessione per aprirla."}
                  </p>
                </>
              ) : (
                <LoaderCircle className="size-6 animate-spin text-muted-foreground" />
              )}
              <DialogPrimitive.Close asChild>
                <Button variant="outline" className="rounded-xl">
                  <X className="size-4" /> Chiudi
                </Button>
              </DialogPrimitive.Close>
            </div>
          ) : (
            <>
              <PlayerHeader
                draft={draft}
                doneSets={doneSets}
                totalSets={totalSets}
                restored={restored}
                saving={saving}
                onClose={() => (saving ? undefined : draft.id ? onOpenChange(false) : setAsk("close"))}
                onTitleChange={(title) => update((d) => ({ ...d, title }))}
                onDiscard={discard}
                onToggleDeload={() => {
                  const next = !draft.isDeload
                  update((d) => ({ ...d, isDeload: next }))
                  playSound("tap")
                  toast.info(next ? "Modalità scarico attivata" : "Modalità scarico disattivata", {
                    description: next ? "I pesi ridotti non influiranno su progressi o record." : undefined,
                  })
                }}
                onFinish={requestFinish}
                onSelectExercise={go}
                onMoveExercise={moveExercise}
                onOpenPicker={() => setPicker(true)}
              />

              <main className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4 sm:py-4">
                {!ex ? (
                  <div className="grid h-full place-items-center text-center">
                    <div>
                      <p className="text-sm text-muted-foreground">Sessione libera: aggiungi il primo esercizio.</p>
                      <Button className="mt-3 rounded-xl" onClick={() => setPicker(true)}>
                        <Plus className="size-4" /> Aggiungi esercizio
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <PlayerExerciseStage
                      userId={userId}
                      ex={ex}
                      supersetPartners={supersetPartners}
                      figure={figure}
                      sex={profile?.sex ?? null}
                      isPro={isPro}
                      isDeload={Boolean(draft.isDeload)}
                      deloadPreset={draft.deloadPreset ?? "standard"}
                      scopedPlan={Boolean(draft.planId)}
                      phaseInfo={phaseInfo}
                      showCues={showCues}
                      showPlates={showPlates}
                      showRpe={showRpe}
                      gridCols={gridCols}
                      types={types}
                      activeSet={activeSet}
                      plates={plates}
                      sessionTonnageKg={sessionTonnage.tonnageKg}
                      doneSets={doneSets}
                      totalSets={totalSets}
                      livePr={livePr}
                      coachCue={coachCue}
                      readinessAdvice={readinessAdvice}
                      readinessDismissed={readinessDismissed}
                      onToggleCues={() => setShowCues((v) => !v)}
                      onTogglePlates={() => setShowPlates((v) => !v)}
                      onApplyAlternative={(alt) => applyAlternative(alt, ex.key)}
                      onScaleDeload={() => scaleUndoneForDeload(draft.deloadPreset ?? "standard")}
                      onApplyReadinessDrop={(pct) => scaleUndoneByPct(pct, `Riduzione opt-in −${pct}% applicata alle serie rimanenti`)}
                      onDismissReadiness={() => setReadinessDismissed(true)}
                      onCopyLast={() => copyLast(ex)}
                      onCopyBestSet={(w, reps) => copyBestSet(ex, w, reps)}
                      onCopyBestSession={() => copyBestSession(ex)}
                      onApplyAdviceLoad={(weight) => applyAdviceLoad(ex, weight)}
                      onSparkCoach={() => {
                        setCoachSpark((s) => s + 1)
                        playSound("tap")
                      }}
                      onUpdateEx={updateEx}
                      onUpdateSet={updateSet}
                      onToggleSet={toggleSet}
                      onToggleRpe={() => update((d) => ({ ...d, showRpe: !d.showRpe }))}
                      onReplace={(key, muscle) => {
                        setReplacing({ key, muscle })
                        setPicker(true)
                      }}
                      onRemove={(key) =>
                        update((d) => ({
                          ...d,
                          exercises: d.exercises.filter((e) => e.key !== key),
                          current: Math.max(0, Math.min(d.current, d.exercises.length - 2)),
                        }))
                      }
                    />

                    {draft.current === draft.exercises.length - 1 && (
                      <PlayerSessionMetaFields
                        isEditing={Boolean(draft.id)}
                        duration={draft.duration}
                        sessionRpe={draft.sessionRpe}
                        notes={draft.notes}
                        onDurationChange={(duration) => update((d) => ({ ...d, duration }))}
                        onRpeChange={(sessionRpe) => update((d) => ({ ...d, sessionRpe }))}
                        onNotesChange={(notes) => update((d) => ({ ...d, notes }))}
                      />
                    )}
                  </>
                )}
              </main>

              <PlayerFooter
                rest={rest}
                onRestChange={setRest}
                current={draft.current}
                total={draft.exercises.length}
                isEditing={Boolean(draft.id)}
                saving={saving}
                onPrev={() => go(draft.current - 1)}
                onNext={() => go(draft.current + 1)}
                onFinish={requestFinish}
              />

              {ask && (
                <ConfirmSheet
                  kind={ask}
                  done={doneSets}
                  total={totalSets}
                  onCancel={() => setAsk(null)}
                  onFinish={() => {
                    setAsk(null)
                    void onFinish()
                  }}
                  onPause={() => {
                    setAsk(null)
                    onOpenChange(false)
                  }}
                  onDiscard={() => {
                    setAsk(null)
                    writeDraftRaw(userId, null)
                    setRest(null)
                    onOpenChange(false)
                    toast.info("Allenamento annullato", { description: "Nessuna serie è stata salvata." })
                  }}
                />
              )}
            </>
          )}
          <ExercisePicker
            open={picker}
            onOpenChange={(o) => {
              setPicker(o)
              if (!o) setReplacing(null)
            }}
            onPick={(p) => (replacing ? replacePicked(p, replacing.key) : addPicked(p))}
            initialMuscle={replacing?.muscle ?? null}
            title={replacing ? "Sostituisci esercizio" : undefined}
          />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
