/**
 * Aggregatore puro per la Timeline Unificata dei Progressi:
 * unisce in ordine cronologico inverso (per mese YYYY-MM):
 *  - visite biometriche (Checkup)
 *  - foto progressi (ProgressPhoto)
 *  - record personali in palestra (ExerciseProgress / PRs)
 *  - check-in benessere (WellbeingCheckin)
 */
import { formatNumber, isNum } from "@/lib/format"
import type { Checkup, ProgressPhoto, WellbeingCheckin } from "@/types/domain"
import type { ExerciseProgress } from "@/features/training/engine/analysis"

export type TimelineEventKind = "checkup" | "photo" | "pr" | "checkin"

export interface TimelineEvent {
  id: string
  date: string
  kind: TimelineEventKind
  title: string
  detail: string
  href: string
  photo?: ProgressPhoto
}

export interface TimelineMonthGroup {
  monthKey: string // YYYY-MM
  label: string
  events: TimelineEvent[]
}

const IT_MONTHS = [
  "Gennaio",
  "Febbraio",
  "Marzo",
  "Aprile",
  "Maggio",
  "Giugno",
  "Luglio",
  "Agosto",
  "Settembre",
  "Ottobre",
  "Novembre",
  "Dicembre",
]

function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number)
  const name = m && m >= 1 && m <= 12 ? IT_MONTHS[m - 1] : ym
  return `${name} ${y ?? ""}`.trim()
}

const KIND_ORDER: Record<TimelineEventKind, number> = { checkup: 0, pr: 1, photo: 2, checkin: 3 }

export function buildProgressTimeline(opts: {
  checkups: Checkup[]
  photos: ProgressPhoto[]
  prs: ExerciseProgress[]
  checkins: WellbeingCheckin[]
}): TimelineMonthGroup[] {
  const events: TimelineEvent[] = []

  for (const c of opts.checkups) {
    const parts = [
      isNum(c.weight_kg) ? `${formatNumber(c.weight_kg, 1)} kg` : null,
      isNum(c.fat_mass_pct) ? `MG ${formatNumber(c.fat_mass_pct, 1)}%` : null,
      isNum(c.waist_cm) ? `Vita ${formatNumber(c.waist_cm, 1)} cm` : null,
      c.protocol_name ? c.protocol_name : null,
    ].filter(Boolean)
    events.push({
      id: `checkup:${c.id}`,
      date: c.checkup_date,
      kind: "checkup",
      title: `Visita #${c.visit_number}`,
      detail: parts.join(" · ") || "Controllo registrato",
      href: "/checkups",
    })
  }

  for (const p of opts.photos) {
    const catLabel =
      p.category === "physique"
        ? "Fisico"
        : p.category === "skincare"
          ? "Skincare"
          : p.category === "hair"
            ? "Capelli"
            : "Altro"
    events.push({
      id: `photo:${p.id}`,
      date: p.photo_date,
      kind: "photo",
      title: `Foto progressi (${catLabel})`,
      detail: p.notes?.trim() || `Angolo: ${p.angle}`,
      href: "/photos",
      photo: p,
    })
  }

  for (const pr of opts.prs) {
    events.push({
      id: `pr:${pr.code}:${pr.best.date}`,
      date: pr.best.date,
      kind: "pr",
      title: `Record ${pr.name}`,
      detail:
        pr.kind === "load"
          ? `${formatNumber(pr.best.value, 1)} kg e1RM (${formatNumber(pr.best.best.weight, 1)} kg × ${pr.best.best.reps})`
          : `${formatNumber(pr.best.value, 0)} ripetizioni`,
      href: "/training?tab=analysis",
    })
  }

  for (const ch of opts.checkins) {
    events.push({
      id: `checkin:${ch.id}`,
      date: ch.checkin_date,
      kind: "checkin",
      title: `Check-in benessere (${ch.mood_trend})`,
      detail: `Dieta ${ch.diet_score ?? "—"}/5 · Palestra ${ch.training_score ?? "—"}/5 · Energia ${ch.energy_score ?? "—"}/5`,
      href: "/checkin",
    })
  }

  events.sort((a, b) => b.date.localeCompare(a.date) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind])

  const groups = new Map<string, TimelineEvent[]>()
  for (const ev of events) {
    const key = ev.date.slice(0, 7)
    const arr = groups.get(key) ?? []
    arr.push(ev)
    groups.set(key, arr)
  }

  return [...groups.entries()].map(([monthKey, evs]) => ({
    monthKey,
    label: monthLabel(monthKey),
    events: evs,
  }))
}
