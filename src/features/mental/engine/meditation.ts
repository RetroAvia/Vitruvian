/**
 * Motore Meditazione puro (Principiante · Intermedio · Esperto).
 * Zero dipendenze React/DOM/Supabase: 100% testabile in isolamento.
 * Include:
 *  - Opzione "Occhi aperti, sguardo morbido" e "Occhi chiusi" su tutte le pratiche
 *  - Regole anti-sobbalzo (rientri morbidi, check-in intermedi su pause lunghe,
 *    chiusura graduale senza campana finale per la De-attivazione Serale)
 *  - Percorsi guidati 7 / 14 / 30 giorni
 *  - Consigli automatici per 5 momenti della giornata
 *  - Check pre/post 1–10 (stress, focus, sonno) retrocompatibile con DB 1–5
 *  - Statistiche di costanza non punitive (7gg / 30gg / ultimi 14 giorni)
 */

export type MeditationLevel = "beginner" | "intermediate" | "advanced"

export type MeditationEyeMode = "open_soft" | "closed"

export type MeditationSoundscapeId =
  | "silence"
  | "breath_harmony"
  | "warm_rain"
  | "ocean_waves"
  | "om_drone"
  | "binaural_theta"

export type MeditationIntervalBell = "none" | "halfway" | "every_5m" | "every_10m"

export type MeditationMomentId =
  | "pre_study"
  | "post_workout"
  | "evening_sleep"
  | "after_conflict"
  | "pre_exam"

export interface MeditationPhaseCue {
  /** Posizione relativa nella sessione (0..0.99) */
  atPct: number
  title: string
  guidance: string
  breathHint?: string
  /** Clip audio esplicita (es. clip condivisa riutilizzabile). Se assente usa `${programId}_${idx}`. */
  clipId?: string
  /** Inserita solo in modalità occhi aperti / sguardo morbido */
  openEyesOnly?: boolean
  /** Risolve automaticamente il testo e la clip in base a occhi aperti / chiusi */
  useEyeModeClose?: boolean
  /** Se true, precede il rientro vocale con segnale morbido e frase di rientro (default: true per idx > 0) */
  isReentry?: boolean
  /** Moltiplicatore volume relativo (es. dissolvenza vocale serale) */
  volumeMultiplier?: number
  /** Ritmo respiro suggerito per sincronizzare feedback visivo/audio */
  breathCycle?: { inhaleSec: number; exhaleSec: number }
}

export interface MeditationProgram {
  id: string
  level: MeditationLevel
  category: string
  title: string
  subtitle: string
  durationsMin: number[]
  defaultDurationMin: number
  shortDurationMin: number
  fullDurationMin: number
  recommendedDurationLabel: string
  postureTip: string
  scienceNote: string
  whenToUse: string
  goalAndBenefit: string
  normalToFeel: string
  commonMistakes: string
  progressionNext?: { programId: string; label: string; why: string }
  momentTags: MeditationMomentId[]
  defaultSoundscape: MeditationSoundscapeId
  accent: "neon" | "gain" | "warn" | "bia"
  isSilentTimer?: boolean
  disableEndBellByDefault?: boolean
  recommendOpenEyes?: boolean
  cues: MeditationPhaseCue[]
}

import {
  MEDITATION_INTERVAL_OPTIONS,
  MEDITATION_LEVELS,
  MEDITATION_MOMENTS,
  MEDITATION_PATHS,
  MEDITATION_PROGRAMS,
  MEDITATION_SOUNDSCAPES,
  SHARED_MEDITATION_TEXTS,
  computePathProgress,
  type MeditationMomentDef,
  type MeditationPathDay,
  type MeditationPathDef,
  type MeditationPathId,
} from "./meditation-presets"

export {
  MEDITATION_INTERVAL_OPTIONS,
  MEDITATION_LEVELS,
  MEDITATION_MOMENTS,
  MEDITATION_PATHS,
  MEDITATION_PROGRAMS,
  MEDITATION_SOUNDSCAPES,
  SHARED_MEDITATION_TEXTS,
  computePathProgress,
  type MeditationMomentDef,
  type MeditationPathDay,
  type MeditationPathDef,
  type MeditationPathId,
}

export function getRecommendedMomentForHour(hour: number): MeditationMomentId {
  const h = ((hour % 24) + 24) % 24
  if (h >= 21 || h < 6) return "evening_sleep"
  if (h >= 17 && h < 21) return "post_workout"
  return "pre_study"
}

