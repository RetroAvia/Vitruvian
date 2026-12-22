/**
 * Motore fase-consapevole & rilevamento stallo/progressione (Fase 1):
 *  - Inferisce o legge la fase attuale dell'atleta (Massa, Definizione,
 *    Ricomposizione, Mantenimento, Scarico) incrociando profilo, bilancio calorico,
 *    BIA/previsioni, analisi del sangue, Apple Salute e RPE recente.
 *  - Valuta stalli e progressioni di ogni esercizio STRETTAMENTE dentro la scheda
 *    attiva, distinguendo uno stallo da fatica (deload/recupero) da uno stallo
 *    meccanico/di carico, e adattando i suggerimenti alla fase (in definizione
 *    mantenere i carichi è già un successo).
 */
import type { EnergyBalance } from "@/features/nutrition/engine/balance"
import type { HealthMetric, MetricSummary } from "@/features/health/engine/health"
import type { LabReportSummary } from "@/features/labs/engine/report"
import type { GoalForecast } from "@/features/biometrics/engine/forecast"
import type { RecompType } from "@/features/biometrics/engine/recomposition"
import { formatNumber, isNum, shiftISO } from "@/lib/format"
import type { CalendarPeriod, Checkup, Profile } from "@/types/domain"

import type { CompactSet, SchemeStep, Workout, WorkoutSummary } from "../types"
import { e1rm, resolveExercise, workoutBelongsToPlan } from "./analysis"
import { activeDeloadPeriod, DELOAD_PRESETS, deloadWeight, extractDeloadPreset, isDeloadWorkout, type DeloadPreset } from "./deload"
import { formatSetScheme, roundLoadForEquipment } from "./techniques"

export type TrainingPhase = "bulk" | "cut" | "recomp" | "maintenance" | "deload"
export type TrainingPhasePref = "auto" | TrainingPhase

export const TRAINING_PHASE_LABELS: Record<TrainingPhasePref, string> = {
  auto: "Automatica (dai tuoi dati)",
  bulk: "Massa (surplus)",
  cut: "Definizione (cut)",
  recomp: "Ricomposizione",
  maintenance: "Mantenimento",
  deload: "Scarico (deload)",
}

export const PHASE_SHORT_LABELS: Record<TrainingPhase, string> = {
  bulk: "Massa",
  cut: "Definizione",
  recomp: "Ricomposizione",
  maintenance: "Mantenimento",
  deload: "Scarico",
}

export type RecoveryStatus = "optimal" | "caution" | "fatigued"

export interface TrainingPhaseInfo {
  phase: TrainingPhase
  source: "manual" | "inferred"
  confidence: "high" | "medium" | "low"
  label: string
  summary: string
  drivers: string[]
  recoveryStatus: RecoveryStatus
  fatigueSignals: string[]
}

export interface PhaseDetectionInput {
  profile: (Profile & { training_phase?: string | null }) | null
  latestCheckup?: Checkup | null
  recompType?: RecompType | null
  forecasts?: GoalForecast[]
  balance?: EnergyBalance | null
  labs?: LabReportSummary | null
  health?: Record<HealthMetric, MetricSummary> | null
  workouts?: WorkoutSummary[]
  deloadPeriods?: CalendarPeriod[]
  today: string
}

