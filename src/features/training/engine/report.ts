/** Punto d'ingresso del motore allenamento. */
import type { Insight } from "@/features/biometrics/engine/insights"
import { getActivePeriodContext } from "@/features/calendar/engine/holidays"
import type { HealthMetric, MetricSummary } from "@/features/health/engine/health"
import { daysBetween, formatNumber, isNum, shiftISO } from "@/lib/format"
import type { CalendarPeriod, Checkup, WellbeingCheckin } from "@/types/domain"

import type { TrainingTree, Workout, WorkoutSummary } from "../types"
import {
  countPausedDaysInRange,
  exerciseProgress,
  loggedVolume,
  plannedDay,
  planVolume,
  recentPrs,
  streakWeeks,
  type ExerciseProgress,
  type LoggedVolume,
  type PlanVolume,
} from "./analysis"
import { evaluateDeloadNeed, weekOverlapsDeload, type DeloadAssessment } from "./deload"
import type { TrainingPhase } from "./phase"
import { analyzePhysique, type PhysiqueAnalysis } from "./physique"

export interface TrainingReport {
  tree: TrainingTree | null
  plan: PlanVolume | null
  logged: LoggedVolume
  progress: ExerciseProgress[]
  prs: ExerciseProgress[]
  physique: PhysiqueAnalysis
  today: ReturnType<typeof plannedDay>
  streak: number
  streakProtected: boolean
  streakProtectionLabel: string | null
  /** % sessioni svolte rispetto a quelle previste (4 settimane) */
  adherence: number | null
  deload: DeloadAssessment
  insights: Insight[]
  hasData: boolean
}

