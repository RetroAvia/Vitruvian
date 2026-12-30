"use client"

import { useMemo } from "react"

import type { BodyFigure } from "@/components/body/body-geometry"
import type { BodyMarker, MuscleTone } from "@/components/body/body-map"
import { MEDICAL_OUTCOME_LABELS } from "@/config/constants"
import { useBiometricReport } from "@/features/biometrics/hooks/use-biometric-report"
import { useHealthContext } from "@/features/advice/hooks/use-health-context"
import { bpClass, latestValue } from "@/features/medical/engine/analysis"
import { useRecentWorkoutDetails, useWorkouts } from "@/features/training/api/training"
import { MUSCLE_KEYS, VOLUME_ZONES, type Muscle } from "@/features/training/engine/catalog"
import { computeMuscleRecovery } from "@/features/training/engine/muscle-fatigue"
import { latestSites } from "@/features/training/engine/physique"
import { formatNumber, isNum, todayISO } from "@/lib/format"
import type { Checkup } from "@/types/domain"

function readNumericSites(raw: Checkup["all_sites"]): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v
  }
  return out
}

/** Dati leggeri per la sola anteprima mappa in Dashboard (evita il waterfall completo di useHealthContext). */
export function useBodyMapCardData() {
  const { report, profile, isPending } = useBiometricReport()

  const data = useMemo(() => {
    const latest = report?.latest ?? null
    if (!report || !latest) return null
    const chronological = report.chronological
    const { values: sites } = latestSites(chronological)

    // Variazione rispetto alla visita precedente con ciascuna circonferenza
    const deltas: Record<string, number> = {}
    const prev = chronological.length >= 2 ? chronological[chronological.length - 2] : null
    if (prev) {
      const prevSites = readNumericSites(prev.all_sites)
      for (const [code, curVal] of Object.entries(sites)) {
        const direct = prevSites[code]
        if (isNum(direct)) {
          deltas[code] = curVal - direct
          continue
        }
        const left = prevSites[`${code}_left`]
        const right = prevSites[`${code}_right`]
        const pair = [left, right].filter(isNum)
        if (pair.length > 0) {
          deltas[code] = curVal - pair.reduce((a, b) => a + b, 0) / pair.length
        }
      }
    }

    const figure: BodyFigure = profile?.sex === "female" ? "female" : "male"
    return { figure, sites, deltas, latest, latestBia: report.latestBia }
  }, [report, profile?.sex])

  return { data, isPending }
}

