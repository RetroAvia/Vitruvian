/**
 * Motore intelligente per le settimane di scarico (Deload):
 *  - Identifica settimane e singole sessioni di scarico (via periodo calendario,
 *    flag `is_deload` o marker `[SCARICO]` nelle note) così i carichi ridotti
 *    non sporcano mai progressi, trend 1RM, massimali, streak o aderenza.
 *  - Calcola automaticamente un Indice di Fatica (0–100) multi-fattoriale da:
 *    settimane di accumulo consecutive, cali/stalli prestazionali, cali di
 *    ripetizioni a parità di peso, RPE medio e trend RPE, picchi di volume
 *    acuto/cronico, Apple Salute (sonno, HRV, FC a riposo) e check-in benessere.
 */
import type { HealthMetric, MetricSummary } from "@/features/health/engine/health"
import { daysBetween, formatNumber, isNum, shiftISO } from "@/lib/format"
import type { CalendarPeriod, WellbeingCheckin } from "@/types/domain"

import type { Workout, WorkoutSummary } from "../types"
import { findExercise, slug } from "./catalog"
import { roundLoadForEquipment } from "./techniques"

export const DELOAD_NOTE_TAG = "[SCARICO]"

export type DeloadPreset = "light" | "standard" | "deep"

export interface DeloadPresetConfig {
  label: string
  loadFactor: number
  loadDropPct: number
  volumeDropPct: number
  rirTarget: string
  description: string
}

export const DELOAD_PRESETS: Record<DeloadPreset, DeloadPresetConfig> = {
  light: {
    label: "Leggero",
    loadFactor: 0.9,
    loadDropPct: 10,
    volumeDropPct: 20,
    rirTarget: "3",
    description: "−10% carico · −20% serie · RIR 3",
  },
  standard: {
    label: "Standard",
    loadFactor: 0.85,
    loadDropPct: 15,
    volumeDropPct: 30,
    rirTarget: "3–4",
    description: "−15% carico · −30% serie · RIR 3–4",
  },
  deep: {
    label: "Profondo",
    loadFactor: 0.8,
    loadDropPct: 20,
    volumeDropPct: 40,
    rirTarget: "4",
    description: "−20% carico · −40% serie · RIR 4",
  },
}

/** Rimuove i tag tecnici interni (`[SCARICO]`, `[preset:...]`) dalle note mostrate all'utente. */
export function stripDeloadTag(notes: string | null | undefined): string {
  if (!notes) return ""
  return notes
    .replace(/\[SCARICO\]/gi, "")
    .replace(/\[preset:(?:light|standard|deep)\]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim()
}

export function isDeloadPeriod(p: Pick<CalendarPeriod, "kind" | "training_mode">): boolean {
  return p.kind === "deload" || p.training_mode === "deload"
}

export function activeDeloadPeriod(date: string, periods: CalendarPeriod[] = []): CalendarPeriod | null {
  return periods.find((p) => isDeloadPeriod(p) && date >= p.start_date && date <= p.end_date) ?? null
}

export function upcomingDeloadPeriod(date: string, periods: CalendarPeriod[] = []): CalendarPeriod | null {
  const upcoming = periods
    .filter((p) => isDeloadPeriod(p) && p.start_date > date)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
  return upcoming[0] ?? null
}

export function extractDeloadPreset(period: Pick<CalendarPeriod, "notes"> | null | undefined): DeloadPreset {
  const raw = period?.notes ?? ""
  const m = raw.match(/\[preset:(light|standard|deep)\]/i)
  const key = m?.[1]?.toLowerCase()
  if (key === "light" || key === "standard" || key === "deep") return key
  return "standard"
}

export function formatDeloadPeriodNotes(preset: DeloadPreset, customNote?: string): string {
  const tag = `[preset:${preset}]`
  const clean = stripDeloadTag(customNote)
  return clean ? `${tag} ${clean}` : `${tag} ${DELOAD_PRESETS[preset].description}`
}

export function isDeloadWorkout(
  w: Pick<WorkoutSummary, "workout_date" | "notes"> & { is_deload?: boolean | null },
  periods: CalendarPeriod[] = [],
): boolean {
  if (w.is_deload === true) return true
  if ((w.notes ?? "").includes(DELOAD_NOTE_TAG)) return true
  return Boolean(activeDeloadPeriod(w.workout_date, periods))
}

export function deloadWeight(baseWeight: number, preset: DeloadPreset = "standard", exerciseName = "", pattern = ""): number {
  if (!isNum(baseWeight) || baseWeight <= 0) return 0
  return roundLoadForEquipment(baseWeight * DELOAD_PRESETS[preset].loadFactor, exerciseName, pattern)
}

export function weekOverlapsDeload(
  start: string,
  end: string,
  workouts: WorkoutSummary[],
  periods: CalendarPeriod[] = [],
): boolean {
  if (periods.some((p) => isDeloadPeriod(p) && p.start_date <= end && p.end_date >= start)) return true
  return workouts.some((w) => w.workout_date >= start && w.workout_date <= end && isDeloadWorkout(w, periods))
}

/* --------------------- Motore automatico di raccomandazione --------------------- */

export type DeloadLevel = "fresh" | "building" | "recommended" | "urgent"
export type DeloadProtocol = "volume" | "intensity" | "full"

export interface DeloadFactor {
  id: string
  label: string
  detail: string
  points: number
  tone: "info" | "warn" | "alert"
}

export interface DeloadAssessment {
  score: number
  level: DeloadLevel
  activePeriod: CalendarPeriod | null
  upcomingPeriod: CalendarPeriod | null
  weeksSinceDeload: number
  lastDeloadDate: string | null
  recommendedProtocol: DeloadProtocol
  recommendedPreset: DeloadPreset
  factors: DeloadFactor[]
  headline: string
  summary: string
}

export interface DeloadEvaluationInput {
  today: string
  workouts: WorkoutSummary[]
  recent?: Workout[]
  periods?: CalendarPeriod[]
  progress?: Array<{ code: string; name: string; status: "progress" | "stall" | "regress" | "new"; sessions: number }>
  plannedSetsPerWeek?: number | null
  phase?: "bulk" | "cut" | "recomp" | "maintenance" | "deload" | null
  health?: Record<HealthMetric, MetricSummary> | null
  checkins?: WellbeingCheckin[]
  /** Optional daily mental check-in + cognitive study load signals from Mind & ArachnoForge */
  mentalLog?: {
    rumination_score?: number | null
    anxiety_score?: number | null
    energy_score?: number | null
    stress_score?: number | null
  } | null
  cognitiveLoad?: {
    next_exam_days?: number | null
    recovery_day_active?: boolean | null
    study_minutes?: number | null
  } | null
}

function isoWeekdayUTC(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number)
  return ((new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay() + 6) % 7) + 1
}

