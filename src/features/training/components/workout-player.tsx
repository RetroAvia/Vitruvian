"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import {
  BatteryCharging,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Disc2,
  Flame,
  Info,
  LoaderCircle,
  Plus,
  RefreshCw,
  Repeat2,
  RotateCcw,
  ShieldCheck,
  Trophy,
  X,
} from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { MuscleFigure } from "@/components/body/muscle-figure"
import { Emoji } from "@/components/shared/emoji"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { parseDecimal } from "@/features/checkups/schemas/checkup-form"
import { buildWorkoutCoachCue, computeSessionTonnage, detectLivePr } from "@/features/coach/engine/auto-coach"
import { useProfile } from "@/features/profile/api/profile"
import { isNum, todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"
import type { CalendarPeriod } from "@/types/domain"

import { useMarkWorkoutAppleSynced, useSaveWorkout, useWorkoutDetail } from "../api/training"
import {
  APPLE_ACTIVITY_LABELS,
  buildAppleFitnessShortcutUrl,
  estimateActiveKcal,
  formatLocalShortcutDate,
  inferActivityType,
} from "../engine/apple-fitness"
import { bestSetInPlan, e1rm, exerciseEmoji, previousSet, resolveExercise } from "../engine/analysis"
import { MUSCLES, type Muscle } from "../engine/catalog"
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
import { exerciseCues } from "../engine/exercise-info"
import type { TrainingPhaseInfo } from "../engine/phase"
import { BARBELL_EXERCISES, platesPerSide, resolveRepsOnCheck, TECHNIQUES } from "../engine/techniques"
import { useRestNotifications } from "../session/rest-push"
import { isNetworkError, newId, queueWorkout, writeDraftRaw } from "../session/storage"
import { useWorkoutSession } from "../session/workout-session"
import type { TrainingDay, TrainingTree, Workout, WorkoutPayload, WorkoutSummary } from "../types"
import { ExercisePicker, type PickedExercise } from "./exercise-picker"
import { PlateCalculator } from "./plate-calculator"
import { Elapsed, RestTimer, useWakeLock, type RestState } from "./player-timers"
import { BestInPlanCard, CoachProgressionCard, LastTime } from "./player/player-cards"
import { ConfirmSheet, ResultScreen } from "./player/player-dialogs"
import { PlayerSetList } from "./player/player-set-list"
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
  /** false finché i dati per costruire la sessione (es. scheda di oggi) non sono pronti */
  ready?: boolean
  day: TrainingDay | null
  tree?: TrainingTree | null
  planId?: string | null
  planDayIds?: Set<string>
  deloadPeriods?: CalendarPeriod[]
  phaseInfo: TrainingPhaseInfo
  weightKg?: number | null
  editId: string | null
  repeatId?: string | null
  recent: Workout[]
  summaries: WorkoutSummary[]
}) {
  const { data: profile } = useProfile()
  const figure = profile?.sex === "female" ? "female" : "male"
  const autoLaunchApple = useUiStore((s) => s.autoLaunchAppleFitness)
  const setAutoLaunchApple = useUiStore((s) => s.setAutoLaunchAppleFitness)
  const experienceMode = useUiStore((s) => s.experienceMode)
  const coachTone = useUiStore((s) => s.coachTone)
  const autoCoachEnabled = useUiStore((s) => s.autoCoachEnabled)
  const save = useSaveWorkout()
  const markAppleSynced = useMarkWorkoutAppleSynced()
  const detailQ = useWorkoutDetail(open ? (editId ?? repeatId) : null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [restored, setRestored] = useState(false)
  const [saving, setSaving] = useState(false)
  /** foglio di conferma: concludere o chiudere/annullare */
  const [ask, setAsk] = useState<"finish" | "close" | null>(null)
  const rest = draft?.rest ?? null
  const setRest = useCallback((r: RestState | null) => setDraft((d) => (d ? { ...d, rest: r } : d)), [])
  const [picker, setPicker] = useState(false)
  /** esercizio da sostituire (macchina occupata): chiave nel registro */
  const [replacing, setReplacing] = useState<{ key: string; muscle: Muscle | null } | null>(null)
  const [showCues, setShowCues] = useState(false)
  const [showPlates, setShowPlates] = useState(false)
  const [coachSpark, setCoachSpark] = useState(0)
  const [result, setResult] = useState<Result | null>(null)

  useWakeLock(open && !result)

  // notifiche sul blocco schermo: esercizio, serie fatte e prossima serie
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

  const build = useCallback((): Draft | null => {
    const date = todayISO()
    const activePeriod = activeDeloadPeriod(date, deloadPeriods)
    const defaultDeload = Boolean(activePeriod) || phaseInfo.phase === "deload"
    const defaultPreset = extractDeloadPreset(activePeriod)
    const baseCtx: Ctx = {
      recent,
      summaries,
      date,
      tree,
      planId,
      planDayId: day?.id ?? null,
      planDayIds,
      deloadPeriods,
      isDeload: defaultDeload,
      deloadPreset: defaultPreset,
      phaseInfo,
    }
    if (editId) {
      const w = detailQ.data
      if (!w) return null
      const editPeriod = activeDeloadPeriod(w.workout_date, deloadPeriods)
      const editIsDeload = isDeloadWorkout(w, deloadPeriods)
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
        deloadPreset: extractDeloadPreset(editPeriod),
        exercises: fromWorkout(w, {
          ...baseCtx,
          date: w.workout_date,
          planId: w.plan_id ?? planId,
          planDayId: w.plan_day_id,
          isDeload: editIsDeload,
          deloadPreset: extractDeloadPreset(editPeriod),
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
        isDeload: defaultDeload,
        deloadPreset: defaultPreset,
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
      isDeload: defaultDeload,
      deloadPreset: defaultPreset,
      exercises: (day?.exercises ?? []).map((e) => fromPlan(e, baseCtx)),
    }
  }, [editId, repeatId, detailQ.data, day, tree, planId, planDayIds, deloadPeriods, phaseInfo, recent, summaries])

  const buildRef = useRef(build)
  buildRef.current = build
  const draftRef = useRef(draft)
  draftRef.current = draft

  // apertura: bozza in corso (solo nuove sessioni) o costruzione dalla scheda
  useEffect(() => {
    if (!open) {
      setResult(null)
      setDraft(null)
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

  // salvataggio continuo della bozza (anche timer di recupero e posizione), modifiche comprese
  const warnedQuota = useRef(false)
  useEffect(() => {
    if (!open || !draft || result) return
    if (!writeDraftRaw(userId, draft, Boolean(draft.id)) && !warnedQuota.current) {
      warnedQuota.current = true
      toast.warning("Memoria del browser piena", { description: "La bozza non viene salvata sul dispositivo: non chiudere l'app fino alla fine." })
    }
  }, [draft, open, result, userId])

  // il risultato di un salvataggio concluso a registro chiuso non deve ricomparire
  const openRef = useRef(open)
  openRef.current = open
  const pillsRef = useRef<HTMLDivElement | null>(null)
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current)
  }, [])

  // centra automaticamente la pillola dell'esercizio attivo nello scroll orizzontale su telefono
  const currentExIdx = draft?.current ?? -1
  useEffect(() => {
    if (currentExIdx < 0 || !pillsRef.current) return
    const el = pillsRef.current.querySelector<HTMLElement>(`[data-ex-pill="${currentExIdx}"]`)
    el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" })
  }, [currentExIdx])

  const update = (fn: (d: Draft) => Draft) => setDraft((d) => (d ? fn(d) : d))
  const updateEx = (key: string, fn: (e: PExercise) => PExercise) => update((d) => ({ ...d, exercises: d.exercises.map((e) => (e.key === key ? fn(e) : e)) }))
  const updateSet = (key: string, i: number, patch: Partial<PSet>) => updateEx(key, (e) => ({ ...e, sets: e.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) }))

  const ex = draft?.exercises[draft.current] ?? null
  const totalSets = draft?.exercises.reduce((n, e) => n + e.sets.length, 0) ?? 0
  const doneSets = draft?.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0) ?? 0

  function go(i: number) {
    if (advanceTimer.current) {
      clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    if (!draft) return
    update((d) => ({ ...d, current: Math.max(0, Math.min(d.exercises.length - 1, i)) }))
    setShowCues(false)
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

    // superserie: passa subito all'esercizio collegato, recupero solo a fine giro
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
    if (restS > 0) setRest({ until: Date.now() + restS * 1000, total: restS, label: e.sets.slice(i + 1).find((x) => !x.done)?.label ?? draft.exercises[idx + 1]?.name ?? "Ultima serie fatta" })
    // tutte le serie fatte → esercizio successivo
    const allDone = e.sets.every((x, j) => (j === i ? true : x.done))
    if (allDone && e.superset === null && idx < draft.exercises.length - 1) {
      if (advanceTimer.current) clearTimeout(advanceTimer.current)
      advanceTimer.current = setTimeout(() => go(idx + 1), 400)
    }
  }

  /** Sostituisce un esercizio non ancora iniziato mantenendo serie, ripetizioni e recuperi della scheda. */
  function replacePicked(p: PickedExercise, key: string) {
    const ctx: Ctx = {
      recent,
      summaries,
      date: draft?.date ?? todayISO(),
      tree,
      planId: draft?.planId ?? planId,
      planDayId: draft?.planDayId ?? null,
      planDayIds,
      deloadPeriods,
      isDeload: Boolean(draft?.isDeload),
      deloadPreset: draft?.deloadPreset ?? "standard",
      phaseInfo,
    }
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
        return {
          ...n,
          key: x.key,
          sets,
          rest: x.rest,
          superset: x.superset,
          repsMin: x.repsMin,
          repsMax: x.repsMax,
          setSchemeLabel: x.setSchemeLabel,
          technique: x.technique,
          notes: x.notes,
        }
      }),
    }))
    toast.success(`Sostituito con ${p.name}`)
  }

  function addPicked(p: PickedExercise) {
    const ctx: Ctx = {
      recent,
      summaries,
      date: draft?.date ?? todayISO(),
      tree,
      planId: draft?.planId ?? planId,
      planDayId: draft?.planDayId ?? null,
      planDayIds,
      deloadPeriods,
      isDeload: Boolean(draft?.isDeload),
      deloadPreset: draft?.deloadPreset ?? "standard",
      phaseInfo,
    }
    update((d) => ({ ...d, exercises: [...d.exercises, fromPicked(p, ctx)], current: d.exercises.length }))
    playSound("tap")
  }

  /** "Fine": chiede conferma (un tocco per sbaglio non chiude la sessione); le modifiche si salvano subito */
  function requestFinish() {
    if (!draft || saving) return
    if (draft.id) void onFinish()
    else setAsk("finish")
  }

  async function onFinish() {
    if (!draft || saving) return
    // se hai spuntato le serie fatte, si salvano solo quelle (le altre erano solo precompilate)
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
      toast.error("Nessuna serie da salvare", { description: "Inserisci le ripetizioni di almeno una serie." })
      return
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
    const estActiveKcal = estimateActiveKcal({
      durationMin: effectiveMin,
      weightKg,
      sessionRpe,
      activityType,
    })
    const isDeload = Boolean(draft.isDeload)
    const cleanNotes = stripDeloadTag(draft.notes)
    const hasDeloadPeriod = Boolean(activeDeloadPeriod(draft.date, deloadPeriods))
    const finalNotes =
      isDeload && !hasDeloadPeriod
        ? cleanNotes
          ? `${DELOAD_NOTE_TAG} ${cleanNotes}`
          : DELOAD_NOTE_TAG
        : cleanNotes || null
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
        // senza rete la sessione resta sul telefono e parte da sola appena torna la connessione
        if (!(isNetworkError(err) || (err instanceof Error && err.message === "offline")) || !queueWorkout(userId, payload)) throw err
        queued = true
      }
      // riepilogo: record nella scheda attuale e confronto con l'ultima volta (in scarico niente false regressioni/record)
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
          const prevBest = bestSetInPlan(code, recent, summaries, {
            planId: draft.planId ?? null,
            planDayIds,
            excludeWorkoutId: draft.id ?? payload.id,
            deloadPeriods,
          })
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
        setResult({
          minutes,
          durationMin: effectiveMin,
          sets,
          volume,
          prs,
          changes,
          queued,
          id: payload.id,
          kcal: estActiveKcal,
          startedAtLabel,
          activityLabel,
          shortcutUrl,
          appleStatus,
          isDeload,
        })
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

  /** Copia carichi e ripetizioni della volta precedente in tutte le serie non ancora fatte. */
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

  /** Applica il carico consigliato dal Coach alle serie allenanti non ancora completate. */
  function applyAdviceLoad(e: PExercise, weight: number) {
    updateEx(e.key, (x) => ({
      ...x,
      sets: x.sets.map((s) => (s.done || s.type === 1 ? s : { ...s, weight: num(weight) })),
    }))
    playSound("tap")
    toast.success(`Applicato ${fmtKg(weight)} kg alle serie rimanenti`)
  }

  /** Copia una singola serie migliore (kg × rip.) nella serie attiva corrente. */
  function copyBestSet(e: PExercise, weight: number | null, reps: number | null) {
    const targetIdx = e.sets.findIndex((s) => !s.done && s.type !== 1)
    if (targetIdx < 0) {
      toast.info("Tutte le serie di questo esercizio sono già completate")
      return
    }
    updateSet(e.key, targetIdx, {
      ...(isNum(weight) && weight > 0 ? { weight: num(weight) } : {}),
      ...(isNum(reps) && reps > 0 ? { reps: String(reps) } : {}),
    })
    playSound("tap")
    toast.success(`Copiata nella ${e.sets[targetIdx]?.label ?? "serie attiva"}`)
  }

  /** Replica tutte le serie della sessione migliore (o la serie record se le altre non sono presenti). */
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
            const src = sessionSets[Math.min(wIdx, sessionSets.length - 1)]
            wIdx++
            if (s.done || !src) return s
            return {
              ...s,
              weight: isNum(src[1]) && src[1] > 0 ? num(src[1]) : s.weight,
              reps: src[0] > 0 ? String(src[0]) : s.reps,
            }
          }),
        }
      })
      playSound("tap")
      toast.success("Serie della sessione migliore replicate")
      return
    }
    copyBestSet(e, best.weight, best.reps)
  }

  /** Scala le serie allenanti non ancora completate per lo scarico (−15% default). */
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
              onLaunchApple={() => {
                setResult((r) => (r ? { ...r, appleStatus: "launched" } : r))
              }}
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
              {/* Barra superiore */}
              <header className="border-b px-3 pb-2.5 pt-[calc(env(safe-area-inset-top)+0.5rem)] sm:px-4 sm:pb-3 sm:pt-4">
                <div className="flex items-center gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => (saving ? undefined : draft.id ? onOpenChange(false) : setAsk("close"))}
                    disabled={saving}
                    className="grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-accent"
                    aria-label={draft.id ? "Chiudi la modifica (resta salvata come bozza)" : "Pausa o annulla l'allenamento"}
                  >
                    <X className="size-5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <input
                      value={draft.title}
                      onChange={(e) => update((d) => ({ ...d, title: e.target.value }))}
                      aria-label="Titolo della sessione"
                      className="w-full truncate bg-transparent text-base font-semibold outline-none"
                    />
                    <p className="text-xs text-muted-foreground">
                      {draft.id ? "Modifica" : <Elapsed since={draft.startedAt} />} · {doneSets}/{totalSets} serie
                      {restored && (
                        <button type="button" onClick={discard} className="ml-2 inline-flex items-center gap-1 text-neon">
                          <RotateCcw className="size-3" /> {draft.id ? "annulla modifiche" : "ricomincia"}
                        </button>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-pressed={Boolean(draft.isDeload)}
                    onClick={() => {
                      const next = !draft.isDeload
                      update((d) => ({ ...d, isDeload: next }))
                      playSound("tap")
                      toast.info(next ? "Modalità scarico attivata" : "Modalità scarico disattivata", {
                        description: next ? "I pesi ridotti non influiranno su progressi o record." : undefined,
                      })
                    }}
                    title="Segna questa sessione come scarico (non abbassa progressi, 1RM o streak)"
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border px-2 text-[11px] font-medium transition-colors sm:px-2.5 sm:text-xs",
                      draft.isDeload
                        ? "border-bia/50 bg-bia/15 text-bia"
                        : "border-border text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <BatteryCharging className="size-3.5" />
                    <span>Scarico</span>
                  </button>
                  <Button className="h-9 rounded-xl px-3 sm:px-4" onClick={requestFinish} disabled={saving}>
                    {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
                    {draft.id ? "Salva" : "Fine"}
                  </Button>
                </div>
                <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-muted sm:mt-3">
                  <div className="h-full rounded-full bg-neon transition-[width] duration-500" style={{ width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }} />
                </div>
                {/* Esercizi */}
                <div ref={pillsRef} className="no-scrollbar -mx-3 mt-2.5 flex gap-1.5 overflow-x-auto px-3 sm:-mx-4 sm:mt-3 sm:px-4">
                  {draft.exercises.map((e, i) => {
                    const d = e.sets.filter((s) => s.done).length
                    const complete = e.cardio ? Boolean(e.minutes) : d === e.sets.length && d > 0
                    return (
                      <button
                        key={e.key}
                        data-ex-pill={i}
                        type="button"
                        onClick={() => go(i)}
                        className={cn(
                          "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors active:scale-95",
                          i === draft.current ? "border-neon/50 bg-neon/10 text-neon" : complete ? "border-gain/30 text-gain" : "text-muted-foreground",
                        )}
                      >
                        {complete && <Check className="size-3" />}
                        {e.superset !== null && <span className="text-[10px] text-bia">SS{e.superset}</span>}
                        <Emoji e={exerciseEmoji(e.code, e.name, { muscle_primary: e.primary, pattern: e.cardio ? "cardio" : undefined })} className="mr-0" />
                        <span className="max-w-[140px] truncate">{e.name}</span>
                        {!e.cardio && e.sets.length > 0 && !complete && <span className="tabular opacity-70">{d}/{e.sets.length}</span>}
                      </button>
                    )
                  })}
                  <button type="button" onClick={() => setPicker(true)} className="flex h-8 shrink-0 items-center gap-1 rounded-full border border-dashed px-3 text-xs text-muted-foreground hover:text-foreground">
                    <Plus className="size-3" /> Esercizio
                  </button>
                </div>
              </header>

              {/* Esercizio corrente */}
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
                          {ex.technique !== "straight" && (
                            <span className="rounded-full bg-bia/15 px-2 py-0.5 text-[11px] font-medium text-bia" title={TECHNIQUES[ex.technique].description}>
                              {TECHNIQUES[ex.technique].label}
                            </span>
                          )}
                          {ex.setSchemeLabel ? (
                            <span className="rounded-full bg-accent/60 px-2 py-0.5 text-[11px]">{ex.setSchemeLabel} rip.</span>
                          ) : (
                            ex.repsMin && <span className="rounded-full bg-accent/60 px-2 py-0.5 text-[11px]">{ex.repsMin}{ex.repsMax && ex.repsMax !== ex.repsMin ? `–${ex.repsMax}` : ""} rip.</span>
                          )}
                          {!ex.cardio && <span className="rounded-full bg-accent/60 px-2 py-0.5 text-[11px]">recupero {Math.floor(ex.rest / 60)}:{String(ex.rest % 60).padStart(2, "0")}</span>}
                          <button type="button" onClick={() => setShowCues((v) => !v)} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-neon hover:bg-neon/10">
                            <Info className="size-3" /> Tecnica
                          </button>
                          {!ex.cardio && (
                            <button
                              type="button"
                              onClick={() => setShowPlates((v) => !v)}
                              className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] hover:bg-neon/10", showPlates ? "bg-neon/15 text-neon" : "text-muted-foreground")}
                            >
                              <Disc2 className="size-3" /> Dischi
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {showCues && (
                      <ul className="animate-page-in surface-inset space-y-1 rounded-xl p-3 text-xs">
                        {exerciseCues(ex.code, resolveExercise(ex.code, ex.name).pattern).map((c) => (
                          <li key={c}>• {c}</li>
                        ))}
                        {ex.technique !== "straight" && <li className="pt-1 text-muted-foreground">{TECHNIQUES[ex.technique].description}</li>}
                        {ex.notes && <li className="pt-1 italic text-muted-foreground">{ex.notes}</li>}
                      </ul>
                    )}

                    {showPlates && !ex.cardio && (
                      <PlateCalculator
                        key={ex.key}
                        initialTargetKg={parseDecimal(ex.sets.find((s) => !s.done)?.weight ?? ex.sets[0]?.weight ?? "")}
                        sex={profile?.sex ?? null}
                      />
                    )}

                    {ex.alternatives && ex.alternatives.length > 0 && !ex.sets.some((s) => s.done) && (
                      <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-bia/[0.06] px-3 py-2 text-xs ring-1 ring-inset ring-bia/20">
                        <span className="font-medium text-bia">Varianti scheda:</span>
                        {ex.alternatives.map((alt, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              const resolved = resolveExercise(alt.code ?? "", alt.name)
                              replacePicked(
                                {
                                  code: resolved.code,
                                  name: alt.name,
                                  primary: resolved.primary,
                                  secondary: resolved.secondary,
                                  pattern: resolved.pattern,
                                },
                                ex.key,
                              )
                            }}
                            title={alt.reason ?? alt.muscle_focus ?? "Sostituisci solo nella seduta di oggi"}
                            className="inline-flex items-center gap-1 rounded-lg bg-background/70 px-2 py-0.5 text-[11px] font-medium hover:bg-bia/15"
                          >
                            <Repeat2 className="size-3 text-bia" /> {alt.name}
                            {alt.muscle_focus ? <span className="text-muted-foreground">({alt.muscle_focus})</span> : null}
                          </button>
                        ))}
                      </div>
                    )}

                    {draft.isDeload && (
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
                            onClick={() => scaleUndoneForDeload(draft.deloadPreset ?? "standard")}
                            className="shrink-0 rounded-lg bg-background/70 px-2 py-1 text-[11px] font-medium text-bia ring-1 ring-inset ring-bia/30 hover:bg-bia/15"
                          >
                            Scala −{DELOAD_PRESETS[draft.deloadPreset ?? "standard"].loadDropPct}% serie rimanenti
                          </button>
                        )}
                      </div>
                    )}

                    {/* 1. Ultima volta nella scheda attuale (carichi reali serie per serie) */}
                    {ex.last && !ex.cardio && <LastTime last={ex.last} onCopy={() => copyLast(ex)} />}

                    {/* 2. Migliore di sempre in questa scheda (serie esatta + replica 1-tap) */}
                    {ex.bestInPlan && !ex.cardio && (
                      <BestInPlanCard
                        best={ex.bestInPlan}
                        scoped={Boolean(draft.planId)}
                        onCopyBestSet={(w, reps) => copyBestSet(ex, w, reps)}
                        onCopyBestSession={() => copyBestSession(ex)}
                      />
                    )}

                    {/* 3. Consiglio del Coach fase-consapevole & rilevamento stallo */}
                    {ex.progression && (
                      <CoachProgressionCard
                        progression={ex.progression}
                        phaseInfo={phaseInfo}
                        onApply={
                          isNum(ex.progression.suggestedWeight)
                            ? () => applyAdviceLoad(ex, ex.progression!.suggestedWeight!)
                            : undefined
                        }
                      />
                    )}

                    {/* Live Auto-Coach Banner */}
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
                              coachCue.accent === "gain"
                                ? "text-gain"
                                : coachCue.accent === "warn"
                                  ? "text-warn"
                                  : coachCue.accent === "bia"
                                    ? "text-bia"
                                    : "text-neon",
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
                          onClick={() => {
                            setCoachSpark((s) => s + 1)
                            playSound("tap")
                          }}
                          aria-label="Nuova frase del coach"
                          className="grid size-7 shrink-0 place-items-center rounded-lg border border-border/60 bg-background/50 text-muted-foreground transition-colors hover:text-foreground"
                        >
                          <RefreshCw className="size-3" />
                        </button>
                      </div>
                    )}

                    {/* Pro Live Telemetry Strip */}
                    {experienceMode === "pro" && !ex.cardio && (
                      <div className="grid grid-cols-3 gap-2">
                        <div className="surface-inset rounded-xl px-2.5 py-2">
                          <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Volume live</p>
                          <p className="mt-0.5 font-mono text-xs font-semibold tabular text-foreground sm:text-sm">
                            {sessionTonnage.tonnageKg.toLocaleString("it-IT")} kg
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
                        <Input inputMode="decimal" value={ex.minutes} onChange={(e) => updateEx(ex.key, (x) => ({ ...x, minutes: e.target.value }))} className="h-12 w-28 rounded-xl text-center text-lg tabular" />
                        {(ex.last?.durationMin ?? ex.last?.sets[0]?.[0]) ? <span className="text-xs text-muted-foreground">ultima volta {ex.last?.durationMin ?? ex.last?.sets[0]?.[0]} min</span> : null}
                      </label>
                    ) : (
                      <PlayerSetList
                        ex={ex}
                        isDeload={Boolean(draft.isDeload)}
                        showRpe={showRpe}
                        gridCols={gridCols}
                        types={types}
                        activeSet={activeSet}
                        plates={plates}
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
                    )}

                    {draft.current === draft.exercises.length - 1 && (
                      <div className="grid gap-2 border-t pt-4 sm:grid-cols-[120px_120px_1fr]">
                        <label className="space-y-1 text-xs text-muted-foreground">
                          Durata (min)
                          <Input inputMode="numeric" value={draft.duration} placeholder={draft.id ? "" : "automatica"} onChange={(e) => update((d) => ({ ...d, duration: e.target.value.replace(/[^\d]/g, "") }))} className="h-10 rounded-xl tabular" />
                        </label>
                        <label className="space-y-1 text-xs text-muted-foreground">
                          Fatica (1–10)
                          <Input inputMode="decimal" value={draft.sessionRpe} onChange={(e) => update((d) => ({ ...d, sessionRpe: e.target.value }))} className="h-10 rounded-xl tabular" />
                        </label>
                        <label className="space-y-1 text-xs text-muted-foreground">
                          Note
                          <Input value={draft.notes} onChange={(e) => update((d) => ({ ...d, notes: e.target.value }))} className="h-10 rounded-xl" placeholder="Sensazioni, sonno, dolori…" />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </main>

              {/* Barra inferiore */}
              <footer className="space-y-2 border-t px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3">
                {rest && <RestTimer rest={rest} onChange={setRest} />}
                <div className="flex gap-2">
                  <Button variant="outline" className="h-12 flex-1 rounded-xl" onClick={() => go(draft.current - 1)} disabled={draft.current === 0}>
                    <ChevronLeft className="size-4" /> Precedente
                  </Button>
                  {draft.current < draft.exercises.length - 1 ? (
                    <Button variant="outline" className="h-12 flex-1 rounded-xl" onClick={() => go(draft.current + 1)}>
                      Successivo <ChevronRight className="size-4" />
                    </Button>
                  ) : (
                    <Button className="h-12 flex-1 rounded-xl" onClick={requestFinish} disabled={saving}>
                      <Check className="size-4" /> {draft.id ? "Salva modifiche" : "Termina allenamento"}
                    </Button>
                  )}
                </div>
              </footer>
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
