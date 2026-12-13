"use client"

import { useMemo } from "react"

import { useBiometricReport } from "@/features/biometrics/hooks/use-biometric-report"
import { useCalendarPeriods } from "@/features/checkin/api/checkin"
import { useOnline } from "@/lib/use-online"

import { useRecentWorkoutDetails } from "../api/training"
import { WorkoutPlayer } from "../components/workout-player"
import { useTraining } from "../hooks/use-training"
import { useTrainingPhase } from "../hooks/use-training-phase"
import { useWorkoutSession } from "./workout-session"

/** Collega il registro ai dati (caricato solo alla prima apertura: zero costo altrove). */
export function WorkoutContainer({ userId }: { userId: string }) {
  const open = useWorkoutSession((s) => s.open)
  const request = useWorkoutSession((s) => s.request)
  const close = useWorkoutSession((s) => s.close)
  const online = useOnline()
  const { report: bio } = useBiometricReport()
  const { report, planId, workouts, isPending } = useTraining()
  const recentQ = useRecentWorkoutDetails()
  const periodsQ = useCalendarPeriods()
  const phaseInfo = useTrainingPhase()

  // "oggi": giorno previsto; nei giorni di riposo il prossimo in programma; fatto → sessione libera
  const today = report?.today
  const day =
    request.kind === "day" ? request.day : request.kind === "today" && today && !today.doneToday ? (today.rest ? (today.next ?? null) : today.day) : null
  // offline le richieste restano in pausa: si parte con quello che c'è in cache
  const ready = !online || (!isPending && !recentQ.isPending)

  const activePlanId = day?.plan_id ?? planId ?? null
  const planDayIds = useMemo(
    () => new Set((report?.tree?.days ?? []).map((d) => d.id)),
    [report?.tree?.days],
  )

  return (
    <WorkoutPlayer
      userId={userId}
      open={open}
      onOpenChange={(o) => !o && close()}
      ready={ready}
      day={day}
      tree={report?.tree ?? null}
      planId={activePlanId}
      planDayIds={planDayIds}
      deloadPeriods={periodsQ.data ?? []}
      phaseInfo={phaseInfo}
      weightKg={bio?.latest?.weight_kg ?? null}
      editId={request.kind === "edit" ? request.id : null}
      repeatId={request.kind === "repeat" ? request.id : null}
      recent={recentQ.data ?? []}
      summaries={workouts}
    />
  )
}