export function analyzeTraining(input: {
  tree: TrainingTree | null
  workouts: WorkoutSummary[]
  chronological: Checkup[]
  today: string
  sex?: "male" | "female" | null
  deloadPeriods?: CalendarPeriod[]
  recent?: Workout[]
  phase?: TrainingPhase | null
  health?: Record<HealthMetric, MetricSummary> | null
  checkins?: WellbeingCheckin[]
}): TrainingReport {
  const { tree, workouts, chronological, today, deloadPeriods = [], recent = [], phase = null, health = null, checkins = [] } = input
  const plan = tree && tree.days.length > 0 ? planVolume(tree) : null
  const logged = loggedVolume(workouts, today, 4, deloadPeriods)
  const progress = exerciseProgress(workouts, today, { deloadPeriods })
  const prs = recentPrs(progress, today, 30)
  const physique = analyzePhysique({ chronological, plan, logged, progress, sex: input.sex })
  const target = plan?.sessionsPerWeek ?? 0
  const firstWorkout = workouts.reduce<string | null>((min, w) => (!min || w.workout_date < min ? w.workout_date : min), null)
  // la costanza si misura solo da quando usi il registro (niente penalità per scarico o periodi protetti)
  const trackedWeeks = firstWorkout ? Math.min(4, Math.max(1, Math.ceil((daysBetween(firstWorkout, today) + 1) / 7))) : 0
  let protectedWeeksInWindow = 0
  let nonProtectedSessionsInWindow = 0
  for (let i = 0; i < trackedWeeks; i++) {
    const start = shiftISO(today, -(i + 1) * 7 + 1)
    const end = shiftISO(today, -i * 7)
    const ws = workouts.filter((w) => w.workout_date >= start && w.workout_date <= end)
    const isProtected =
      weekOverlapsDeload(start, end, workouts, deloadPeriods) ||
      (countPausedDaysInRange(start, end, deloadPeriods).hasTrainingPause && ws.length < target)
    if (isProtected) protectedWeeksInWindow++
    else nonProtectedSessionsInWindow += ws.length
  }
  const activeTrackedWeeks = Math.max(0, trackedWeeks - protectedWeeksInWindow)
  const adherence =
    target > 0 && trackedWeeks > 0
      ? activeTrackedWeeks === 0
        ? 100
        : Math.min(100, Math.round((nonProtectedSessionsInWindow / (target * activeTrackedWeeks)) * 100))
      : null
  const periodCtx = getActivePeriodContext(today, deloadPeriods)
  const streakProtectionLabel = periodCtx.active.find((p) => p.pause_streaks)?.label ?? null

  const deload = evaluateDeloadNeed({
    today,
    workouts,
    recent,
    periods: deloadPeriods,
    progress,
    plannedSetsPerWeek: plan?.totalSets ?? null,
    phase,
    health,
    checkins,
  })

  const insights: Insight[] = []
  if (adherence !== null && trackedWeeks >= 2) {
    insights.push(
      adherence >= 85
        ? { id: "adherence", kind: "strength", title: `Costanza ${adherence}%`, detail: `${formatNumber(logged.sessionsPerWeek, 1)} sessioni a settimana su ${target} previste.` }
        : { id: "adherence", kind: adherence < 60 ? "alert" : "watch", title: `Costanza ${adherence}%`, detail: `${formatNumber(logged.sessionsPerWeek, 1)} sessioni a settimana su ${target} previste: la regolarità conta più del programma perfetto.` },
    )
  }
  const stalled = progress.filter((p) => p.status === "stall" && p.sessions >= 4).slice(0, 4)
  if (stalled.length > 0) {
    insights.push({
      id: "stall",
      kind: "watch",
      title: `${stalled.length === 1 ? "Un esercizio fermo" : `${stalled.length} esercizi fermi`} da oltre 5 settimane`,
      detail: `${stalled.map((p) => p.name).join(", ")}. Prova a cambiare intervallo di ripetizioni, aggiungere una serie o fare una settimana di scarico.`,
    })
  }
  const regress = progress.filter((p) => p.status === "regress" && p.sessions >= 4)
  if (regress.length >= 2) {
    insights.push({ id: "regress", kind: "alert", title: "Carichi in calo su più esercizi", detail: `${regress.map((p) => p.name).join(", ")}: possibile affaticamento accumulato, sonno o calorie insufficienti.` })
  }
  if (isNum(logged.avgRpe) && logged.avgRpe >= 8.8 && logged.sessions >= 6) {
    insights.push({ id: "rpe", kind: "watch", title: `Sessioni molto dure (RPE medio ${formatNumber(logged.avgRpe, 1)})`, detail: "Allenarsi sempre vicino al limite aumenta la fatica: programma una settimana di scarico ogni 4–8 settimane." })
  }
  // settimane consecutive di allenamento pieno (escludendo le settimane di scarico)
  const straight = deload.weeksSinceDeload
  const fatigue = stalled.length + regress.length >= 2 || (isNum(logged.avgRpe) && logged.avgRpe >= 8.5)
  if (!deload.activePeriod && (deload.level === "recommended" || deload.level === "urgent" || (straight >= 6 && (fatigue || straight >= 10)))) {
    insights.push({
      id: "deload",
      kind: deload.level === "urgent" || fatigue ? "watch" : "info",
      title: straight >= 5 ? `${straight} settimane di fila senza scarico` : deload.headline,
      detail: `${deload.summary} Usa il pannello Scarico per attivarlo senza intaccare i progressi.`,
    })
  }
  if (prs.length > 0) {
    insights.push({ id: "prs", kind: "strength", title: `${prs.length} ${prs.length === 1 ? "record personale" : "record personali"} nell'ultimo mese`, detail: prs.slice(0, 4).map((p) => p.name).join(", ") + "." })
  }
  const cardio = Math.max(logged.cardioMinPerWeek, plan?.cardioMin ?? 0)
  if ((plan || logged.sessions > 0) && cardio < 60) {
    insights.push({ id: "cardio", kind: "info", title: `Cardio: ${formatNumber(cardio, 0)} minuti a settimana`, detail: "L'OMS consiglia 150 minuti di attività moderata: 2–3 camminate veloci o uscite in bici migliorano cuore, recupero e consumo calorico." })
  }
  for (const b of physique.balance.filter((x) => x.tone === "warn")) insights.push({ id: `bal-${b.key}`, kind: "watch", title: b.title, detail: b.detail })
  for (const a of physique.asymmetries.filter((x) => x.relevant)) {
    insights.push({ id: `asym-${a.site}`, kind: "watch", title: `${a.label}: lato ${a.weaker} più piccolo di ${formatNumber(a.diff, 1)} cm`, detail: "Inserisci esercizi monolaterali (manubri, affondi) partendo dal lato debole e senza fare più ripetizioni con l'altro." })
  }

  const order = { alert: 0, watch: 1, strength: 2, info: 3 } as const
  insights.sort((a, b) => order[a.kind] - order[b.kind])

  return {
    tree,
    plan,
    logged,
    progress,
    prs,
    physique,
    today: plannedDay(tree ?? undefined, workouts, today),
    streak: streakWeeks(workouts, today, target || 3, deloadPeriods),
    streakProtected: periodCtx.pauseStreaks,
    streakProtectionLabel,
    adherence,
    deload,
    insights,
    hasData: Boolean(plan) || workouts.length > 0,
  }
}
