/**
 * Tecniche di allenamento, generazione delle serie previste, progressione dei
 * carichi (doppia progressione) e calcolo dei dischi per il bilanciere.
 */
import { formatNumber, isNum } from "@/lib/format"

import type { CompactSet, SchemeStep, SetType, Technique, TrainingExercise } from "../types"

export const TECHNIQUES: Record<Technique, { label: string; short: string; description: string }> = {
  straight: { label: "Serie classiche", short: "Classiche", description: "Stesso carico e stesso intervallo di ripetizioni in tutte le serie." },
  pyramid: { label: "Piramide crescente", short: "Piramide", description: "Si parte leggeri con più ripetizioni e si sale di carico scendendo di ripetizioni (es. 12-10-8-6)." },
  reverse_pyramid: { label: "Piramide inversa", short: "Piramide inv.", description: "Prima la serie più pesante a energie piene, poi −10% di carico e +2 ripetizioni a ogni serie." },
  drop_set: { label: "Drop set", short: "Drop set", description: "Nell'ultima serie, a cedimento tecnico, scali il 20% del carico e continui senza recupero (2 volte)." },
  rest_pause: { label: "Rest-pause", short: "Rest-pause", description: "Ultima serie a cedimento tecnico, 15 secondi di pausa e altre ripetizioni con lo stesso carico (2 volte)." },
  myo_reps: { label: "Myo-reps", short: "Myo-reps", description: "Una serie di attivazione da 12–15 ripetizioni, poi mini-serie da 3–5 con 15 secondi di pausa." },
  cluster: { label: "Cluster set", short: "Cluster", description: "Ogni serie è divisa in blocchi (es. 3+3+3) con 15–20 secondi di pausa: carichi più alti con buona tecnica." },
  amrap: { label: "AMRAP finale", short: "AMRAP", description: "Nell'ultima serie fai quante più ripetizioni possibili con buona tecnica: misura i progressi." },
  emom: { label: "EMOM", short: "EMOM", description: "Every Minute On the Minute: a ogni minuto esegui le ripetizioni previste e recuperi il tempo che resta." },
  tempo: { label: "Tempo controllato", short: "Tempo", description: "Cadenza prescritta (es. 3-1-1-0: 3 secondi in discesa, 1 di pausa, 1 in salita): più tensione con meno carico." },
}

export interface PlannedSet {
  label: string
  /** testo obiettivo, es. "8–10" o "AMRAP" */
  target: string
  reps: number | null
  weight: number | null
  type: SetType
  /** recupero dopo questa serie (secondi) */
  rest: number
}

/** Arrotonda a incrementi realistici: 2,5 kg con il bilanciere/macchine, 1 kg sotto i 20 kg. */
export function roundLoad(kg: number): number {
  if (kg <= 0) return 0
  return kg < 20 ? Math.round(kg) : Math.round(kg / 2.5) * 2.5
}

const DUMBBELL_RE = /manubr|dumbbell|\bdb\b|hammer|alzat|croci|concentrat|kickback/i

/** Arrotondamento realistico per attrezzo: manubri (step 2 kg), micro-isolamento (<12 kg -> 1 kg), bilanciere/macchine (2,5 kg). */
export function roundLoadForEquipment(kg: number, exerciseName = "", pattern = ""): number {
  if (kg <= 0) return 0
  if (kg < 12) return Math.round(kg)
  if (DUMBBELL_RE.test(exerciseName)) return Math.max(2, Math.round(kg / 2) * 2)
  if (pattern === "isolation" && kg < 20) return Math.round(kg)
  return Math.round(kg / 2.5) * 2.5
}

const kg = (x: number) => formatNumber(x, x % 1 ? 1 : 0)
const rng = (a: number | null, b: number | null) => (a && b && a !== b ? `${a}–${b}` : a ? String(a) : b ? String(b) : "")