function assessRecovery(input: PhaseDetectionInput): { status: RecoveryStatus; signals: string[] } {
  const signals: string[] = []
  let penalty = 0
  const hs = input.health

  if (hs) {
    // summarizeHealth restituisce sleep_min già convertito in ORE tramite metricValue()
    const sleepHours = hs.sleep_min?.avg7
    if (isNum(sleepHours) && sleepHours < 6.5) {
      penalty += 2
      signals.push(`Sonno breve (${formatNumber(sleepHours, 1)} h media 7g)`)
    } else if (isNum(sleepHours) && sleepHours < 7.0) {
      penalty += 1
      signals.push(`Sonno migliorabile (${formatNumber(sleepHours, 1)} h media 7g)`)
    }
    const hrv7 = hs.hrv_ms?.avg7
    const hrv28 = hs.hrv_ms?.avg28
    if (isNum(hrv7) && isNum(hrv28) && hrv28 > 0 && hrv7 < hrv28 * 0.85) {
      penalty += 2
      signals.push(`HRV in calo (${Math.round(hrv7)} ms vs ${Math.round(hrv28)} ms)`)
    }
    const rhr7 = hs.resting_hr?.avg7
    const rhr28 = hs.resting_hr?.avg28
    if (isNum(rhr7) && isNum(rhr28) && rhr7 >= rhr28 + 4) {
      penalty += 1
      signals.push(`FC a riposo rialzata (+${Math.round(rhr7 - rhr28)} bpm)`)
    }
  }

  if (input.labs) {
    const checkLow = ["ferritin", "hemoglobin", "vitamin_d", "vit_d", "tsh"]
    for (const s of input.labs.series) {
      if (checkLow.includes(s.code) && (s.latest.flag === "low" || (s.code === "tsh" && s.latest.flag === "high"))) {
        penalty += 1
        signals.push(`${s.name} fuori range`)
      }
    }
  }

  const from14 = shiftISO(input.today, -14)
  const rpes = (input.workouts ?? [])
    .filter((w) => w.workout_date >= from14 && !isDeloadWorkout(w, input.deloadPeriods) && isNum(w.session_rpe))
    .map((w) => w.session_rpe as number)
  if (rpes.length >= 3) {
    const avgRpe = rpes.reduce((a, b) => a + b, 0) / rpes.length
    if (avgRpe >= 8.9) {
      penalty += 2
      signals.push(`RPE medio alto (${formatNumber(avgRpe, 1)}/10 nelle ultime 2 settimane)`)
    } else if (avgRpe >= 8.4) {
      penalty += 1
      signals.push(`Carico sistemico elevato (RPE ${formatNumber(avgRpe, 1)})`)
    }
  }

  const status: RecoveryStatus = penalty >= 3 ? "fatigued" : penalty >= 1 ? "caution" : "optimal"
  return { status, signals }
}

const VALID_PHASES = new Set<TrainingPhase>(["bulk", "cut", "recomp", "maintenance", "deload"])

