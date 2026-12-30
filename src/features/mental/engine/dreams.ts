/**
 * Pure Dream Journal analytical engine.
 * Zero React / Supabase dependencies: all helpers are deterministic and unit-tested.
 */

import { daysBetween, shiftISO } from "@/lib/format"

import type { HealthDayLite, MentalLogLite } from "./correlations"

export type DreamEmotionId = "calma" | "ansia" | "frustrazione" | "sollievo" | "confusione" | "tensione"

export type DreamFlagKey = "is_lucid" | "has_multiple_awakenings" | "is_nightmare" | "is_recurring"

export interface DreamEntry {
  id: string
  user_id: string
  dream_date: string
  recorded_at: string
  title: string | null
  content: string
  waking_emotion: DreamEmotionId
  emotion_intensity: number
  is_lucid: boolean
  has_multiple_awakenings: boolean
  is_nightmare: boolean
  is_recurring: boolean
  tags: string[]
  ai_analysis: string | null
  action_items: string[]
  linked_thought_id: string | null
  created_at: string
  updated_at: string
}

export interface DreamEmotionMeta {
  id: DreamEmotionId
  label: string
  tone: "gain" | "neon" | "warn" | "danger" | "muted"
  isHighTension: boolean
}

export const DREAM_EMOTIONS: readonly DreamEmotionMeta[] = [
  { id: "calma", label: "Calma", tone: "gain", isHighTension: false },
  { id: "sollievo", label: "Sollievo", tone: "neon", isHighTension: false },
  { id: "confusione", label: "Confusione", tone: "muted", isHighTension: false },
  { id: "tensione", label: "Tensione", tone: "warn", isHighTension: true },
  { id: "frustrazione", label: "Frustrazione", tone: "warn", isHighTension: true },
  { id: "ansia", label: "Ansia", tone: "danger", isHighTension: true },
] as const

export const DREAM_EMOTION_MAP: Record<DreamEmotionId, DreamEmotionMeta> = {
  calma: DREAM_EMOTIONS[0]!,
  sollievo: DREAM_EMOTIONS[1]!,
  confusione: DREAM_EMOTIONS[2]!,
  tensione: DREAM_EMOTIONS[3]!,
  frustrazione: DREAM_EMOTIONS[4]!,
  ansia: DREAM_EMOTIONS[5]!,
}

export const DREAM_FLAGS: ReadonlyArray<{ key: DreamFlagKey; label: string; shortLabel: string }> = [
  { key: "is_lucid", label: "Sogno lucido", shortLabel: "Lucido" },
  { key: "has_multiple_awakenings", label: "Risvegli multipli", shortLabel: "Risvegli" },
  { key: "is_nightmare", label: "Incubo", shortLabel: "Incubo" },
  { key: "is_recurring", label: "Ricorrente", shortLabel: "Ricorrente" },
] as const

export const DREAM_TAG_PRESETS = ["Università", "Famiglia", "Relazioni", "Controllo", "Lavoro/Progetti"] as const

export interface DreamHealthLite extends HealthDayLite {
  resting_hr: number | null
}

export interface DreamCheckinSnapshot {
  date: string
  mood: number | null
  clarity: number | null
  anxiety: number | null
  rumination: number | null
  stress: number | null
}

export interface DreamContext {
  sleepHours: number | null
  sleepRecoveryScore: number | null
  hrvMs: number | null
  restingHr: number | null
  dayCheckin: DreamCheckinSnapshot | null
  prevEveningCheckin: DreamCheckinSnapshot | null
  recurringTags: string[]
}

export interface DreamPatterns {
  totalDreams: number
  topTags: Array<{ tag: string; count: number }>
  agitatedCount: number
  calmCount: number
  avgSleepAgitated: number | null
  avgSleepCalm: number | null
  highStressAgitatedPct: number | null
  insights: string[]
}

export interface DreamSoftAlert {
  active: true
  recentTenseNights: number
  headline: string
  detail: string
}