export const SCHEME_PRESETS: Record<"pyramid" | "reverse_pyramid" | "custom", Array<{ label: string; reps: number[] }>> = {
  pyramid: [
    { label: "10-6-6-10", reps: [10, 6, 6, 10] },
    { label: "12-10-8-6", reps: [12, 10, 8, 6] },
    { label: "12-12-10-10", reps: [12, 12, 10, 10] },
    { label: "15-12-10-8", reps: [15, 12, 10, 8] },
    { label: "10-8-8-6", reps: [10, 8, 8, 6] },
  ],
  reverse_pyramid: [
    { label: "6-8-10-12", reps: [6, 8, 10, 12] },
    { label: "8-10-12", reps: [8, 10, 12] },
    { label: "6-8-8-10", reps: [6, 8, 8, 10] },
  ],
  custom: [
    { label: "10-6-6-10", reps: [10, 6, 6, 10] },
    { label: "12-12-10-10", reps: [12, 12, 10, 10] },
    { label: "12-10-8-6", reps: [12, 10, 8, 6] },
    { label: "10-10-12-12", reps: [10, 10, 12, 12] },
  ],
}

/** Genera uno schema iniziale modificabile serie per serie in base a tecnica, serie e range. */
export function defaultSetScheme(technique: Technique, sets: number, repsMin: number | null, repsMax: number | null): SchemeStep[] {
  const n = Math.max(1, Math.min(Math.round(sets || 3), 20))
  if (technique === "pyramid") {
    const out: SchemeStep[] = []
    const hasRange = isNum(repsMin) && isNum(repsMax) && repsMax - repsMin >= Math.max(3, n - 1)
    for (let i = 0; i < n; i++) {
      let reps: number
      if (hasRange) {
        const ratio = n === 1 ? 0 : i / (n - 1)
        reps = Math.max(1, Math.round((repsMax as number) - ((repsMax as number) - (repsMin as number)) * ratio))
      } else if (isNum(repsMin) && repsMin >= 10) {
        reps = Math.max(1, repsMin - i * 2)
      } else {
        const top = isNum(repsMin) ? repsMin : 6
        reps = Math.max(1, top + (n - 1 - i) * 2)
      }
      const load_pct = n === 1 ? 100 : Math.round(80 + (20 * i) / (n - 1))
      out.push({ reps, load_pct })
    }
    return out
  }
  if (technique === "reverse_pyramid") {
    const first = isNum(repsMin) ? repsMin : 6
    return Array.from({ length: n }, (_, i) => ({
      reps: Math.max(1, first + i * 2),
      load_pct: Math.max(60, Math.round(100 - 10 * i)),
    }))
  }
  const baseReps = Math.max(1, repsMin ?? repsMax ?? 10)
  return Array.from({ length: n }, () => ({ reps: baseReps, load_pct: null }))
}

/** Ridimensiona uno schema serie preservando tutti i valori già inseriti dall'utente. */
export function resizeSetScheme(scheme: SchemeStep[], targetSets: number, fallbackReps = 10): SchemeStep[] {
  const n = Math.max(1, Math.min(Math.round(targetSets || 1), 20))
  if (scheme.length >= n) return scheme.slice(0, n)
  const last = scheme[scheme.length - 1]
  const extra = Array.from({ length: n - scheme.length }, () => ({
    reps: last?.reps ?? Math.max(1, fallbackReps),
    load_pct: last?.load_pct ?? null,
  }))
  return [...scheme, ...extra]
}

