"use client"

import { useMemo } from "react"

import { useCalendarPeriods } from "@/features/checkin/api/checkin"
import { forecastGoals } from "@/features/biometrics/engine/forecast"
import { useBiometricReport } from "@/features/biometrics/hooks/use-biometric-report"
import { useHealthDays } from "@/features/health/api/health"
import { summarizeHealth } from "@/features/health/engine/health"
import { useLabResults } from "@/features/labs/api/labs"
import { analyzeLabs } from "@/features/labs/engine/report"
import { useDietPlans, usePlanTree } from "@/features/nutrition/api/nutrition"
import { energyBalance } from "@/features/nutrition/engine/balance"
import { foodProfile } from "@/features/nutrition/engine/foods"
import { todayISO } from "@/lib/format"

import { useWorkouts } from "../api/training"
import { detectTrainingPhase, type TrainingPhaseInfo } from "../engine/phase"

/** Calcola la fase di allenamento attuale dai dati reali già in cache. */
export function useTrainingPhase(): TrainingPhaseInfo {
  const { report: bio, profile } = useBiometricReport()
  const workoutsQ = useWorkouts()
  const healthQ = useHealthDays()
  const labsQ = useLabResults()
  const periodsQ = useCalendarPeriods()
  const dietPlansQ = useDietPlans()
  const activeDiet = (dietPlansQ.data ?? []).find((p) => p.is_active) ?? null
  const dietTreeQ = usePlanTree(activeDiet?.id ?? null)

  return useMemo(() => {
    const today = todayISO()
    const tree = activeDiet ? dietTreeQ.data : undefined
    const food = tree ? foodProfile(tree.days) : null
    const planKcal = tree?.plan.target_kcal ?? (food?.avgKcal ? Math.round(food.avgKcal) : null)
    const balance = bio ? energyBalance(planKcal, bio.energy.tdee, bio.energy.bmr) : null
    const labs = labsQ.data && labsQ.data.length > 0 ? analyzeLabs(labsQ.data, profile) : null
    const forecasts = bio ? forecastGoals(bio, profile, today) : []

    return detectTrainingPhase({
      profile,
      latestCheckup: bio?.latest ?? null,
      recompType: bio?.lastRecomp?.type ?? null,
      forecasts,
      balance,
      labs,
      health: summarizeHealth(healthQ.data ?? [], today),
      workouts: workoutsQ.data ?? [],
      deloadPeriods: periodsQ.data ?? [],
      today,
    })
  }, [profile, bio, activeDiet, dietTreeQ.data, labsQ.data, healthQ.data, workoutsQ.data, periodsQ.data])
}