function mean(nums: number[]): number | null {
  if (nums.length === 0) return null
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

function toCheckinSnapshot(log: MentalLogLite | undefined): DreamCheckinSnapshot | null {
  if (!log) return null
  const hasAny =
    log.mood_score != null ||
    log.mental_clarity != null ||
    log.anxiety_score != null ||
    log.rumination_score != null ||
    log.stress_score != null
  if (!hasAny) return null
  return {
    date: log.log_date,
    mood: log.mood_score,
    clarity: log.mental_clarity,
    anxiety: log.anxiety_score,
    rumination: log.rumination_score,
    stress: log.stress_score,
  }
}

/** Auto-genera un titolo breve e leggibile dalle prime parole del racconto. */
export function autoTitleFromDream(content: string): string {
  const cleaned = content.replace(/\s+/g, " ").trim()
  if (!cleaned) return "Sogno senza titolo"

  const firstSentence = cleaned.split(/[.!?\n]/)[0]?.trim() ?? cleaned
  const words = firstSentence.split(" ").filter(Boolean).slice(0, 7)
  let candidate = words.join(" ")
  if (candidate.length > 56) {
    candidate = candidate.slice(0, 56).replace(/\s+\S*$/, "").trim()
  }
  const suffix = candidate.length < cleaned.length && !/[.!?]$/.test(candidate) ? "…" : ""
  const out = `${candidate}${suffix}`.trim()
  return out.length > 0 ? out.charAt(0).toUpperCase() + out.slice(1) : "Sogno senza titolo"
}

/** Suggerisce la categoria CBT più affine all'emozione al risveglio. */
export function defaultThoughtCategoryForEmotion(emotion: DreamEmotionId): string {
  if (emotion === "ansia" || emotion === "tensione") return "personale"
  if (emotion === "frustrazione") return "progetto"
  return "generale"
}

/** Raccoglie i tag custom già usati nei sogni (deduplicati rispetto ai preset), ordinati per frequenza. */
export function collectCustomTags(dreams: ReadonlyArray<Pick<DreamEntry, "tags">>): string[] {
  const presetLower = new Set(DREAM_TAG_PRESETS.map((t) => t.toLowerCase()))
  const counts = new Map<string, { label: string; count: number }>()

  for (const d of dreams) {
    for (const raw of d.tags ?? []) {
      const label = raw.trim()
      if (!label) continue
      const key = label.toLowerCase()
      if (presetLower.has(key)) continue
      const prev = counts.get(key)
      if (prev) prev.count += 1
      else counts.set(key, { label, count: 1 })
    }
  }

  return Array.from(counts.values())
    .toSorted((a, b) => b.count - a.count || a.label.localeCompare(b.label, "it"))
    .map((entry) => entry.label)
}

/** Determina se un sogno è ad alta tensione / sonno frammentato. */
export function isHighTensionDream(
  dream: Pick<DreamEntry, "waking_emotion" | "emotion_intensity" | "is_nightmare" | "has_multiple_awakenings">,
): boolean {
  if (dream.is_nightmare || dream.has_multiple_awakenings) return true
  const meta = DREAM_EMOTION_MAP[dream.waking_emotion]
  return Boolean(meta?.isHighTension && dream.emotion_intensity >= 4)
}

function estimateSleepRecoveryScore(sleepHours: number | null, hrvMs: number | null): number | null {
  if (sleepHours == null) return null
  let score = sleepHours >= 7.5 ? 88 : sleepHours >= 7 ? 78 : sleepHours >= 6 ? 62 : sleepHours >= 5 ? 44 : 28
  if (hrvMs != null) {
    if (hrvMs >= 65) score += 8
    else if (hrvMs < 35) score -= 8
  }
  return Math.max(0, Math.min(100, Math.round(score)))
}

/** Join dinamico del sogno con Sonno/HRV, Check-in del giorno e sera precedente, più tag ricorrenti 30gg. */
export function buildDreamContext(
  dream: Pick<DreamEntry, "id" | "dream_date" | "tags">,
  sources: {
    healthDays: ReadonlyArray<DreamHealthLite>
    mentalLogs: ReadonlyArray<MentalLogLite>
    recentDreams: ReadonlyArray<Pick<DreamEntry, "id" | "dream_date" | "tags">>
  },
): DreamContext {
  const health = sources.healthDays.find((h) => h.day === dream.dream_date)
  const sleepHours = health?.sleep_min != null ? Number((health.sleep_min / 60).toFixed(1)) : null
  const hrvMs = health?.hrv_ms != null ? Math.round(health.hrv_ms) : null
  const restingHr = health?.resting_hr != null ? Math.round(health.resting_hr) : null
  const sleepRecoveryScore = estimateSleepRecoveryScore(sleepHours, hrvMs)

  const prevDate = shiftISO(dream.dream_date, -1)
  const dayCheckin = toCheckinSnapshot(sources.mentalLogs.find((m) => m.log_date === dream.dream_date))
  const prevEveningCheckin = toCheckinSnapshot(sources.mentalLogs.find((m) => m.log_date === prevDate))

  const tagCounts = new Map<string, { label: string; count: number }>()
  for (const other of sources.recentDreams) {
    if (other.id === dream.id) continue
    const delta = daysBetween(other.dream_date, dream.dream_date)
    if (delta < 0 || delta > 30) continue
    for (const raw of other.tags ?? []) {
      const label = raw.trim()
      if (!label) continue
      const key = label.toLowerCase()
      const prev = tagCounts.get(key)
      if (prev) prev.count += 1
      else tagCounts.set(key, { label, count: 1 })
    }
  }

  const recurringTags = Array.from(tagCounts.values())
    .filter((entry) => entry.count >= 2 || sources.recentDreams.length <= 4)
    .toSorted((a, b) => b.count - a.count || a.label.localeCompare(b.label, "it"))
    .slice(0, 3)
    .map((entry) => entry.label)

  return {
    sleepHours,
    sleepRecoveryScore,
    hrvMs,
    restingHr,
    dayCheckin,
    prevEveningCheckin,
    recurringTags,
  }
}

function formatCheckinLine(label: string, snap: DreamCheckinSnapshot): string {
  const parts: string[] = []
  if (snap.mood != null) parts.push(`Umore ${snap.mood}/5`)
  if (snap.clarity != null) parts.push(`Lucidità ${snap.clarity}/5`)
  if (snap.anxiety != null) parts.push(`Ansia ${snap.anxiety}/5`)
  if (snap.rumination != null) parts.push(`Rimuginio ${snap.rumination}/5`)
  if (snap.stress != null) parts.push(`Stress ${snap.stress}/5`)
  return `- ${label} (${snap.date}): ${parts.join(", ")}`
}

/** Genera il prompt strutturato pronto da incollare in Gemini per l'analisi psicologica del sogno. */
export function buildDreamAiPrompt(
  dream: DreamEntry,
  ctx: DreamContext,
  options?: { includeBiometrics?: boolean },
): string {
  const includeBiometrics = options?.includeBiometrics ?? true
  const emotionLabel = DREAM_EMOTION_MAP[dream.waking_emotion]?.label ?? dream.waking_emotion
  const activeFlags = DREAM_FLAGS.filter((f) => dream[f.key]).map((f) => f.label)
  const title = dream.title?.trim() || autoTitleFromDream(dream.content)

  let timeLabel = ""
  try {
    const d = new Date(dream.recorded_at)
    if (!Number.isNaN(d.getTime())) {
      const hh = String(d.getHours()).padStart(2, "0")
      const mm = String(d.getMinutes()).padStart(2, "0")
      timeLabel = ` alle ${hh}:${mm}`
    }
  } catch {
    timeLabel = ""
  }

  const contextLines: string[] = []
  if (includeBiometrics) {
    if (ctx.sleepHours != null || ctx.hrvMs != null || ctx.restingHr != null) {
      const sleepParts: string[] = []
      if (ctx.sleepHours != null) sleepParts.push(`Sonno ${ctx.sleepHours.toFixed(1)} h`)
      if (ctx.sleepRecoveryScore != null) sleepParts.push(`stima recupero sonno ${ctx.sleepRecoveryScore}/100`)
      if (ctx.hrvMs != null) sleepParts.push(`HRV ${ctx.hrvMs} ms`)
      if (ctx.restingHr != null) sleepParts.push(`FC riposo ${ctx.restingHr} bpm`)
      contextLines.push(`- Sonno & HRV (${dream.dream_date}): ${sleepParts.join(", ")}`)
    }
    if (ctx.dayCheckin) contextLines.push(formatCheckinLine("Check-in mentale del giorno", ctx.dayCheckin))
    if (ctx.prevEveningCheckin) contextLines.push(formatCheckinLine("Check-in sera precedente", ctx.prevEveningCheckin))
  } else {
    contextLines.push(
      "- Dati biometrici esclusi su scelta dell'utente: concentrati sul racconto, sull'emozione al risveglio e sugli eventuali tag ricorrenti.",
    )
  }
  if (ctx.recurringTags.length > 0) {
    contextLines.push(`- Tag ricorrenti nei sogni degli ultimi 30 giorni: ${ctx.recurringTags.join(", ")}`)
  }

  const lines = [
    "Agisci come un esperto interprete di sogni con approccio psicologico, lucido, concreto ed empirico (niente esoterismo, simbolismi vaghi o frasi fatte). Usa il mio contesto fisiologico e mentale per fare collegamenti realistici.",
    "",
    "### Sogno registrato",
    `- Data: ${dream.dream_date}${timeLabel}`,
    `- Titolo: ${title}`,
    `- Emozione al risveglio: ${emotionLabel} (intensità ${dream.emotion_intensity}/5)`,
    `- Qualità / Frammentazione: ${activeFlags.length > 0 ? activeFlags.join(", ") : "Standard (nessun flag attivo)"}`,
    `- Tag tematici: ${dream.tags.length > 0 ? dream.tags.join(", ") : "Nessuno"}`,
    "",
    "Racconto grezzo:",
    `"""`,
    dream.content.trim(),
    `"""`,
    "",
    "### Contesto automatico Vitruvian",
    ...(contextLines.length > 0
      ? contextLines
      : ["- Nessun dato biometrico o check-in registrato per questa data: basati esclusivamente sul racconto e sull'emozione al risveglio."]),
    "",
    "### Cosa ti chiedo (rispondi in italiano, in modo chiaro e strutturato)",
    "1. **Interpretazione approfondita**: leggi le emozioni, i conflitti e le metafore del sogno in chiave psicologica concreta.",
    "2. **Collegamento con il momento attuale**: integra sonno, HRV, stress/rimuginio ed eventuali temi ricorrenti per individuare cosa sta elaborando la mente.",
    "3. **2–3 Azioni pratiche**: scrivi esattamente 2 o 3 spunti operativi brevi e concreti, uno per riga in elenco puntato `- `, per alleggerire il carico mentale oggi.",
  ]

  return lines.join("\n")
}

/**
 * Estrae in modo euristico fino a 3 azioni pratiche dall'analisi AI incollata.
 * Dà priorità alle righe puntate dopo intestazioni tipo "Azioni / Consigli / Spunti".
 */
export function extractActionSuggestions(aiText: string): string[] {
  const raw = aiText.trim()
  if (!raw) return []

  const lines = raw.split(/\r?\n/)
  const cleanBullet = (line: string) =>
    line
      .trim()
      .replace(/^(?:[-*•–—]|\d+[.)])\s+/, "")
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/`([^`]*)`/g, "$1")
      .trim()

  const isBullet = (line: string) => /^(?:[-*•–—]|\d+[.)])\s+\S/.test(line.trim())
  const isActionHeader = (line: string) =>
    /(?:azioni?\s+pratiche?|consigli?\s+pratici?|spunti?\s+(?:pratici|operativi)|prossimi\s+passi|cosa\s+fare)/i.test(line)
  const isGenericHeader = (line: string) => /^(?:#{1,4}\s|\d+[.)]\s+\*\*[A-Z]|\*\*[A-Z].*\*\*:?\s*$)/.test(line.trim())

  const sectionBullets: string[] = []
  const fallbackBullets: string[] = []
  let inActionSection = false

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue

    if (isActionHeader(trimmed)) {
      inActionSection = true
      continue
    }

    if (inActionSection && isGenericHeader(trimmed) && !isBullet(trimmed)) {
      inActionSection = false
      continue
    }

    if (isBullet(trimmed)) {
      const cleaned = cleanBullet(trimmed)
      if (cleaned.length >= 10 && cleaned.length <= 180) {
        if (inActionSection) sectionBullets.push(cleaned)
        else fallbackBullets.push(cleaned)
      }
    }
  }

  const chosen = sectionBullets.length > 0 ? sectionBullets : fallbackBullets
  const seen = new Set<string>()
  const unique: string[] = []
  for (const item of chosen) {
    const key = item.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(item.length > 160 ? `${item.slice(0, 157).trim()}…` : item)
    if (unique.length >= 3) break
  }
  return unique
}

/** Analizza pattern ricorrenti dei sogni incrociandoli con sonno e check-in mentale. */
export function analyzeDreamPatterns(
  dreams: ReadonlyArray<DreamEntry>,
  mentalLogs: ReadonlyArray<MentalLogLite>,
  healthDays: ReadonlyArray<HealthDayLite>,
): DreamPatterns {
  const healthByDay = new Map<string, HealthDayLite>()
  for (const h of healthDays) healthByDay.set(h.day, h)
  const mentalByDay = new Map<string, MentalLogLite>()
  for (const m of mentalLogs) mentalByDay.set(m.log_date, m)

  const tagCounts = new Map<string, { tag: string; count: number }>()
  const sleepAgitated: number[] = []
  const sleepCalm: number[] = []
  let agitatedCount = 0
  let calmCount = 0
  let agitatedWithMentalData = 0
  let agitatedHighStress = 0

  for (const d of dreams) {
    for (const raw of d.tags ?? []) {
      const tag = raw.trim()
      if (!tag) continue
      const key = tag.toLowerCase()
      const prev = tagCounts.get(key)
      if (prev) prev.count += 1
      else tagCounts.set(key, { tag, count: 1 })
    }

    const highTension = isHighTensionDream(d)
    const health = healthByDay.get(d.dream_date)
    const sleepHrs = health?.sleep_min != null ? health.sleep_min / 60 : null

    if (highTension) {
      agitatedCount += 1
      if (sleepHrs != null) sleepAgitated.push(sleepHrs)

      const dayLog = mentalByDay.get(d.dream_date)
      const prevLog = mentalByDay.get(shiftISO(d.dream_date, -1))
      const stressHigh =
        (dayLog?.stress_score ?? 0) >= 4 ||
        (dayLog?.rumination_score ?? 0) >= 4 ||
        (prevLog?.stress_score ?? 0) >= 4 ||
        (prevLog?.rumination_score ?? 0) >= 4
      const hasMental = dayLog != null || prevLog != null
      if (hasMental) {
        agitatedWithMentalData += 1
        if (stressHigh) agitatedHighStress += 1
      }
    } else if (d.waking_emotion === "calma" || d.waking_emotion === "sollievo") {
      calmCount += 1
      if (sleepHrs != null) sleepCalm.push(sleepHrs)
    }
  }

  const topTags = Array.from(tagCounts.values())
    .toSorted((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "it"))
    .slice(0, 6)

  const avgSleepAgitated = mean(sleepAgitated)
  const avgSleepCalm = mean(sleepCalm)
  const highStressAgitatedPct =
    agitatedWithMentalData > 0 ? Math.round((agitatedHighStress / agitatedWithMentalData) * 100) : null

  const insights: string[] = []
  if (topTags[0] && topTags[0].count >= 2) {
    insights.push(`Il tema più ricorrente è "${topTags[0].tag}" (${topTags[0].count} sogni).`)
  }
  if (avgSleepAgitated != null && avgSleepCalm != null && Math.abs(avgSleepCalm - avgSleepAgitated) >= 0.4) {
    const diff = (avgSleepCalm - avgSleepAgitated).toFixed(1)
    if (avgSleepCalm > avgSleepAgitated) {
      insights.push(`Nelle notti calme dormi in media ${diff} h in più rispetto alle notti con sogni agitati.`)
    } else {
      insights.push(`La durata del sonno è simile o leggermente superiore nelle notti agitate (delta ${Math.abs(Number(diff)).toFixed(1)} h).`)
    }
  }
  if (highStressAgitatedPct != null && agitatedWithMentalData >= 2 && highStressAgitatedPct >= 50) {
    insights.push(`Il ${highStressAgitatedPct}% dei sogni ad alta tensione coincide con stress o rimuginio alto (≥ 4/5).`)
  }

  return {
    totalDreams: dreams.length,
    topTags,
    agitatedCount,
    calmCount,
    avgSleepAgitated: avgSleepAgitated != null ? Number(avgSleepAgitated.toFixed(1)) : null,
    avgSleepCalm: avgSleepCalm != null ? Number(avgSleepCalm.toFixed(1)) : null,
    highStressAgitatedPct,
    insights: insights.slice(0, 3),
  }
}

/**
 * Alert puramente informativo e non invasivo: segnala se nelle ultime 3 notti
 * ci sono almeno 2 notti distinte con sogni ad alta tensione o frammentati.
 * NON altera mai i punteggi numerici di Readiness o Stato Vitruvian.
 */
export function evaluateDreamSoftAlert(
  dreams: ReadonlyArray<DreamEntry>,
  today: string,
): DreamSoftAlert | null {
  const tenseDates = new Set<string>()
  for (const d of dreams) {
    const delta = daysBetween(d.dream_date, today)
    if (delta < 0 || delta > 2) continue
    if (isHighTensionDream(d)) tenseDates.add(d.dream_date)
  }

  if (tenseDates.size < 2) return null

  return {
    active: true,
    recentTenseNights: tenseDates.size,
    headline: `${tenseDates.size} notti agitate negli ultimi 3 giorni`,
    detail: "Segnale informativo (non altera i punteggi fisici): valuta una breve decompressione serale o uno scarico nel diario.",
  }
}

export interface DreamStudioKpis {
  total: number
  last14Days: number
  pendingAiCount: number
  agitatedSharePct: number | null
  topTag: string | null
}

/** Sintesi numerica compatta per la KPI strip del Biometric Dream Studio. */
export function summarizeDreamStudioKpis(
  dreams: ReadonlyArray<DreamEntry>,
  referenceDateISO?: string,
): DreamStudioKpis {
  const ref =
    referenceDateISO ??
    (() => {
      const now = new Date()
      const pad = (n: number) => String(n).padStart(2, "0")
      return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    })()

  let last14Days = 0
  let pendingAiCount = 0
  let agitatedCount = 0
  const tagCounts = new Map<string, { label: string; count: number }>()

  for (const d of dreams) {
    const delta = daysBetween(d.dream_date, ref)
    if (delta >= 0 && delta <= 14) last14Days += 1
    if (!d.ai_analysis?.trim()) pendingAiCount += 1
    if (isHighTensionDream(d)) agitatedCount += 1

    for (const raw of d.tags ?? []) {
      const label = raw.trim()
      if (!label) continue
      const key = label.toLowerCase()
      const prev = tagCounts.get(key)
      if (prev) prev.count += 1
      else tagCounts.set(key, { label, count: 1 })
    }
  }

  const topTagEntry = Array.from(tagCounts.values()).toSorted(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, "it"),
  )[0]

  return {
    total: dreams.length,
    last14Days,
    pendingAiCount,
    agitatedSharePct: dreams.length === 0 ? null : Math.round((agitatedCount / dreams.length) * 100),
    topTag: topTagEntry?.label ?? null,
  }
}