/** Tutti i dati della mappa corporea, calcolati una volta dalla cache condivisa. */
export function useBodyData() {
  const health = useHealthContext()
  const { input } = health
  const workoutsQ = useWorkouts()
  const recentQ = useRecentWorkoutDetails()

  const data = useMemo(() => {
    if (!input) return null
    const bio = input.bio
    const chronological = bio?.chronological ?? []
    const { values: sites } = latestSites(chronological)
    const tr = input.training
    const deltas: Record<string, number> = {}
    for (const g of tr?.physique.growth ?? []) deltas[g.site] = g.delta

    // volume per muscolo: allineato a physique.ts (almeno 4 sessioni e ≥60% del volume scheda)
    const loggedTotal = tr ? Object.values(tr.logged.perMuscle).reduce((a, b) => a + b, 0) : 0
    const planTotal = tr?.plan ? Object.values(tr.plan.perMuscle).reduce((a, b) => a + b, 0) : 0
    const useLogged = Boolean(tr && tr.logged.sessions >= 4 && (!tr.plan || loggedTotal >= planTotal * 0.6))
    const volume = tr ? (useLogged ? tr.logged.perMuscle : (tr.plan?.perMuscle ?? null)) : null
    const trainingTone: Partial<Record<Muscle, MuscleTone>> = {}
    const focusTone: Partial<Record<Muscle, MuscleTone>> = {}
    const labels: Partial<Record<Muscle, string>> = {}
    const weak = new Set(tr?.physique.weaknesses.map((w) => w.muscle) ?? [])
    for (const m of MUSCLE_KEYS) {
      const v = volume?.[m] ?? 0
      trainingTone[m] = v <= 0 ? "none" : v < VOLUME_ZONES.low ? "low" : v < VOLUME_ZONES.optimalMin ? "ok" : v > VOLUME_ZONES.high ? "high" : "optimal"
      focusTone[m] = weak.has(m) ? "weak" : v >= VOLUME_ZONES.optimalMin && v <= VOLUME_ZONES.optimalMax ? "strong" : "none"
      if (volume) labels[m] = `${formatNumber(v, v % 1 ? 1 : 0)} serie/settimana`
    }

    // recupero muscolare live (0–100%)
    const recovery = computeMuscleRecovery({
      workouts: workoutsQ.data ?? [],
      recent: recentQ.data ?? [],
      today: todayISO(),
      health: input.health ?? null,
    })
    const recoveryTone: Partial<Record<Muscle, MuscleTone>> = {}
    const recoveryLabels: Partial<Record<Muscle, string>> = {}
    for (const m of MUSCLE_KEYS) {
      const item = recovery[m]
      recoveryTone[m] =
        item.recoveryPct >= 80
          ? "optimal"
          : item.recoveryPct >= 55
            ? "ok"
            : item.recoveryPct >= 30
              ? "low"
              : "high"
      recoveryLabels[m] =
        item.estimatedReadyHours > 0
          ? `${item.recoveryPct}% recuperato · pronto tra ~${item.estimatedReadyHours}h`
          : `${item.recoveryPct}% recuperato · pronto`
    }

    const markers: BodyMarker[] = []
    const reports = input.medical?.reports ?? []
    const bpReport = reports.find((r) => r.measurements.some((m) => m.code === "systolic") && r.measurements.some((m) => m.code === "diastolic"))
    const sysVal = bpReport?.measurements.find((m) => m.code === "systolic")?.value ?? null
    const diaVal = bpReport?.measurements.find((m) => m.code === "diastolic")?.value ?? null
    const sys = isNum(sysVal) ? { value: sysVal } : latestValue(reports, "systolic")
    const dia = isNum(diaVal) ? { value: diaVal } : latestValue(reports, "diastolic")
    const hr = latestValue(reports, "heart_rate")
    const bp = sys && dia && (!bpReport || (isNum(sysVal) && isNum(diaVal))) ? bpClass(sys.value, dia.value) : null
    const ecg = input.medical?.latestByKind.get("ecg") ?? null
    if (bp || hr || ecg) {
      const bad = bp?.cls === "hypertension" || ecg?.outcome === "abnormal"
      const watch = bp?.cls === "elevated" || ecg?.outcome === "borderline"
      markers.push({
        id: "heart",
        view: "front",
        at: [110, 98],
        tone: bad ? "danger" : watch ? "warn" : "gain",
        label: [bp && sys && dia ? `Pressione ${sys.value}/${dia.value}` : null, hr ? `FC ${hr.value} bpm` : null, ecg ? `ECG: ${(MEDICAL_OUTCOME_LABELS[ecg.outcome] ?? ecg.outcome).toLowerCase()}` : null].filter(Boolean).join(" · "),
      })
    }
    const labs = input.labs
    if (labs?.latestDate) {
      const out = labs.series.filter((s) => s.latest.date === labs.latestDate && (s.latest.flag === "high" || s.latest.flag === "low"))
      markers.push({ id: "labs", view: "front", at: [57, 198], tone: out.length === 0 ? "gain" : out.length <= 2 ? "warn" : "danger", label: out.length ? `Analisi: ${out.map((s) => s.name).join(", ")} fuori range` : "Analisi nella norma" })
    }

    const figure: BodyFigure = input.profile?.sex === "female" ? "female" : "male"
    return { figure, sites, deltas, trainingTone, focusTone, recoveryTone, recovery, recoveryLabels, labels, markers, volume, bp, sys, dia, hr, ecg }
  }, [input, workoutsQ.data, recentQ.data])

  return { ...health, body: data }
}

export function fmtDelta(v: number | null | undefined, digits = 1) {
  if (!isNum(v) || Math.abs(v) < 10 ** -digits / 2) return null
  return `${v > 0 ? "+" : "−"}${formatNumber(Math.abs(v), digits)}`
}