export function detectTrainingPhase(input: PhaseDetectionInput): TrainingPhaseInfo {
  const { status: recoveryStatus, signals: fatigueSignals } = assessRecovery(input)
  const activeDeload = activeDeloadPeriod(input.today, input.deloadPeriods)
  if (activeDeload) {
    const preset = extractDeloadPreset(activeDeload)
    return {
      phase: "deload",
      source: "manual",
      confidence: "high",
      label: PHASE_SHORT_LABELS.deload,
      summary: `${summaryFor("deload")} (${DELOAD_PRESETS[preset].description}).`,
      drivers: [`Settimana di scarico attiva: ${activeDeload.label}`],
      recoveryStatus,
      fatigueSignals,
    }
  }
  const pref = input.profile?.training_phase
  if (pref && pref !== "auto" && VALID_PHASES.has(pref as TrainingPhase)) {
    const phase = pref as TrainingPhase
    return {
      phase,
      source: "manual",
      confidence: "high",
      label: PHASE_SHORT_LABELS[phase],
      summary: summaryFor(phase),
      drivers: ["Fase impostata manualmente nel profilo"],
      recoveryStatus,
      fatigueSignals,
    }
  }

  const scores: Record<TrainingPhase, number> = { bulk: 0, cut: 0, recomp: 0, maintenance: 0, deload: 0 }
  const drivers: string[] = []

  // 1. Bilancio calorico dalla dieta
  const delta = input.balance?.delta
  if (isNum(delta)) {
    if (delta >= 200) {
      scores.bulk += 3
      drivers.push(`Dieta in surplus (+${Math.round(delta)} kcal/g)`)
    } else if (delta <= -250) {
      scores.cut += 3
      drivers.push(`Dieta in deficit (${Math.round(delta)} kcal/g)`)
    } else {
      scores.recomp += 2
      scores.maintenance += 1
      drivers.push("Dieta intorno al mantenimento")
    }
  }

  // 2. Obiettivi numerici & testo profilo
  const p = input.profile
  const w = input.latestCheckup?.weight_kg
  const fatPct = input.latestCheckup?.fat_mass_pct
  if (isNum(p?.target_weight_kg) && isNum(w)) {
    if (p.target_weight_kg > w + 1) {
      scores.bulk += 2
      drivers.push(`Obiettivo peso +${formatNumber(p.target_weight_kg - w, 1)} kg`)
    } else if (p.target_weight_kg < w - 1) {
      scores.cut += 2
      drivers.push(`Obiettivo peso ${formatNumber(p.target_weight_kg - w, 1)} kg`)
    } else {
      scores.recomp += 1
    }
  }
  if (isNum(p?.target_fat_pct) && isNum(fatPct) && p.target_fat_pct < fatPct - 1) {
    scores.cut += 1.5
    scores.recomp += 1.5
  }
  if (isNum(p?.target_ffm_kg)) {
    scores.bulk += 1
    scores.recomp += 1
  }
  const goalText = (p?.goal ?? "").toLowerCase()
  if (/massa|bulk|ipertrofia|aumento/.test(goalText)) scores.bulk += 2
  if (/cut|dimagr|defin|perd/.test(goalText)) scores.cut += 2
  if (/ricompos|recomp|tonif/.test(goalText)) scores.recomp += 2
  if (/manten/.test(goalText)) scores.maintenance += 2

  // 3. Trend reale BIA / peso
  const wt = input.forecasts?.find((f) => f.key === "weight")
  if (wt) {
    if (wt.perMonth >= 0.4) scores.bulk += 1.5
    else if (wt.perMonth <= -0.4) scores.cut += 1.5
  }
  if (input.recompType === "recomp") scores.recomp += 2
  else if (input.recompType === "lean_bulk" || input.recompType === "lean_gain") scores.bulk += 1.5
  else if (input.recompType === "cut") scores.cut += 1.5

  // 4. Segnali di fatica sistemica molto marcati suggeriscono scarico solo se combinati
  if (recoveryStatus === "fatigued" && fatigueSignals.length >= 2) {
    scores.deload += 2.5
  }

  let best: TrainingPhase = "maintenance"
  let bestScore = -1
  let secondScore = -1
  for (const ph of ["bulk", "cut", "recomp", "maintenance", "deload"] as const) {
    if (scores[ph] > bestScore) {
      secondScore = bestScore
      bestScore = scores[ph]
      best = ph
    } else if (scores[ph] > secondScore) {
      secondScore = scores[ph]
    }
  }

  if (bestScore <= 0) {
    best = "recomp"
  }

  const confidence: TrainingPhaseInfo["confidence"] = bestScore - secondScore >= 2 ? "high" : bestScore >= 2 ? "medium" : "low"

  return {
    phase: best,
    source: "inferred",
    confidence,
    label: PHASE_SHORT_LABELS[best],
    summary: summaryFor(best),
    drivers: drivers.length ? drivers : ["Stima prudenziale in assenza di target calorici o BIA"],
    recoveryStatus,
    fatigueSignals,
  }
}

function summaryFor(phase: TrainingPhase): string {
  switch (phase) {
    case "bulk":
      return "Surplus o crescita muscolare: aspettativa di progressione attiva su carichi o ripetizioni."
    case "cut":
      return "Deficit calorico: preservare i carichi e l'e1RM è già una vittoria, niente forzature inutili."
    case "recomp":
      return "Ricomposizione: progressione graduale curando tecnica, densità e qualità delle serie."
    case "maintenance":
      return "Mantenimento: consolida la tecnica e i carichi senza accumulare fatica eccessiva."
    case "deload":
      return "Settimana di scarico: riduci carico/volume (−10/15%, RIR ≥ 3) per recuperare al 100%."
  }
}