/** Normalizza un `set_scheme` da array di oggetti, array numerico, JSON string o stringa "10-6-6-10". */
export function parseSetScheme(raw: unknown): SchemeStep[] | null {
  if (raw == null) return null
  if (typeof raw === "string") {
    const trimmed = raw.trim()
    if (!trimmed) return null
    if (trimmed.startsWith("[")) {
      try {
        return parseSetScheme(JSON.parse(trimmed))
      } catch {
        return null
      }
    }
    if (/^\d{1,2}(?:\s*[-–/]\s*\d{1,2}){1,19}$/.test(trimmed)) {
      const nums = trimmed.split(/\s*[-–/]\s*/).map((x) => Number(x))
      if (nums.every((v) => Number.isInteger(v) && v >= 1 && v <= 100)) {
        return nums.map((reps) => ({ reps, load_pct: null }))
      }
    }
    return null
  }
  if (!Array.isArray(raw) || raw.length === 0) return null
  const out: SchemeStep[] = []
  for (const item of raw) {
    if (typeof item === "number" && Number.isFinite(item)) {
      const r = Math.round(item)
      if (r >= 1 && r <= 100) out.push({ reps: r, load_pct: null })
      continue
    }
    if (item && typeof item === "object") {
      const obj = item as { reps?: unknown; load_pct?: unknown }
      const r = Math.round(Number(obj.reps))
      if (!Number.isFinite(r) || r < 1 || r > 100) continue
      const lp = obj.load_pct == null || obj.load_pct === "" ? null : Number(obj.load_pct)
      out.push({
        reps: r,
        load_pct: lp != null && Number.isFinite(lp) && lp >= 10 && lp <= 150 ? Math.round(lp) : null,
      })
    }
  }
  return out.length > 0 ? out : null
}

/**
 * Estrae uno schema serie esplicito dalle note (es. "Schema 10-6-6-10" o "Piramide 12-10-8-6")
 * ignorando sequenze di cadenza/tempo (es. "tempo 3-1-1-0"), zeri e date.
 */
export function extractSetSchemeFromNotes(
  notes: string | null | undefined,
  hint?: { sets?: number | null; reps_min?: number | null; reps_max?: number | null; technique?: Technique | null },
): SchemeStep[] | null {
  if (!notes) return null
  const re = /(?:^|[\s(,;:])([a-zàèéìòù]+\s*)?(\d{1,2}(?:\s*[-–/]\s*\d{1,2}){2,11})(?=$|[\s),;:.])/gi
  for (const match of notes.matchAll(re)) {
    const rawPrefix = (match[1] ?? "").trim().toLowerCase()
    const seqRaw = match[2] ?? ""
    if (/^(tempo|cadenza|tut|fermo|pausa|recupero|rest)$/i.test(rawPrefix)) continue
    // Esclude esplicitamente sequenze che precedono un tempo/cadenza
    const fullBefore = notes.slice(0, match.index ?? 0).trim().toLowerCase()
    if (/(?:tempo|cadenza|tut|fermo)\s*:?\s*$/.test(fullBefore)) continue

    const nums = seqRaw.split(/\s*[-–/]\s*/).map((x) => Number(x))
    if (nums.length < 3 || nums.some((n) => !Number.isInteger(n) || n < 1 || n > 60)) continue

    const hasExplicitKeyword = /(?:schema|piramid\w*|ripetizion\w*|serie|rip\.?)\s*:?\s*$/i.test(`${fullBefore} ${rawPrefix}`)
    const isPyramidTech = hint?.technique === "pyramid" || hint?.technique === "reverse_pyramid"
    const minVal = Math.min(...nums)
    const maxVal = Math.max(...nums)
    const matchesHint =
      hint?.sets != null &&
      nums.length === hint.sets &&
      (hint.reps_min == null || hint.reps_min === minVal) &&
      (hint.reps_max == null || hint.reps_max === maxVal)

    if (hasExplicitKeyword || isPyramidTech || matchesHint) {
      return nums.map((reps) => ({ reps, load_pct: null }))
    }
  }
  return null
}

/** Risolve lo schema effettivo: `set_scheme` strutturato oppure fallback sicuro dalle note. */
export function resolveEffectiveSetScheme(ex: {
  set_scheme?: unknown
  notes?: string | null
  sets?: number | null
  reps_min?: number | null
  reps_max?: number | null
  technique?: Technique | null
}): SchemeStep[] | null {
  const direct = parseSetScheme(ex.set_scheme)
  if (direct && direct.length > 0) return direct
  return extractSetSchemeFromNotes(ex.notes, ex)
}

