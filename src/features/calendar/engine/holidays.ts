/**
 * Festività italiane (inclusa Pasqua e Pasquetta dinamiche) + periodi personali
 * (esami, vacanze, settimane intense, scarico) e regole di adattamento.
 */
import { daysBetween, shiftISO } from "@/lib/format"
import type { CalendarPeriod } from "@/types/domain"

export interface PeriodMatch {
  id: string
  label: string
  kind: CalendarPeriod["kind"]
  start_date: string
  end_date: string
  pause_streaks: boolean
  calorie_mode: CalendarPeriod["calorie_mode"]
  training_mode: CalendarPeriod["training_mode"]
  isSystemHoliday: boolean
  notes?: string | null
}

/** Algoritmo gregoriano (Anonymous/Meeus) per la domenica di Pasqua (YYYY-MM-DD). */
export function easterDate(year: number): string {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

/** Tutte le festività italiane principali di un anno solare. */
export function italianHolidays(year: number): PeriodMatch[] {
  const easter = easterDate(year)
  const pasquetta = shiftISO(easter, 1)
  const fixed: Array<[string, string]> = [
    [`${year}-01-01`, "Capodanno"],
    [`${year}-01-06`, "Epifania"],
    [easter, "Pasqua"],
    [pasquetta, "Pasquetta"],
    [`${year}-04-25`, "Festa della Liberazione"],
    [`${year}-05-01`, "Festa dei Lavoratori"],
    [`${year}-06-02`, "Festa della Repubblica"],
    [`${year}-08-15`, "Ferragosto"],
    [`${year}-11-01`, "Ognissanti"],
    [`${year}-12-08`, "Immacolata Concezione"],
    [`${year}-12-24`, "Vigilia di Natale"],
    [`${year}-12-25`, "Natale"],
    [`${year}-12-26`, "Santo Stefano"],
    [`${year}-12-31`, "San Silvestro"],
  ]
  return fixed.map(([date, label]) => ({
    id: `it-${date}`,
    label,
    kind: "holiday",
    start_date: date,
    end_date: date,
    pause_streaks: true,
    calorie_mode: "flexible",
    training_mode: date === `${year}-12-25` || date === `${year}-01-01` || date === easter ? "pause" : "reduced",
    isSystemHoliday: true,
  }))
}

export interface ActivePeriodContext {
  active: PeriodMatch[]
  upcoming: PeriodMatch[]
  justEnded: PeriodMatch | null
  pauseStreaks: boolean
  calorieMode: CalendarPeriod["calorie_mode"]
  trainingMode: CalendarPeriod["training_mode"]
  /** date ISO da non penalizzare nel calcolo aderenza/streak */
  pausedDates: Set<string>
  bannerText: string | null
}

export function getActivePeriodContext(todayISO: string, userPeriods: CalendarPeriod[] = []): ActivePeriodContext {
  const year = Number(todayISO.slice(0, 4)) || 2026
  const holidays = [...italianHolidays(year - 1), ...italianHolidays(year), ...italianHolidays(year + 1)]
  const custom: PeriodMatch[] = userPeriods.map((p) => ({
    id: p.id,
    label: p.label,
    kind: p.kind,
    start_date: p.start_date,
    end_date: p.end_date,
    pause_streaks: p.pause_streaks,
    calorie_mode: p.calorie_mode,
    training_mode: p.training_mode,
    isSystemHoliday: false,
    notes: p.notes,
  }))
  const all = [...custom, ...holidays]

  const active = all.filter((p) => todayISO >= p.start_date && todayISO <= p.end_date)
  const in3 = shiftISO(todayISO, 3)
  const upcoming = all
    .filter((p) => p.start_date > todayISO && p.start_date <= in3)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))

  const twoDaysAgo = shiftISO(todayISO, -2)
  const endedRecent = all
    .filter((p) => p.end_date < todayISO && p.end_date >= twoDaysAgo && active.length === 0)
    .sort((a, b) => b.end_date.localeCompare(a.end_date))
  const justEnded = endedRecent[0] ?? null

  const pausedDates = new Set<string>()
  const from30 = shiftISO(todayISO, -35)
  for (const p of all) {
    if (!p.pause_streaks || p.end_date < from30 || p.start_date > shiftISO(todayISO, 1)) continue
    // biome-ignore lint/complexity/useMathMinMax: ISO date strings must be compared lexicographically
    let cur = p.start_date < from30 ? from30 : p.start_date
    const lim = p.end_date > todayISO ? todayISO : p.end_date
    while (cur <= lim) {
      pausedDates.add(cur)
      cur = shiftISO(cur, 1)
    }
  }

  const pauseStreaks = active.some((p) => p.pause_streaks)
  const calPriority: Record<CalendarPeriod["calorie_mode"], number> = { pause: 3, maintenance: 2, flexible: 1, normal: 0 }
  const trPriority: Record<CalendarPeriod["training_mode"], number> = { pause: 3, deload: 2, reduced: 1, normal: 0 }

  let calorieMode: CalendarPeriod["calorie_mode"] = "normal"
  let trainingMode: CalendarPeriod["training_mode"] = "normal"
  for (const p of active) {
    if (calPriority[p.calorie_mode] > calPriority[calorieMode]) calorieMode = p.calorie_mode
    if (trPriority[p.training_mode] > trPriority[trainingMode]) trainingMode = p.training_mode
  }

  let bannerText: string | null = null
  if (active.length > 0) {
    const first = active[0]!
    bannerText = `${first.label}: modalità flessibile attiva${pauseStreaks ? " (streak protetta, nessuna penalità)" : ""}.`
  } else if (upcoming.length > 0) {
    const next = upcoming[0]!
    const d = daysBetween(todayISO, next.start_date)
    bannerText = `${next.label} tra ${d === 1 ? "domani" : `${d} giorni`}: l'app adatterà obiettivi e streak.`
  } else if (justEnded) {
    bannerText = `Bentornato dopo ${justEnded.label}: riparti con gradualità questa settimana.`
  }

  return { active, upcoming, justEnded, pauseStreaks, calorieMode, trainingMode, pausedDates, bannerText }
}