export type ExerciseProgressionStatus =
  | "insufficient_data"
  | "progressing"
  | "ready_to_increase"
  | "maintain"
  | "stall_plateau"
  | "stall_fatigue"
  | "deload_needed"

export interface ExerciseSessionSample {
  date: string
  workoutId: string
  sets: CompactSet[]
}

export interface ExerciseProgressionAdvice {
  status: ExerciseProgressionStatus
  statusLabel: string
  suggestedWeight: number | null
  suggestedReps: string | null
  actionLabel: string
  reason: string
  sessionsCount: number
}

/** Estrae lo storico delle ultime N sessioni per un esercizio dentro la stessa scheda. */
export function exerciseHistoryInPlan(
  code: string,
  recent: Workout[],
  summaries: WorkoutSummary[],
  opts: { planId: string | null; planDayIds?: Set<string>; excludeWorkoutId?: string | null; deloadPeriods?: CalendarPeriod[]; limit?: number },
): ExerciseSessionSample[] {
  const limit = opts.limit ?? 6
  const valid = <T extends WorkoutSummary>(w: T) =>
    w.id !== opts.excludeWorkoutId &&
    workoutBelongsToPlan(w, opts.planId, opts.planDayIds) &&
    !isDeloadWorkout(w, opts.deloadPeriods)

  const recentById = new Map(recent.filter(valid).map((w) => [w.id, w]))
  const samples: ExerciseSessionSample[] = []
  const orderedSummaries = [...summaries.filter(valid)].sort((a, b) => b.workout_date.localeCompare(a.workout_date))

  for (const w of orderedSummaries) {
    const full = recentById.get(w.id)
    if (full) {
      const ex = full.exercises.find((x) => resolveExercise(x.c, x.n).code === code)
      const working = (ex?.s ?? []).filter((s) => s[3] !== 1)
      if (working.length > 0) samples.push({ date: full.workout_date, workoutId: full.id, sets: working })
    } else {
      const sum = w.summary.find((x) => resolveExercise(x.c, x.n).code === code)
      if (sum?.top && isNum(sum.top[0]) && isNum(sum.top[1])) {
        samples.push({
          date: w.workout_date,
          workoutId: w.id,
          sets: Array.from({ length: sum.sets ?? 1 }, () => [sum.top![1], sum.top![0], null, 0] as CompactSet),
        })
      } else if (isNum(sum?.maxr) && sum.maxr > 0) {
        samples.push({
          date: w.workout_date,
          workoutId: w.id,
          sets: Array.from({ length: sum.sets ?? 1 }, () => [sum.maxr!, null, null, 0] as CompactSet),
        })
      }
    }
    if (samples.length >= limit) break
  }

  // Ordine cronologico (più vecchia → più recente)
  return samples.sort((a, b) => a.date.localeCompare(b.date))
}

const bestE1rmOfSets = (sets: CompactSet[]): number => {
  let best = 0
  for (const s of sets) {
    const est = isNum(s[1]) && (s[1] as number) > 0 ? (e1rm(s[1], s[0]) ?? 0) : s[0]
    if (est > best) best = est
  }
  return best
}

const kgTxt = (v: number) => formatNumber(v, v % 1 ? 1 : 0)

