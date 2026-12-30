/**
 * Motore periodizzazione a mesocicli (3–12 settimane).
 * Gestisce progressione settimanale Accumulo -> Intensificazione -> Picco -> Scarico,
 * avanzamento live del blocco attivo e report di fine mesociclo confrontabile.
 * Funzioni pure: zero side effect, zero API esterne.
 */
import { daysBetween, isNum, shiftISO } from "@/lib/format"

import type { WorkoutSummary } from "../types"
import { resolveExercise } from "./analysis"

export type MesocycleGoal = "hypertrophy" | "strength" | "recomp" | "fat_loss" | "peak"
export type MesocyclePhase = "accumulation" | "intensification" | "peak" | "deload"
export type MesocycleStatus = "active" | "completed" | "archived"

export interface TrainingMesocycle {
  id: string
  user_id?: string
  plan_id: string | null
  name: string
  goal: MesocycleGoal
  weeks_total: number
  deload_week: number | null
  start_date: string
  end_date: string | null
  status: MesocycleStatus
  notes: string | null
  created_at?: string
  updated_at?: string
}

export interface MesocycleWeekPlan {
  week: number
  phase: MesocyclePhase
  phaseLabel: string
  targetRir: string
  volumeCue: string
  isDeload: boolean
}

export interface MesocycleProgress {
  currentWeek: number
  weeksTotal: number
  currentPhase: MesocycleWeekPlan
  weeks: MesocycleWeekPlan[]
  completionPct: number
  plannedEndDate: string
  sessionsDone: number
  sessionsTarget: number
  adherencePct: number
  totalTonnageKg: number
  avgRpe: number | null
  isFinished: boolean
}

export interface MesocycleExerciseDelta {
  code: string
  name: string
  startE1rm: number
  endE1rm: number
  deltaKg: number
  deltaPct: number
}

export interface MesocycleReport {
  mesocycle: TrainingMesocycle
  sessionsCount: number
  targetSessions: number
  adherencePct: number
  totalTonnageKg: number
  totalSets: number
  avgRpe: number | null
  topProgressions: MesocycleExerciseDelta[]
  vsPrevious: {
    prevName: string
    tonnageDeltaPct: number | null
    adherenceDeltaPct: number
    sessionsDelta: number
  } | null
}

export const MESOCYCLE_GOAL_LABELS: Record<MesocycleGoal, string> = {
  hypertrophy: "Ipertrofia",
  strength: "Forza",
  recomp: "Ricomposizione",
  fat_loss: "Definizione",
  peak: "Picco",
}

export const MESOCYCLE_PHASE_LABELS: Record<MesocyclePhase, string> = {
  accumulation: "Accumulo",
  intensification: "Intensificazione",
  peak: "Picco",
  deload: "Scarico",
}

export function mesocycleEndDate(startDate: string, weeksTotal: number): string {
  return shiftISO(startDate, Math.max(1, weeksTotal) * 7 - 1)
}

export function buildMesocycleWeeks(weeksTotal: number, deloadWeek: number | null, goal: MesocycleGoal): MesocycleWeekPlan[] {
  const total = Math.max(3, Math.min(12, Math.round(weeksTotal)))
  const deload = deloadWeek && deloadWeek >= 2 && deloadWeek <= total ? Math.round(deloadWeek) : null
  const workWeeks = deload ? total - 1 : total

  const out: MesocycleWeekPlan[] = []
  let workIdx = 0
  for (let w = 1; w <= total; w++) {
    if (deload === w) {
      out.push({
        week: w,
        phase: "deload",
        phaseLabel: MESOCYCLE_PHASE_LABELS.deload,
        targetRir: "RIR 4+",
        volumeCue: "−40% volume · recupero",
        isDeload: true,
      })
      continue
    }

    workIdx++
    const ratio = workWeeks > 1 ? (workIdx - 1) / (workWeeks - 1) : 1
    let phase: MesocyclePhase
    let targetRir: string
    let volumeCue: string

    if (goal === "strength" || goal === "peak") {
      if (ratio < 0.45) {
        phase = "accumulation"
        targetRir = "RIR 3"
        volumeCue = "Volume base · tecnica"
      } else if (ratio < 0.8) {
        phase = "intensification"
        targetRir = "RIR 2"
        volumeCue = "Carichi in salita"
      } else {
        phase = "peak"
        targetRir = "RIR 0–1"
        volumeCue = "Intensità massima"
      }
    } else if (ratio < 0.45) {
      phase = "accumulation"
      targetRir = workIdx === 1 ? "RIR 3" : "RIR 2"
      volumeCue = workIdx === 1 ? "MEV · base" : "MAV · +volume"
    } else if (ratio < 0.85) {
      phase = "intensification"
      targetRir = "RIR 1–2"
      volumeCue = "MAV–MRV · progressione"
    } else {
      phase = "peak"
      targetRir = "RIR 0–1"
      volumeCue = "MRV · ultimi spinti"
    }

    out.push({
      week: w,
      phase,
      phaseLabel: MESOCYCLE_PHASE_LABELS[phase],
      targetRir,
      volumeCue,
      isDeload: false,
    })
  }
  return out
}

function workoutsInWindow(workouts: WorkoutSummary[], start: string, end: string): WorkoutSummary[] {
  return workouts.filter((w) => w.workout_date >= start && w.workout_date <= end)
}

function avgRpeOf(workouts: WorkoutSummary[]): number | null {
  const vals = workouts.map((w) => w.session_rpe).filter((v): v is number => isNum(v) && v > 0)
  if (vals.length === 0) return null
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10
}