export function getMomentRecommendation(momentId: MeditationMomentId, level: MeditationLevel) {
  const moment = MEDITATION_MOMENTS.find((m) => m.id === momentId) ?? MEDITATION_MOMENTS[0]!
  const rec = moment.byLevel[level] ?? moment.byLevel.beginner
  const program = MEDITATION_PROGRAMS.find((p) => p.id === rec.programId) ?? MEDITATION_PROGRAMS[0]!
  return { moment, program, ...rec }
}

/* ── Risoluzione dinamica timeline (occhi aperti + anti-vuoto principiante) ─ */

export interface ResolvedMeditationStep {
  index: number
  clipId: string
  startSec: number
  endSec: number
  title: string
  guidance: string
  breathHint?: string
  isReentry: boolean
  volumeMultiplier: number
  breathCycle?: { inhaleSec: number; exhaleSec: number }
}

export function resolveMeditationTimeline(
  program: MeditationProgram,
  totalSec: number,
  opts?: { eyeMode?: MeditationEyeMode },
): ResolvedMeditationStep[] {
  const safeTotal = Math.max(30, totalSec)
  const eyeMode: MeditationEyeMode = opts?.eyeMode ?? "open_soft"
  const sorted = program.cues.toSorted((a, b) => a.atPct - b.atPct)
  if (sorted.length === 0) {
    return [
      {
        index: 0,
        clipId: `${program.id}_0`,
        startSec: 0,
        endSec: safeTotal,
        title: program.title,
        guidance: program.subtitle,
        isReentry: false,
        volumeMultiplier: 1,
      },
    ]
  }

  // Costruisci gli step base mappando correttamente le clip condivise
  const working: Array<{
    atPct: number
    clipId: string
    title: string
    guidance: string
    breathHint?: string
    isReentry: boolean
    volumeMultiplier: number
    breathCycle?: { inhaleSec: number; exhaleSec: number }
  }> = sorted.map((cue, idx) => {
    if (cue.useEyeModeClose) {
      const closeDef =
        eyeMode === "open_soft"
          ? SHARED_MEDITATION_TEXTS.close_eyes_open
          : SHARED_MEDITATION_TEXTS.close_eyes_closed
      return {
        atPct: cue.atPct,
        clipId: eyeMode === "open_soft" ? "close_eyes_open" : "close_eyes_closed",
        title: closeDef.title,
        guidance: closeDef.text,
        breathHint: cue.breathHint,
        isReentry: false,
        volumeMultiplier: cue.volumeMultiplier ?? 0.94,
        breathCycle: cue.breathCycle,
      }
    }
    return {
      atPct: cue.atPct,
      clipId: cue.clipId ?? `${program.id}_${idx}`,
      title: cue.title,
      guidance: cue.guidance,
      breathHint: cue.breathHint,
      isReentry: cue.isReentry ?? idx > 0,
      volumeMultiplier: cue.volumeMultiplier ?? 1,
      breathCycle: cue.breathCycle,
    }
  })

  // Ancoraggio calmo alla stanza reale per pratiche a occhi aperti (escluso sleep_winddown che già lo include nel passo 2)
  if (
    eyeMode === "open_soft" &&
    !program.isSilentTimer &&
    program.id !== "sleep_winddown" &&
    safeTotal >= 210
  ) {
    const targetPct = 0.56
    const tooClose = working.some((w) => Math.abs(w.atPct - targetPct) < 0.08)
    const insertPct = tooClose ? 0.77 : targetPct
    const stillTooClose = working.some((w) => Math.abs(w.atPct - insertPct) < 0.07)
    if (!stillTooClose) {
      working.push({
        atPct: insertPct,
        clipId: "anchor_room_1",
        title: SHARED_MEDITATION_TEXTS.anchor_room_1.title,
        guidance: SHARED_MEDITATION_TEXTS.anchor_room_1.text,
        isReentry: true,
        volumeMultiplier: 0.92,
      })
      working.sort((a, b) => a.atPct - b.atPct)
    }
  }

  // Regola anti-vuoto Principiante: se una pausa tra due clip supera 55s (es. sessioni 8–10 min),
  // inserisci un check-in morbido intermedio (esclusa coda finale di sleep_winddown)
  if (program.level === "beginner" && !program.isSilentTimer) {
    const augmented: typeof working = []
    for (let i = 0; i < working.length; i++) {
      const curr = working[i]!
      augmented.push(curr)
      const next = working[i + 1]
      if (!next) continue
      const gapSec = (next.atPct - curr.atPct) * safeTotal
      if (gapSec > 58 && !(program.id === "sleep_winddown" && curr.atPct >= 0.75)) {
        const midPct = (curr.atPct + next.atPct) / 2
        const vol = program.id === "sleep_winddown" ? Math.max(0.6, curr.volumeMultiplier - 0.05) : 0.86
        augmented.push({
          atPct: midPct,
          clipId: program.id === "sleep_winddown" ? "mid_presence_gentle" : "mid_presence_gentle",
          title: SHARED_MEDITATION_TEXTS.mid_presence_gentle.title,
          guidance: SHARED_MEDITATION_TEXTS.mid_presence_gentle.text,
          isReentry: true,
          volumeMultiplier: vol,
        })
      }
    }
    working.length = 0
    working.push(...augmented)
  }

  return working.map((item, idx) => {
    const startSec = Math.round(item.atPct * safeTotal)
    const nextPct = working[idx + 1]?.atPct ?? 1
    const endSec = Math.max(startSec + 1, Math.round(nextPct * safeTotal))
    return {
      index: idx,
      clipId: item.clipId,
      startSec,
      endSec: idx === working.length - 1 ? safeTotal : endSec,
      title: item.title,
      guidance: item.guidance,
      breathHint: item.breathHint,
      isReentry: item.isReentry,
      volumeMultiplier: item.volumeMultiplier,
      breathCycle: item.breathCycle,
    }
  })
}