function codeFor(c: string, n: string): string {
  return findExercise(c, n)?.code ?? slug(c || n)
}

/** Conta quanti esercizi recenti hanno perso ripetizioni a parità di carico massimo. */
function detectSameWeightRepDrops(recent: Workout[], periods: CalendarPeriod[], today: string): { count: number; names: string[] } {
  const from42 = shiftISO(today, -42)
  const sorted = [...recent]
    .filter((w) => w.workout_date >= from42 && w.workout_date <= today && !isDeloadWorkout(w, periods))
    .sort((a, b) => a.workout_date.localeCompare(b.workout_date))

  const byEx = new Map<string, { name: string; sessions: Array<{ topKg: number; avgReps: number }> }>()
  for (const w of sorted) {
    for (const ex of w.exercises ?? []) {
      const working = (ex.s ?? []).filter((s) => s[3] !== 1 && isNum(s[1]) && (s[1] as number) > 0 && s[0] > 0)
      if (working.length === 0) continue
      const topKg = Math.max(...working.map((s) => s[1] as number))
      const atTop = working.filter((s) => s[1] === topKg)
      const avgReps = atTop.reduce((a, s) => a + s[0], 0) / atTop.length
      const code = codeFor(ex.c, ex.n)
      const entry = byEx.get(code) ?? { name: ex.n, sessions: [] }
      entry.sessions.push({ topKg, avgReps })
      byEx.set(code, entry)
    }
  }

  const dropped: string[] = []
  for (const [, entry] of byEx) {
    if (entry.sessions.length < 2) continue
    const prev = entry.sessions[entry.sessions.length - 2]!
    const last = entry.sessions[entry.sessions.length - 1]!
    if (Math.abs(last.topKg - prev.topKg) <= 0.5 && prev.avgReps - last.avgReps >= 1.2) {
      dropped.push(entry.name)
    }
  }
  return { count: dropped.length, names: dropped }
}