/** Formatta uno schema serie personalizzato come "10-6-6-10". */
export function formatSetScheme(scheme: SchemeStep[] | null | undefined): string | null {
  if (!scheme || scheme.length === 0) return null
  return scheme.map((s) => s.reps).join("-")
}

/**
 * Serie previste per un esercizio, in base a tecnica e carico di lavoro.
 * Il carico di lavoro è quello della serie principale (suggerito dalla progressione).
 */
export function planSets(
  ex: Pick<TrainingExercise, "sets" | "reps_min" | "reps_max" | "rest_seconds" | "technique" | "set_scheme" | "duration_min"> & {
    name?: string
    pattern?: string | null
    notes?: string | null
  },
  work: number | null,
  strength = false,
): PlannedSet[] {
  const n = Math.max(1, ex.sets ?? 3)
  const rmin = ex.reps_min ?? ex.reps_max ?? null
  const rmax = ex.reps_max ?? ex.reps_min ?? null
  const rest = ex.rest_seconds ?? (strength ? 150 : 90)
  const exName = ex.name ?? ""
  const exPattern = ex.pattern ?? ""
  const w = (pct: number) =>
    isNum(work) ? (exName || exPattern ? roundLoadForEquipment(work * pct, exName, exPattern) : roundLoad(work * pct)) : null
  const out: PlannedSet[] = []
  const scheme: SchemeStep[] | null = resolveEffectiveSetScheme(ex)

  if (scheme) {
    scheme.forEach((s, i) => {
      const isLast = i === scheme.length - 1
      const isAmrapLast = isLast && ex.technique === "amrap"
      const isRpLast = isLast && ex.technique === "rest_pause"
      const isDropLast = isLast && ex.technique === "drop_set"
      out.push({
        label: isAmrapLast ? "AMRAP" : `Serie ${i + 1}`,
        target: isAmrapLast ? `${s.reps}+` : String(s.reps),
        reps: s.reps,
        weight: w((s.load_pct ?? 100) / 100),
        type: isAmrapLast || isRpLast ? 4 : 0,
        rest: isDropLast ? 0 : isRpLast ? 15 : rest,
      })
    })
    if (ex.technique === "drop_set") {
      out.push({ label: "Drop 1", target: "cedimento", reps: null, weight: w(0.8), type: 2, rest: 0 })
      out.push({ label: "Drop 2", target: "cedimento", reps: null, weight: w(0.64), type: 2, rest })
    } else if (ex.technique === "rest_pause") {
      out.push({ label: "Pausa 1", target: "+ rip.", reps: null, weight: w(1), type: 3, rest: 15 })
      out.push({ label: "Pausa 2", target: "+ rip.", reps: null, weight: w(1), type: 3, rest })
    }
    return out
  }

  switch (ex.technique) {
    case "pyramid":
    case "reverse_pyramid": {
      const steps = defaultSetScheme(ex.technique, n, ex.reps_min, ex.reps_max)
      steps.forEach((s, i) => {
        out.push({ label: `Serie ${i + 1}`, target: String(s.reps), reps: s.reps, weight: w((s.load_pct ?? 100) / 100), type: 0, rest })
      })
      return out
    }
    case "drop_set":
      for (let i = 0; i < n; i++) out.push({ label: `Serie ${i + 1}`, target: rng(rmin, rmax), reps: rmin, weight: w(1), type: 0, rest: i === n - 1 ? 0 : rest })
      out.push({ label: "Drop 1", target: "cedimento", reps: null, weight: w(0.8), type: 2, rest: 0 })
      out.push({ label: "Drop 2", target: "cedimento", reps: null, weight: w(0.64), type: 2, rest })
      return out
    case "rest_pause":
      for (let i = 0; i < n; i++) out.push({ label: `Serie ${i + 1}`, target: i === n - 1 ? "cedimento tecnico" : rng(rmin, rmax), reps: rmin, weight: w(1), type: i === n - 1 ? 4 : 0, rest: i === n - 1 ? 15 : rest })
      out.push({ label: "Pausa 1", target: "+ rip.", reps: null, weight: w(1), type: 3, rest: 15 })
      out.push({ label: "Pausa 2", target: "+ rip.", reps: null, weight: w(1), type: 3, rest })
      return out
    case "myo_reps": {
      const a = Math.max(rmax ?? 12, 12)
      out.push({ label: "Attivazione", target: rng(a, a + 3), reps: a, weight: w(1), type: 0, rest: 15 })
      for (let i = 1; i < Math.max(n, 4); i++) out.push({ label: `Mini ${i}`, target: "3–5", reps: 4, weight: w(1), type: 3, rest: i === Math.max(n, 4) - 1 ? rest : 15 })
      return out
    }
    case "amrap":
      for (let i = 0; i < n; i++) out.push({ label: i === n - 1 ? "AMRAP" : `Serie ${i + 1}`, target: i === n - 1 ? "max rip." : rng(rmin, rmax), reps: rmin, weight: w(1), type: i === n - 1 ? 4 : 0, rest })
      return out
    case "emom":
      for (let i = 0; i < n; i++) out.push({ label: `Minuto ${i + 1}`, target: rng(rmin, rmax), reps: rmin, weight: w(1), type: 0, rest: 60 })
      return out
    case "cluster": {
      const block = Math.max(2, Math.round((rmin ?? 6) / 3))
      for (let i = 0; i < n; i++) out.push({ label: `Serie ${i + 1}`, target: `${block}+${block}+${block}`, reps: block * 3, weight: w(1), type: 0, rest })
      return out
    }
    default:
      for (let i = 0; i < n; i++) out.push({ label: `Serie ${i + 1}`, target: rng(rmin, rmax), reps: rmin, weight: w(1), type: 0, rest })
      return out
  }
}