export function getActiveMeditationStep(timeline: ResolvedMeditationStep[], elapsedSec: number) {
  if (timeline.length === 0) return { current: null, next: null, phaseProgress: 0 }
  const clamped = Math.max(0, elapsedSec)
  let currentIdx = 0
  for (let i = 0; i < timeline.length; i++) {
    if (clamped >= timeline[i]!.startSec) currentIdx = i
  }
  const current = timeline[currentIdx]!
  const next = timeline[currentIdx + 1] ?? null
  const dur = Math.max(1, current.endSec - current.startSec)
  const phaseProgress = Math.max(0, Math.min(1, (clamped - current.startSec) / dur))
  return { current, next, phaseProgress }
}

/** Restituisce i secondi esatti in cui far suonare le campane intermedie (esclusi 0 e totalSec). */
export function computeIntervalBellSeconds(totalSec: number, interval: MeditationIntervalBell): number[] {
  const safe = Math.floor(totalSec)
  if (safe < 120 || interval === "none") return []
  if (interval === "halfway") return [Math.floor(safe / 2)]
  const step = interval === "every_5m" ? 300 : 600
  const bells: number[] = []
  for (let t = step; t < safe - 15; t += step) bells.push(t)
  return bells
}

/* ── Serializzazione note retrocompatibile + metriche 1–10 ───────────────── */

const MED_TAG_RE = /^\[MEDITATION:(beginner|intermediate|advanced):([a-z0-9_-]+):([^\]]+)\]\s*(.*)$/s
const MED_META_RE = /^\[META:([^\]]+)\]\s*(.*)$/s

export interface MeditationCheckMetrics {
  stressBefore10?: number | null
  stressAfter10?: number | null
  focusBefore10?: number | null
  focusAfter10?: number | null
  sleepBefore10?: number | null
  sleepAfter10?: number | null
  eyeMode?: MeditationEyeMode | null
}

function clamp10(v: number | null | undefined): number | null {
  if (v == null || !Number.isFinite(v)) return null
  return Math.max(1, Math.min(10, Math.round(v)))
}

/** Mappa scala 1–10 alla scala 1–5 richiesta dal vincolo Postgres esistente. */
export function mapStress10To5(v: number | null | undefined): number | null {
  const c = clamp10(v)
  if (c == null) return null
  return Math.max(1, Math.min(5, Math.ceil(c / 2)))
}