export function evaluateDeloadNeed(input: DeloadEvaluationInput): DeloadAssessment {
  const { today, workouts, recent = [], periods = [], progress = [], plannedSetsPerWeek = null, phase = null, health = null, checkins = [] } = input
  const activePeriod = activeDeloadPeriod(today, periods)
  const upcomingPeriod = upcomingDeloadPeriod(today, periods)

  // Trova l'ultima data di scarico noto (periodo o sessione marcata)
  let lastDeloadDate: string | null = null
  for (const p of periods) {
    if (isDeloadPeriod(p) && p.end_date <= today && (!lastDeloadDate || p.end_date > lastDeloadDate)) {
      lastDeloadDate = p.end_date
    }
  }
  for (const w of workouts) {
    if (w.workout_date <= today && isDeloadWorkout(w, periods) && (!lastDeloadDate || w.workout_date > lastDeloadDate)) {
      lastDeloadDate = w.workout_date
    }
  }

  // Analisi ultime 14 settimane (Lun-Dom) per accumulo e ACWR
  const thisMonday = shiftISO(today, -(isoWeekdayUTC(today) - 1))
  const weekBuckets: Array<{ start: string; end: string; sets: number; sessions: number; isDeload: boolean }> = []
  for (let i = 13; i >= 0; i--) {
    const start = shiftISO(thisMonday, -i * 7)
    const end = shiftISO(start, 6)
    const ws = workouts.filter((w) => w.workout_date >= start && w.workout_date <= end)
    const isDeload = weekOverlapsDeload(start, end, workouts, periods)
    weekBuckets.push({
      start,
      end,
      sets: ws.reduce((n, w) => n + (w.total_sets ?? 0), 0),
      sessions: ws.length,
      isDeload,
    })
  }

  const nonDeloadSets = weekBuckets
    .filter((b) => !b.isDeload && b.sets > 0)
    .map((b) => b.sets)
    .sort((a, b) => a - b)
  const medianSets = nonDeloadSets.length ? nonDeloadSets[Math.floor(nonDeloadSets.length / 2)]! : 0

  let weeksSinceDeload = 0
  for (let i = weekBuckets.length - 1; i >= 0; i--) {
    const b = weekBuckets[i]!
    const isCurrentWeek = i === weekBuckets.length - 1
    if (b.isDeload) break
    if (isCurrentWeek && b.sets === 0) continue
    if (medianSets > 0 && b.sets < medianSets * 0.55) break
    if (b.sessions === 0) {
      if (isCurrentWeek) continue
      break
    }
    weeksSinceDeload++
  }

  const factors: DeloadFactor[] = []

  // 1. Accumulo settimane consecutive (0-25 pt)
  let accumPts = 0
  if (weeksSinceDeload >= 8) accumPts = 25
  else if (weeksSinceDeload >= 6) accumPts = 18
  else if (weeksSinceDeload >= 5) accumPts = 12
  else if (weeksSinceDeload >= 4) accumPts = 5
  if (accumPts >= 12) {
    factors.push({
      id: "accumulation",
      label: `${weeksSinceDeload} settimane senza scarico`,
      detail: "Accumulo continuo di volume e fatica periferica/SNC.",
      points: accumPts,
      tone: accumPts >= 18 ? "warn" : "info",
    })
  }

  // 2. Segnali prestazionali sugli esercizi (0-30 pt)
  const tracked = progress.filter((p) => p.sessions >= 3)
  const regressList = tracked.filter((p) => p.status === "regress")
  const stallList = tracked.filter((p) => p.status === "stall")
  const repDrops = detectSameWeightRepDrops(recent, periods, today)

  let perfPts = 0
  if (regressList.length >= 3 || (tracked.length >= 4 && regressList.length / tracked.length >= 0.35)) perfPts += 30
  else if (regressList.length === 2) perfPts += 22
  else if (regressList.length === 1) perfPts += 12

  if (stallList.length >= 3) perfPts += 14
  else if (stallList.length >= 2) perfPts += 8

  if (repDrops.count >= 2) perfPts += 10
  perfPts = Math.min(30, perfPts)

  if (regressList.length > 0) {
    factors.push({
      id: "regress",
      label: `${regressList.length === 1 ? "1 esercizio in calo" : `${regressList.length} esercizi in calo`}`,
      detail: regressList.slice(0, 3).map((x) => x.name).join(", "),
      points: Math.min(30, regressList.length * 10),
      tone: regressList.length >= 2 ? "alert" : "warn",
    })
  } else if (repDrops.count >= 2) {
    factors.push({
      id: "rep_drop",
      label: `Ripetizioni in calo su ${repDrops.count} esercizi`,
      detail: `${repDrops.names.slice(0, 3).join(", ")} a parità di carico.`,
      points: 10,
      tone: "warn",
    })
  }
  if (stallList.length >= 2) {
    factors.push({
      id: "stall",
      label: `${stallList.length} esercizi in plateau`,
      detail: stallList.slice(0, 3).map((x) => x.name).join(", "),
      points: stallList.length >= 3 ? 14 : 8,
      tone: "info",
    })
  }

  // 3. Fatica interna: RPE medio 14g + RPE creep vs 14g precedenti (0-20 pt)
  const from14 = shiftISO(today, -14)
  const from28 = shiftISO(today, -28)
  const rpeRecent = workouts
    .filter((w) => w.workout_date >= from14 && w.workout_date <= today && !isDeloadWorkout(w, periods) && isNum(w.session_rpe))
    .map((w) => w.session_rpe as number)
  const rpePrev = workouts
    .filter((w) => w.workout_date >= from28 && w.workout_date < from14 && !isDeloadWorkout(w, periods) && isNum(w.session_rpe))
    .map((w) => w.session_rpe as number)

  let rpePts = 0
  const avgRpe14 = rpeRecent.length >= 2 ? rpeRecent.reduce((a, b) => a + b, 0) / rpeRecent.length : null
  const avgRpePrev = rpePrev.length >= 2 ? rpePrev.reduce((a, b) => a + b, 0) / rpePrev.length : null
  if (avgRpe14 !== null) {
    if (avgRpe14 >= 9.0) rpePts += 16
    else if (avgRpe14 >= 8.5) rpePts += 11
    else if (avgRpe14 >= 8.0) rpePts += 5
  }
  const rpeCreep = avgRpe14 !== null && avgRpePrev !== null ? avgRpe14 - avgRpePrev : 0
  if (rpeCreep >= 0.6) rpePts += 6
  rpePts = Math.min(20, rpePts)

  if (rpePts >= 10 && avgRpe14 !== null) {
    factors.push({
      id: "rpe",
      label: `RPE medio elevato (${formatNumber(avgRpe14, 1)}/10)`,
      detail: rpeCreep >= 0.6 ? `Fatica percepita in crescita (+${formatNumber(rpeCreep, 1)} vs 2 sett. fa).` : "Sessioni molto vicine al cedimento negli ultimi 14 giorni.",
      points: rpePts,
      tone: avgRpe14 >= 9 ? "alert" : "warn",
    })
  }

  // 4. Sovraccarico acuto di volume (ACWR) (0-15 pt)
  const completedWeeks = weekBuckets.slice(0, -1).filter((b) => !b.isDeload && b.sets > 0)
  const acuteWeeks = completedWeeks.slice(-2)
  const chronicWeeks = completedWeeks.slice(-6, -2)
  const acuteSets = acuteWeeks.length ? acuteWeeks.reduce((a, b) => a + b.sets, 0) / acuteWeeks.length : 0
  const chronicSets = chronicWeeks.length >= 2 ? chronicWeeks.reduce((a, b) => a + b.sets, 0) / chronicWeeks.length : (plannedSetsPerWeek ?? 0)
  let acwrPts = 0
  const acwr = chronicSets > 0 ? acuteSets / chronicSets : 1
  if (acuteWeeks.length >= 2 && chronicSets > 0) {
    if (acwr >= 1.25) acwrPts = 12
    else if (acwr >= 1.15) acwrPts = 6
  }
  if (acwrPts >= 6) {
    factors.push({
      id: "volume_spike",
      label: `Picco di volume (+${Math.round((acwr - 1) * 100)}%)`,
      detail: `${Math.round(acuteSets)} serie/sett. recenti rispetto alla media di ${Math.round(chronicSets)}.`,
      points: acwrPts,
      tone: acwrPts >= 12 ? "warn" : "info",
    })
  }

  // 5. Recupero sistemico (Apple Salute + Check-in benessere) (0-20 pt)
  let recPts = 0
  const recDetails: string[] = []
  if (health) {
    const sleepH = health.sleep_min?.avg7
    if (isNum(sleepH) && sleepH < 6.5) {
      recPts += 8
      recDetails.push(`sonno ${formatNumber(sleepH, 1)} h`)
    } else if (isNum(sleepH) && sleepH < 7.0) {
      recPts += 4
      recDetails.push(`sonno ${formatNumber(sleepH, 1)} h`)
    }
    const hrv7 = health.hrv_ms?.avg7
    const hrv28 = health.hrv_ms?.avg28
    if (isNum(hrv7) && isNum(hrv28) && hrv28 > 0 && hrv7 < hrv28 * 0.85) {
      recPts += 8
      recDetails.push(`HRV ${Math.round(hrv7)} ms`)
    }
    const rhr7 = health.resting_hr?.avg7
    const rhr28 = health.resting_hr?.avg28
    if (isNum(rhr7) && isNum(rhr28) && rhr7 >= rhr28 + 4) {
      recPts += 5
      recDetails.push(`FC riposo +${Math.round(rhr7 - rhr28)} bpm`)
    }
  }
  const latestCheckin = checkins.find((c) => c.checkin_date <= today && daysBetween(c.checkin_date, today) <= 14)
  if (latestCheckin) {
    if ((latestCheckin.energy_score !== null && latestCheckin.energy_score <= 2) || (latestCheckin.training_score !== null && latestCheckin.training_score <= 2)) {
      recPts += 6
      recDetails.push("energia/allenamento bassi al check-in")
    }
    if ((latestCheckin.stress_score !== null && latestCheckin.stress_score >= 4) || (latestCheckin.sleep_score !== null && latestCheckin.sleep_score <= 2)) {
      recPts += 5
      recDetails.push("stress elevato / sonno scarso")
    }
    if (latestCheckin.mood_trend === "tough" || latestCheckin.mood_trend === "overwhelmed") {
      recPts += 6
    }
  }
  if (input.mentalLog) {
    if ((input.mentalLog.rumination_score ?? 0) >= 4 || (input.mentalLog.anxiety_score ?? 0) >= 4) {
      recPts += 5
      recDetails.push("rimuginio/ansia elevati")
    }
  }
  if (input.cognitiveLoad?.recovery_day_active) {
    recPts += 5
    recDetails.push("Recovery Day cognitivo in ArachnoForge")
  } else if (typeof input.cognitiveLoad?.next_exam_days === "number" && input.cognitiveLoad.next_exam_days >= 0 && input.cognitiveLoad.next_exam_days <= 5) {
    recPts += 4
    recDetails.push(`esame critico fra ${input.cognitiveLoad.next_exam_days} gg`)
  }
  recPts = Math.min(20, recPts)
  if (recPts >= 6) {
    factors.push({
      id: "recovery",
      label: "Recupero sotto soglia",
      detail: recDetails.length > 0 ? recDetails.join(" · ") : "Segnali di affaticamento dal check-in recente.",
      points: recPts,
      tone: recPts >= 12 ? "alert" : "warn",
    })
  }

  let rawScore = accumPts + perfPts + rpePts + acwrPts + recPts
  if (phase === "cut" && weeksSinceDeload >= 4 && rawScore > 0) {
    rawScore = rawScore * 1.12
  }
  const score = Math.max(0, Math.min(100, Math.round(rawScore)))
  const level: DeloadLevel = score >= 75 ? "urgent" : score >= 60 ? "recommended" : score >= 35 ? "building" : "fresh"

  const recommendedProtocol: DeloadProtocol =
    score >= 75 || (regressList.length >= 2 && recPts >= 6)
      ? "full"
      : rpePts >= 11 || phase === "cut"
        ? "intensity"
        : "volume"

  const recommendedPreset: DeloadPreset = activePeriod
    ? extractDeloadPreset(activePeriod)
    : recommendedProtocol === "full"
      ? "deep"
      : "standard"

  let headline = "Recupero ottimale"
  let summary = "Nessun segnale critico di fatica: continua la progressione normale."

  if (activePeriod) {
    const presetCfg = DELOAD_PRESETS[extractDeloadPreset(activePeriod)]
    headline = "Settimana di scarico attiva"
    summary = `${presetCfg.description}. I pesi ridotti sono protetti e non abbassano record, trend 1RM o streak.`
  } else if (level === "urgent") {
    headline = "Scarico fortemente consigliato ora"
    summary = "La fatica accumulata sta iniziando a frenare la resa: 7 giorni di scarico proteggono i progressi e fanno ripartire la spinta."
  } else if (level === "recommended") {
    headline = "Settimana di scarico consigliata"
    summary = "I tuoi dati suggeriscono uno scarico programmato: riduci il carico per 7 giorni senza perdere progressi né continuità."
  } else if (level === "building") {
    headline = `Fatica in accumulo (${weeksSinceDeload || 1}ª sett.)`
    summary = "Stai sostenendo un buon blocco allenante: monitora RPE e qualità del sonno nelle prossime sedute."
  } else if (weeksSinceDeload >= 1) {
    summary = `Blocco pulito (${weeksSinceDeload} ${weeksSinceDeload === 1 ? "settimana" : "settimane"} dall'ultimo scarico): continua a spingere.`
  }

  return {
    score,
    level,
    activePeriod,
    upcomingPeriod,
    weeksSinceDeload,
    lastDeloadDate,
    recommendedProtocol,
    recommendedPreset,
    factors,
    headline,
    summary,
  }
}