/* ------------------------------ Progressione ------------------------------ */

export interface Suggestion {
  weight: number | null
  direction: "up" | "same" | "down" | "new"
  reason: string
}

/**
 * Doppia progressione: resti sul carico finché chiudi TUTTE le serie al massimo
 * dell'intervallo di ripetizioni, poi aumenti. Se resti sotto il minimo, scali.
 */
export function suggestLoad(
  last: CompactSet[] | null,
  target: { reps_min: number | null; reps_max: number | null; load_kg?: number | null },
  opts: { strength: boolean },
): Suggestion {
  const working = (last ?? []).filter((s) => s[3] === 0 || s[3] === 4)
  const weights = working.map((s) => s[1]).filter((x): x is number => isNum(x) && x > 0)
  if (working.length === 0 || weights.length === 0) {
    return isNum(target.load_kg)
      ? { weight: target.load_kg, direction: "new", reason: "Carico indicato nella scheda." }
      : { weight: null, direction: "new", reason: "Prima volta: scegli un carico che ti lasci 2 ripetizioni di riserva." }
  }
  const work = Math.max(...weights)
  const top = working.filter((s) => s[1] === work)
  const rmax = target.reps_max ?? target.reps_min
  const rmin = target.reps_min ?? target.reps_max
  const step = work >= 40 || opts.strength ? 2.5 : work >= 8 ? 2 : 1
  if (!rmax || !rmin) {
    return { weight: work, direction: "same", reason: `Ultima volta ${kg(work)} kg × ${top.map((s) => s[0]).join("/")}: prova a fare una ripetizione in più.` }
  }
  const allTop = top.every((s) => s[0] >= rmax) && top.every((s) => !isNum(s[2]) || (s[2] as number) <= 9)
  const avg = top.reduce((a, s) => a + s[0], 0) / top.length
  if (allTop) {
    return { weight: roundLoad(work + step) || work + step, direction: "up", reason: `Hai chiuso tutte le serie a ${rmax} ripetizioni con ${kg(work)} kg: aumenta di ${kg(step)} kg.` }
  }
  if (avg < rmin - 1) {
    const down = roundLoad(work * 0.95)
    return { weight: down, direction: "down", reason: `Ultima volta in media ${formatNumber(avg, 1)} ripetizioni, sotto il minimo di ${rmin}: scala a ${kg(down)} kg e ricostruisci.` }
  }
  return { weight: work, direction: "same", reason: `Resta a ${kg(work)} kg e punta a ${rmax} ripetizioni in tutte le serie (ultima volta ${top.map((s) => s[0]).join("/")}).` }
}