export function encodeMeditationNote(
  meta: { level: MeditationLevel; programId: string; title: string; metrics?: MeditationCheckMetrics },
  userNote?: string | null,
): string {
  const cleanTitle = meta.title.replace(/[[\]]/g, "")
  const header = `[MEDITATION:${meta.level}:${meta.programId}:${cleanTitle}]`
  const parts: string[] = []
  const m = meta.metrics
  if (m) {
    const sb = clamp10(m.stressBefore10)
    const sa = clamp10(m.stressAfter10)
    const fb = clamp10(m.focusBefore10)
    const fa = clamp10(m.focusAfter10)
    const slb = clamp10(m.sleepBefore10)
    const sla = clamp10(m.sleepAfter10)
    if (sb != null) parts.push(`sb=${sb}`)
    if (sa != null) parts.push(`sa=${sa}`)
    if (fb != null) parts.push(`fb=${fb}`)
    if (fa != null) parts.push(`fa=${fa}`)
    if (slb != null) parts.push(`lb=${slb}`)
    if (sla != null) parts.push(`la=${sla}`)
    if (m.eyeMode === "open_soft" || m.eyeMode === "closed") parts.push(`em=${m.eyeMode}`)
  }
  const metaBlock = parts.length > 0 ? `[META:${parts.join(";")}]` : ""
  const tail = userNote?.trim() ?? ""
  return [header, metaBlock, tail].filter(Boolean).join(" ")
}

export interface ParsedMeditationSession {
  level: MeditationLevel
  programId: string
  title: string
  userNote: string | null
  durationSec: number
  anxietyBefore: number | null
  anxietyAfter: number | null
  stressBefore10: number | null
  stressAfter10: number | null
  focusBefore10: number | null
  focusAfter10: number | null
  sleepBefore10: number | null
  sleepAfter10: number | null
  eyeMode: MeditationEyeMode | null
  completedAt: string
}

function parseMetaBlock(rawTail: string): { metrics: MeditationCheckMetrics; userNote: string | null } {
  const metaMatch = MED_META_RE.exec(rawTail)
  if (!metaMatch) {
    return { metrics: {}, userNote: rawTail.trim() || null }
  }
  const kvRaw = metaMatch[1] ?? ""
  const rest = (metaMatch[2] ?? "").trim()
  const metrics: MeditationCheckMetrics = {}
  for (const token of kvRaw.split(";")) {
    const [k, v] = token.split("=")
    if (!k || !v) continue
    if (k === "sb") metrics.stressBefore10 = clamp10(Number(v))
    else if (k === "sa") metrics.stressAfter10 = clamp10(Number(v))
    else if (k === "fb") metrics.focusBefore10 = clamp10(Number(v))
    else if (k === "fa") metrics.focusAfter10 = clamp10(Number(v))
    else if (k === "lb") metrics.sleepBefore10 = clamp10(Number(v))
    else if (k === "la") metrics.sleepAfter10 = clamp10(Number(v))
    else if (k === "em" && (v === "open_soft" || v === "closed")) metrics.eyeMode = v
  }
  return { metrics, userNote: rest || null }
}

export function parseMeditationSession(session: {
  protocol: string
  duration_sec: number
  anxiety_before: number | null
  anxiety_after: number | null
  notes?: string | null
  completed_at?: string
}): ParsedMeditationSession | null {
  const note = session.notes ?? ""
  const match = MED_TAG_RE.exec(note)
  if (match) {
    const { metrics, userNote } = parseMetaBlock(match[4] ?? "")
    return {
      level: match[1] as MeditationLevel,
      programId: match[2]!,
      title: match[3]!.trim(),
      userNote,
      durationSec: session.duration_sec,
      anxietyBefore: session.anxiety_before,
      anxietyAfter: session.anxiety_after,
      stressBefore10: metrics.stressBefore10 ?? null,
      stressAfter10: metrics.stressAfter10 ?? null,
      focusBefore10: metrics.focusBefore10 ?? null,
      focusAfter10: metrics.focusAfter10 ?? null,
      sleepBefore10: metrics.sleepBefore10 ?? null,
      sleepAfter10: metrics.sleepAfter10 ?? null,
      eyeMode: metrics.eyeMode ?? null,
      completedAt: session.completed_at ?? "",
    }
  }
  if (session.protocol.startsWith("meditation_")) {
    const rawLevel = session.protocol.replace("meditation_", "")
    const level: MeditationLevel =
      rawLevel === "beginner" || rawLevel === "intermediate" || rawLevel === "advanced" ? rawLevel : "intermediate"
    return {
      level,
      programId: "zen_silent_timer",
      title: `Meditazione · ${MEDITATION_LEVELS[level].label}`,
      userNote: note.trim() || null,
      durationSec: session.duration_sec,
      anxietyBefore: session.anxiety_before,
      anxietyAfter: session.anxiety_after,
      stressBefore10: null,
      stressAfter10: null,
      focusBefore10: null,
      focusAfter10: null,
      sleepBefore10: null,
      sleepAfter10: null,
      eyeMode: null,
      completedAt: session.completed_at ?? "",
    }
  }
  return null
}