export function evaluateExerciseProgression(opts: {
  name: string
  strength: boolean
  pattern?: string
  repsMin: number | null
  repsMax: number | null
  setScheme?: SchemeStep[] | null
  loadKg?: number | null
  historyInPlan: ExerciseSessionSample[]
  phaseInfo: TrainingPhaseInfo
  deloadPreset?: DeloadPreset
}): ExerciseProgressionAdvice {
  const { name, strength, pattern = "", repsMin, repsMax, setScheme, loadKg, historyInPlan, phaseInfo, deloadPreset = "standard" } = opts
  const activeScheme = setScheme && setScheme.length > 0 ? setScheme : null
  const schemeLabel = formatSetScheme(activeScheme)
  const rmin = repsMin ?? repsMax
  const rmax = repsMax ?? repsMin
  const repTarget = schemeLabel
    ? `${schemeLabel} rip.`
    : rmin && rmax
      ? rmin === rmax
        ? `${rmin} rip.`
        : `${rmin}–${rmax} rip.`
      : null
  const n = historyInPlan.length

  if (n === 0) {
    return {
      status: "insufficient_data",
      statusLabel: "Prima seduta in scheda",
      suggestedWeight: isNum(loadKg) ? loadKg : null,
      suggestedReps: repTarget,
      actionLabel: isNum(loadKg) ? `Usa ${kgTxt(loadKg)} kg` : "Imposta carico iniziale",
      reason: isNum(loadKg)
        ? `Prima volta in questa scheda: parti da ${kgTxt(loadKg)} kg lasciando 1–2 ripetizioni di margine.`
        : "Prima volta in questa scheda: trova il carico target con 2 ripetizioni di margine tecnico.",
      sessionsCount: 0,
    }
  }

  const latest = historyInPlan[n - 1]!
  const working = latest.sets.filter((s) => s[3] !== 1)
  const weights = working.map((s) => s[1]).filter((x): x is number => isNum(x) && x > 0)
  const topWeight = weights.length ? Math.max(...weights) : null
  const atTop = topWeight ? working.filter((s) => s[1] === topWeight) : working
  const avgRpe = (() => {
    const r = working.map((s) => s[2]).filter(isNum)
    return r.length ? r.reduce((a, b) => a + b, 0) / r.length : null
  })()

  // Scarico esplicito
  if (phaseInfo.phase === "deload") {
    const cfg = DELOAD_PRESETS[deloadPreset]
    const deloadW = topWeight ? deloadWeight(topWeight, deloadPreset, name, pattern) : null
    return {
      status: "deload_needed",
      statusLabel: `Scarico attivo (${cfg.label})`,
      suggestedWeight: deloadW,
      suggestedReps: repTarget,
      actionLabel: deloadW ? `Imposta ${kgTxt(deloadW)} kg` : `Scarico (${cfg.description})`,
      reason: deloadW
        ? `Scarico attivo (${cfg.label}): lavora a ${kgTxt(deloadW)} kg (−${cfg.loadDropPct}%) tenendo RIR ${cfg.rirTarget}. I tuoi carichi base e record restano protetti.`
        : `Scarico attivo (${cfg.label}): fermati a RIR ${cfg.rirTarget} e riduci le serie del ${cfg.volumeDropPct}%. Nessuna penalità sui progressi.`,
      sessionsCount: n,
    }
  }

  // Corpo libero senza carico aggiunto
  if (!topWeight) {
    const lastReps = Math.max(0, ...working.map((s) => s[0]))
    const prevReps = n >= 2 ? Math.max(0, ...historyInPlan[n - 2]!.sets.map((s) => s[0])) : null
    if (rmax && lastReps >= rmax) {
      return {
        status: "ready_to_increase",
        statusLabel: "Obiettivo raggiunto",
        suggestedWeight: 2.5,
        suggestedReps: rmin ? `${rmin} rip.` : repTarget,
        actionLabel: "Valuta +2,5 kg zavorra",
        reason: `Hai raggiunto ${lastReps} rip. nell'intervallo della scheda: puoi rallentare l'eccentrica o aggiungere un piccolo sovraccarico.`,
        sessionsCount: n,
      }
    }
    if (prevReps !== null && n >= 3 && lastReps <= prevReps && phaseInfo.recoveryStatus === "fatigued") {
      return {
        status: "stall_fatigue",
        statusLabel: "Recupero basso",
        suggestedWeight: null,
        suggestedReps: `${lastReps} rip.`,
        actionLabel: "Consolida qualità",
        reason: `Ripetizioni ferme (${lastReps}) con segnali di fatica (${phaseInfo.fatigueSignals[0] ?? "recupero ridotto"}): cura la tecnica senza forzare a cedimento.`,
        sessionsCount: n,
      }
    }
    const nextTargetReps = rmax ? Math.min(rmax, lastReps + 1) : lastReps + 1
    return {
      status: "progressing",
      statusLabel: "In progressione",
      suggestedWeight: null,
      suggestedReps: `${nextTargetReps} rip.`,
      actionLabel: `Punta a ${nextTargetReps} rip.`,
      reason: `Ultima volta ${lastReps} rip.: prova ad aggiungere almeno 1 ripetizione pulita restando nella scheda.`,
      sessionsCount: n,
    }
  }

  const step = topWeight < 12 ? 1 : /manubr|dumbbell|\bdb\b|alzat|croci/i.test(name) ? 2 : topWeight < 30 && !strength ? 1.5 : 2.5
  const nextUp = roundLoadForEquipment(topWeight + step, name, pattern)
  const hitTopReps = activeScheme
    ? working.length >= activeScheme.length &&
      activeScheme.every((step, idx) => {
        const s = working[idx]
        return s != null && s[0] >= step.reps && (!isNum(s[2]) || (s[2] as number) <= 9.2)
      })
    : rmax
      ? atTop.every((s) => s[0] >= rmax) && atTop.every((s) => !isNum(s[2]) || (s[2] as number) <= 9.2)
      : false

  // Doppia progressione soddisfatta nell'ultima sessione
  if (hitTopReps) {
    if (phaseInfo.phase === "cut" && phaseInfo.recoveryStatus === "fatigued") {
      return {
        status: "maintain",
        statusLabel: "Tenuta ottima (Cut)",
        suggestedWeight: topWeight,
        suggestedReps: repTarget,
        actionLabel: `Conferma ${kgTxt(topWeight)} kg`,
        reason: `Hai chiuso ${rmax} rip. con ${kgTxt(topWeight)} kg, ma in deficit e con recupero basso conviene consolidare prima di salire.`,
        sessionsCount: n,
      }
    }
    return {
      status: "ready_to_increase",
      statusLabel: "Pronto per salire",
      suggestedWeight: nextUp,
      suggestedReps: rmin ? (schemeLabel ? `${schemeLabel} rip.` : `${rmin} rip.`) : repTarget,
      actionLabel: `Sali a ${kgTxt(nextUp)} kg`,
      reason: schemeLabel
        ? `Hai completato tutte le serie dello schema ${schemeLabel} con ${kgTxt(topWeight)} kg: passa a ${kgTxt(nextUp)} kg sulla serie base.`
        : `Tutte le serie a ${rmax} rip. con ${kgTxt(topWeight)} kg: passa a ${kgTxt(nextUp)} kg restando nel range ${repTarget ?? "della scheda"}.`,
      sessionsCount: n,
    }
  }

  // Analisi stallo / trend su 3+ sessioni nella stessa scheda
  if (n >= 3) {
    const tail = historyInPlan.slice(-3)
    const e1s = tail.map((s) => bestE1rmOfSets(s.sets))
    const firstE = e1s[0]!
    const lastE = e1s[e1s.length - 1]!
    const relChange = firstE > 0 ? (lastE - firstE) / firstE : 0
    const regressing = relChange <= -0.05
    const flat = Math.abs(relChange) < 0.012

    if (regressing) {
      const resetW = roundLoadForEquipment(topWeight * 0.92, name, pattern)
      return {
        status: phaseInfo.recoveryStatus === "fatigued" ? "stall_fatigue" : "deload_needed",
        statusLabel: "Calo di prestazione",
        suggestedWeight: resetW,
        suggestedReps: repTarget,
        actionLabel: `Scarica a ${kgTxt(resetW)} kg`,
        reason: `L'e1RM in questa scheda è sceso del ${formatNumber(Math.abs(relChange) * 100, 1)}% nelle ultime 3 sedute: fai un micro-scarico a ${kgTxt(resetW)} kg e ricostruisci la spinta.`,
        sessionsCount: n,
      }
    }

    if (flat) {
      if (phaseInfo.phase === "cut") {
        return {
          status: "maintain",
          statusLabel: "Tenuta eccellente in Cut",
          suggestedWeight: topWeight,
          suggestedReps: repTarget,
          actionLabel: `Mantieni ${kgTxt(topWeight)} kg`,
          reason: `Stabilità completa a ${kgTxt(topWeight)} kg per 3 sedute in fase di definizione: stai proteggendo la massa magra. Punta a 1 ripetizione extra quando c'è margine.`,
          sessionsCount: n,
        }
      }

      if (phaseInfo.recoveryStatus === "fatigued" || (isNum(avgRpe) && avgRpe >= 9.0)) {
        const resetW = roundLoadForEquipment(topWeight * 0.92, name, pattern)
        return {
          status: "stall_fatigue",
          statusLabel: "Stallo da fatica",
          suggestedWeight: resetW,
          suggestedReps: repTarget,
          actionLabel: `Scarica a ${kgTxt(resetW)} kg`,
          reason: `Carico fermo da 3 sedute a ${kgTxt(topWeight)} kg con segnali di affaticamento${phaseInfo.fatigueSignals[0] ? ` (${phaseInfo.fatigueSignals[0]})` : ""}: abbassa a ${kgTxt(resetW)} kg per 1 settimana o tieni 2 rip. di margine.`,
          sessionsCount: n,
        }
      }

      const microW = phaseInfo.phase === "bulk" ? roundLoadForEquipment(topWeight + Math.min(step, 1.25), name, pattern) : topWeight
      return {
        status: "stall_plateau",
        statusLabel: `Stallo (${PHASE_SHORT_LABELS[phaseInfo.phase]})`,
        suggestedWeight: Math.max(microW, topWeight),
        suggestedReps: rmax ? `${rmax} rip.` : repTarget,
        actionLabel: microW > topWeight ? `Micro-carico ${kgTxt(microW)} kg` : "Cambia stimolo tecnico",
        reason:
          phaseInfo.phase === "bulk"
            ? `Fermo da 3 sedute a ${kgTxt(topWeight)} kg in fase di massa: prova un recupero completo (+30s), fermo tecnico di 1s nel punto critico o micro-carico da ${kgTxt(step)} kg.`
            : `Fermo da 3 sedute a ${kgTxt(topWeight)} kg: concentra lo sforzo nella prima serie (lascia 1 RIR) per strappare +1 ripetizione mantenendo la stessa scheda.`,
        sessionsCount: n,
      }
    }

    if (relChange >= 0.015) {
      return {
        status: "progressing",
        statusLabel: "In progressione",
        suggestedWeight: topWeight,
        suggestedReps: rmax ? `verso ${rmax} rip.` : repTarget,
        actionLabel: `Conferma ${kgTxt(topWeight)} kg`,
        reason: `Ottimo trend (+${formatNumber(relChange * 100, 1)}% in questa scheda): mantieni ${kgTxt(topWeight)} kg e chiudi le serie verso ${rmax ?? "il target"}.`,
        sessionsCount: n,
      }
    }
  }

  // Default: progressione lineare / mantenimento positivo
  return {
    status: phaseInfo.phase === "cut" ? "maintain" : "progressing",
    statusLabel: phaseInfo.phase === "cut" ? "Obiettivo: tenuta carichi" : "Consolida carico",
    suggestedWeight: topWeight,
    suggestedReps: rmax ? `${rmax} rip.` : repTarget,
    actionLabel: `Resta a ${kgTxt(topWeight)} kg`,
    reason: `Ultima volta ${kgTxt(topWeight)} kg × ${atTop.map((s) => s[0]).join("/")}: tieni ${kgTxt(topWeight)} kg e cerca +1 ripetizione pulita rispetto alla seduta precedente.`,
    sessionsCount: n,
  }
}