/* --------------------------------- Dischi --------------------------------- */

export const BARBELL_EXERCISES = new Set([
  "bench_press",
  "incline_bench_press",
  "decline_bench_press",
  "close_grip_bench_press",
  "back_squat",
  "front_squat",
  "deadlift",
  "romanian_deadlift",
  "overhead_press",
  "barbell_row",
  "hip_thrust",
  "good_morning",
  "pendlay_row",
  "sumo_deadlift",
  "rack_pull",
])

const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25]

/** Dischi per lato (bilanciere olimpico da 20 kg). */
export function platesPerSide(total: number, bar = 20): { plates: number[]; remainder: number } | null {
  if (!isNum(total) || total < bar) return null
  let side = (total - bar) / 2
  const plates: number[] = []
  for (const p of PLATES) {
    while (side >= p - 1e-9) {
      plates.push(p)
      side -= p
    }
  }
  return { plates, remainder: Math.round(side * 2 * 100) / 100 }
}

/** Placeholder delle ripetizioni preso prioritariamente dalla scheda ("obiettivo"). */
export function suggestedRepsPlaceholder(
  s: { target: string; plannedReps?: number | null },
  prev: CompactSet | null,
): string {
  const t = s.target.trim()
  if (/^\d+(?:[–-]\d+)?$/.test(t)) return t
  if (isNum(s.plannedReps) && s.plannedReps > 0) return String(s.plannedReps)
  const firstNum = t.match(/\d+/)?.[0]
  if (firstNum) return firstNum
  return prev?.[0] ? String(prev[0]) : "–"
}

/** Valore di ripetizioni auto-inserito alla spunta se il campo è vuoto: segue la scheda. */
export function resolveRepsOnCheck(
  s: { target: string; plannedReps?: number | null },
  prev: CompactSet | null,
): string {
  if (isNum(s.plannedReps) && s.plannedReps > 0) return String(s.plannedReps)
  const firstNum = s.target.match(/\d+/)?.[0]
  if (firstNum) return firstNum
  return prev?.[0] ? String(prev[0]) : ""
}

/** Serie di riscaldamento suggerite prima della prima serie pesante (anche per carichi leggeri < 40 kg). */
export function warmupSets(work: number | null, strength: boolean): PlannedSet[] {
  if (!strength) return []
  if (!isNum(work) || work <= 0) {
    return [
      { label: "Riscaldamento", target: "10", reps: 10, weight: null, type: 1, rest: 60 },
      { label: "Riscaldamento", target: "6", reps: 6, weight: null, type: 1, rest: 60 },
    ]
  }
  if (work < 40) {
    const w1 = Math.max(0, roundLoad(work * 0.5))
    const w2 = Math.max(w1, roundLoad(work * 0.75))
    return [
      { label: "Riscaldamento", target: "8", reps: 8, weight: w1 || null, type: 1, rest: 45 },
      { label: "Riscaldamento", target: "5", reps: 5, weight: w2 || null, type: 1, rest: 60 },
    ]
  }
  return [
    { label: "Riscaldamento", target: "10", reps: 10, weight: roundLoad(Math.max(20, work * 0.4)), type: 1, rest: 60 },
    { label: "Riscaldamento", target: "5", reps: 5, weight: roundLoad(work * 0.6), type: 1, rest: 60 },
    { label: "Riscaldamento", target: "2", reps: 2, weight: roundLoad(work * 0.8), type: 1, rest: 90 },
  ]
}