export function computeMesocycleProgress(
  meso: TrainingMesocycle,
  workouts: WorkoutSummary[],
  today: string,
  plannedSessionsPerWeek = 4,
): MesocycleProgress {
  const weeks = buildMesocycleWeeks(meso.weeks_total, meso.deload_week, meso.goal)
  const plannedEndDate = meso.end_date ?? mesocycleEndDate(meso.start_date, meso.weeks_total)
  const elapsedDays = Math.max(0, daysBetween(meso.start_date, today))
  const totalDays = Math.max(1, meso.weeks_total * 7)
  const currentWeek = Math.max(1, Math.min(meso.weeks_total, Math.floor(elapsedDays / 7) + 1))
  const currentPhase = weeks[currentWeek - 1] ?? weeks[weeks.length - 1]!
  const completionPct = Math.max(0, Math.min(100, Math.round((Math.min(elapsedDays + 1, totalDays) / totalDays) * 100)))

  const inBlock = workoutsInWindow(workouts, meso.start_date, today < plannedEndDate ? today : plannedEndDate)
  const sessionsPerWeek = Math.max(1, plannedSessionsPerWeek)
  const sessionsTarget = Math.max(1, meso.weeks_total * sessionsPerWeek)
  const expectedByNow = Math.max(1, Math.min(sessionsTarget, currentWeek * sessionsPerWeek))
  const adherencePct = Math.min(100, Math.round((inBlock.length / expectedByNow) * 100))
  const totalTonnageKg = Math.round(inBlock.reduce((acc, w) => acc + (Number(w.total_volume) || 0), 0))

  return {
    currentWeek,
    weeksTotal: meso.weeks_total,
    currentPhase,
    weeks,
    completionPct,
    plannedEndDate,
    sessionsDone: inBlock.length,
    sessionsTarget,
    adherencePct,
    totalTonnageKg,
    avgRpe: avgRpeOf(inBlock),
    isFinished: today > plannedEndDate || meso.status === "completed",
  }
}

export function computeMesocycleReport(
  meso: TrainingMesocycle,
  workouts: WorkoutSummary[],
  plannedSessionsPerWeek = 4,
  prevMeso?: TrainingMesocycle | null,
): MesocycleReport {
  const end = meso.end_date ?? mesocycleEndDate(meso.start_date, meso.weeks_total)
  const blockWorkouts = workoutsInWindow(workouts, meso.start_date, end).sort((a, b) => a.workout_date.localeCompare(b.workout_date))
  const targetSessions = Math.max(1, meso.weeks_total * Math.max(1, plannedSessionsPerWeek))
  const adherencePct = Math.min(100, Math.round((blockWorkouts.length / targetSessions) * 100))
  const totalTonnageKg = Math.round(blockWorkouts.reduce((acc, w) => acc + (Number(w.total_volume) || 0), 0))
  const totalSets = blockWorkouts.reduce((acc, w) => acc + (Number(w.total_sets) || 0), 0)

  // Confronto e1RM tra prima metà (prime occorrenze) e picco/seconda metà del blocco
  const exPoints = new Map<string, { name: string; points: Array<{ date: string; e1rm: number }> }>()
  for (const w of blockWorkouts) {
    if (w.is_deload) continue
    for (const s of w.summary) {
      if (!isNum(s.e1rm) || s.e1rm <= 0) continue
      const resolved = resolveExercise(s.c, s.n)
      const entry = exPoints.get(resolved.code) ?? { name: s.n, points: [] }
      entry.points.push({ date: w.workout_date, e1rm: s.e1rm })
      exPoints.set(resolved.code, entry)
    }
  }

  const topProgressions: MesocycleExerciseDelta[] = []
  for (const [code, { name, points }] of exPoints.entries()) {
    if (points.length < 2) continue
    const startE1rm = points[0]!.e1rm
    const endE1rm = Math.max(...points.slice(Math.floor(points.length / 2)).map((p) => p.e1rm))
    const deltaKg = Math.round((endE1rm - startE1rm) * 10) / 10
    const deltaPct = startE1rm > 0 ? Math.round(((endE1rm - startE1rm) / startE1rm) * 1000) / 10 : 0
    topProgressions.push({ code, name, startE1rm: Math.round(startE1rm * 10) / 10, endE1rm: Math.round(endE1rm * 10) / 10, deltaKg, deltaPct })
  }
  topProgressions.sort((a, b) => b.deltaPct - a.deltaPct)

  let vsPrevious: MesocycleReport["vsPrevious"] = null
  if (prevMeso && prevMeso.id !== meso.id) {
    const prevEnd = prevMeso.end_date ?? mesocycleEndDate(prevMeso.start_date, prevMeso.weeks_total)
    const prevWs = workoutsInWindow(workouts, prevMeso.start_date, prevEnd)
    const prevTarget = Math.max(1, prevMeso.weeks_total * Math.max(1, plannedSessionsPerWeek))
    const prevAdherence = Math.min(100, Math.round((prevWs.length / prevTarget) * 100))
    const prevTonnage = prevWs.reduce((acc, w) => acc + (Number(w.total_volume) || 0), 0)
    vsPrevious = {
      prevName: prevMeso.name,
      tonnageDeltaPct: prevTonnage > 0 ? Math.round(((totalTonnageKg - prevTonnage) / prevTonnage) * 1000) / 10 : null,
      adherenceDeltaPct: adherencePct - prevAdherence,
      sessionsDelta: blockWorkouts.length - prevWs.length,
    }
  }

  return {
    mesocycle: meso,
    sessionsCount: blockWorkouts.length,
    targetSessions,
    adherencePct,
    totalTonnageKg,
    totalSets,
    avgRpe: avgRpeOf(blockWorkouts),
    topProgressions: topProgressions.slice(0, 5),
    vsPrevious,
  }
}