function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number)
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + delta))
  return dt.toISOString().slice(0, 10)
}

export function extractMeditationStats(
  sessions: Array<{
    protocol: string
    duration_sec: number
    anxiety_before: number | null
    anxiety_after: number | null
    notes?: string | null
    completed_at?: string
  }>,
  todayIso?: string,
) {
  const recent = sessions
    .map(parseMeditationSession)
    .filter((x): x is ParsedMeditationSession => x !== null)

  const totalSessions = recent.length
  const totalMinutes = Math.round(recent.reduce((sum, s) => sum + s.durationSec, 0) / 60)

  const deltas = recent
    .filter((s) => s.anxietyBefore != null && s.anxietyAfter != null)
    .map((s) => (s.anxietyBefore as number) - (s.anxietyAfter as number))
  const avgTensionDrop = deltas.length > 0 ? deltas.reduce((a, b) => a + b, 0) / deltas.length : null

  const stressDrops10 = recent
    .filter((s) => s.stressBefore10 != null && s.stressAfter10 != null)
    .map((s) => (s.stressBefore10 as number) - (s.stressAfter10 as number))
  const avgStressDrop10 = stressDrops10.length > 0 ? stressDrops10.reduce((a, b) => a + b, 0) / stressDrops10.length : null

  const focusGains10 = recent
    .filter((s) => s.focusBefore10 != null && s.focusAfter10 != null)
    .map((s) => (s.focusAfter10 as number) - (s.focusBefore10 as number))
  const avgFocusGain10 = focusGains10.length > 0 ? focusGains10.reduce((a, b) => a + b, 0) / focusGains10.length : null

  const sleepGains10 = recent
    .filter((s) => s.sleepBefore10 != null && s.sleepAfter10 != null)
    .map((s) => (s.sleepAfter10 as number) - (s.sleepBefore10 as number))
  const avgSleepGain10 = sleepGains10.length > 0 ? sleepGains10.reduce((a, b) => a + b, 0) / sleepGains10.length : null

  // Mappa minuti per giorno (per costanza gentile 7gg / 30gg / 14gg)
  const minutesByDay = new Map<string, number>()
  for (const s of recent) {
    const d = s.completedAt.slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue
    minutesByDay.set(d, (minutesByDay.get(d) ?? 0) + Math.max(1, Math.round(s.durationSec / 60)))
  }

  const baseToday = todayIso ?? new Date().toISOString().slice(0, 10)

  let activeDays7d = 0
  for (let i = 0; i < 7; i++) {
    if (minutesByDay.has(shiftDay(baseToday, -i))) activeDays7d += 1
  }

  let activeDays30d = 0
  for (let i = 0; i < 30; i++) {
    if (minutesByDay.has(shiftDay(baseToday, -i))) activeDays30d += 1
  }

  const last14Days = Array.from({ length: 14 }, (_, idx) => {
    const date = shiftDay(baseToday, idx - 13)
    const minutes = minutesByDay.get(date) ?? 0
    return { date, practiced: minutes > 0, minutes }
  })

  // Retrocompatibilità metrica serie consecutiva (usata dai test esistenti)
  let streakDays = 0
  if (minutesByDay.size > 0) {
    let cursor = minutesByDay.has(baseToday)
      ? baseToday
      : minutesByDay.has(shiftDay(baseToday, -1))
        ? shiftDay(baseToday, -1)
        : null
    while (cursor && minutesByDay.has(cursor)) {
      streakDays += 1
      cursor = shiftDay(cursor, -1)
    }
  }

  return {
    totalSessions,
    totalMinutes,
    streakDays,
    activeDays7d,
    activeDays30d,
    last14Days,
    avgTensionDrop,
    avgStressDrop10,
    avgFocusGain10,
    avgSleepGain10,
    recent,
  }
}

