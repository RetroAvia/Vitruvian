"use client"

import { useMemo } from "react"

import { useBiometricReport } from "@/features/biometrics/hooks/use-biometric-report"
import { useCalendarPeriods, useCheckins } from "@/features/checkin/api/checkin"
import { useHealthDays } from "@/features/health/api/health"
import { summarizeHealth } from "@/features/health/engine/health"
import { todayISO } from "@/lib/format"

import { useRecentWorkoutDetails, useTrainingPlans, useTrainingTree, useWorkouts } from "../api/training"
import { analyzeTraining } from "../engine/report"
import { useTrainingPhase } from "./use-training-phase"

/** Scheda attiva + riepiloghi delle sessioni + misure → report allenamento (cache condivisa). */
export function useTraining(selectedPlanId?: string | null) {
  const plansQ = useTrainingPlans()
  const plans = plansQ.data ?? []
  const planId = selectedPlanId && plans.some((p) => p.id === selectedPlanId) ? selectedPlanId : (plans.find((p) => p.is_active)?.id ?? null)
  const treeQ = useTrainingTree(planId)
  const workoutsQ = useWorkouts()
  const recentQ = useRecentWorkoutDetails()
  const periodsQ = useCalendarPeriods()
  const checkinsQ = useCheckins()
  const healthQ = useHealthDays()
  const phaseInfo = useTrainingPhase()
  const { report: bio, profile, isPending: bioPending } = useBiometricReport()

  const isPending = plansQ.isPending || workoutsQ.isPending || bioPending || (Boolean(planId) && treeQ.isPending)
  const error = plansQ.error ?? treeQ.error ?? workoutsQ.error

  const report = useMemo(() => {
    if (isPending) return null
    const today = todayISO()
    return analyzeTraining({
      tree: planId ? (treeQ.data ?? null) : null,
      workouts: workoutsQ.data ?? [],
      chronological: bio?.chronological ?? [],
      today,
      sex: profile?.sex ?? null,
      deloadPeriods: periodsQ.data ?? [],
      recent: recentQ.data ?? [],
      phase: phaseInfo.phase,
      health: summarizeHealth(healthQ.data ?? [], today),
      checkins: checkinsQ.data ?? [],
    })
  }, [isPending, planId, treeQ.data, workoutsQ.data, bio, profile?.sex, periodsQ.data, recentQ.data, phaseInfo.phase, healthQ.data, checkinsQ.data])

  return { report, plans, planId, workouts: workoutsQ.data ?? [], periods: periodsQ.data ?? [], isPending, error }
}
