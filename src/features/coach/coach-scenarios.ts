/**
 * Dossier compatti ad alta densità di segnale (€0/mese):
 * serializzano solo i dati pertinenti allo scenario scelto per ridurre i token
 * copiati verso Gemini / ChatGPT / Claude esterni.
 */
import type { AdviceInput } from "@/features/advice/engine/advice"
import { formatNumber, todayISO } from "@/lib/format"

export type CoachScenarioId = "nutrition_checkin" | "training_change" | "labs_supplements" | "stall_deload"

export interface CoachScenarioDef {
  id: CoachScenarioId
  label: string
  hint: string
}

export const COACH_SCENARIOS: CoachScenarioDef[] = [
  { id: "nutrition_checkin", label: "Check-in Nutrizionista", hint: "BIA, TDEE, aderenza dieta ed esami chiave" },
  { id: "training_change", label: "Cambio Scheda", hint: "Volume muscolare, sedute recenti e punti deboli" },
  { id: "labs_supplements", label: "Esami & Integratori", hint: "Referti fuori range e stack attivo" },
  { id: "stall_deload", label: "Stallo / Deload", hint: "Sonno, HRV, fatica e bilancio energetico" },
]

export function buildScenarioDossier(id: CoachScenarioId, input: AdviceInput): string {
  const lines: string[] = [`# VITRUVIAN DOSSIER · ${COACH_SCENARIOS.find((s) => s.id === id)?.label ?? id} (${todayISO()})`]
  const bio = input.bio

  if (id === "nutrition_checkin") {
    lines.push("Ruolo: agisci come nutrizionista sportivo basato su evidenze. Valuta aderenza, quota proteica e aggiustamenti kcal.")
    if (bio?.latest) {
      lines.push(`Peso: ${formatNumber(bio.latest.weight_kg, 1)} kg · Vita: ${formatNumber(bio.latest.waist_cm, 1)} cm · MG%: ${formatNumber(bio.latestBia?.fat_mass_pct ?? bio.latest.fat_mass_pct, 1)}%`)
    }
    if (input.balance?.tdee) lines.push(`TDEE stimato: ${formatNumber(input.balance.tdee, 0)} kcal · Delta piano: ${formatNumber(input.balance.delta, 0)} kcal`)
    if (input.planName) lines.push(`Piano attivo: ${input.planName} · Aderenza 14gg: ${input.mealAdherence ?? "n.d."}%`)
  } else if (id === "training_change") {
    lines.push("Ruolo: agisci come preparatore di ipertrofia e forza. Proponi aggiustamenti su split, volumi e progressioni.")
    const tr = input.training
    if (tr?.tree) lines.push(`Scheda attuale: ${tr.tree.plan.name} (${tr.plan?.sessionsPerWeek ?? tr.tree.days.length} gg/sett.)`)
    if (tr?.logged) lines.push(`Media ultime 4 sett.: ${formatNumber(tr.logged.sessionsPerWeek, 1)} sedute/sett.`)
    if (tr?.physique?.weaknesses?.length) {
      lines.push(`Distretti prioritari: ${tr.physique.weaknesses.map((w) => w.muscle).join(", ")}`)
    }
  } else if (id === "labs_supplements") {
    lines.push("Ruolo: analizza gli esami e lo stack integratori segnalando possibili gap o interazioni da verificare col medico.")
    if (input.labs?.latestDate) {
      const out = input.labs.series.filter((s) => s.latest.date === input.labs?.latestDate && (s.latest.flag === "high" || s.latest.flag === "low"))
      lines.push(`Ultimo referto (${input.labs.latestDate}): ${out.length ? out.map((s) => `${s.name} ${s.latest.value} ${s.unit ?? ""} (${s.latest.flag})`).join("; ") : "tutto nei range clinici"}`)
    }
    const activeSups = input.supplements.filter((s) => s.is_active)
    lines.push(`Integratori attivi (${activeSups.length}): ${activeSups.map((s) => `${s.name}${s.dose_label ? ` ${s.dose_label}` : ""}`).join(", ") || "nessuno"}`)
  } else {
    lines.push("Ruolo: valuta se serve uno scarico (deload), un refill calorico o una riduzione di volume/stress.")
    if (input.health) {
      lines.push(`Sonno 7gg: ${formatNumber(input.health.sleep_min.avg7, 1)} h · HRV 7gg: ${formatNumber(input.health.hrv_ms.avg7, 0)} ms (base ${formatNumber(input.health.hrv_ms.avg28, 0)}) · FC riposo: ${formatNumber(input.health.resting_hr.avg7, 0)} bpm`)
    }
    if (input.balance?.delta !== null && input.balance?.delta !== undefined) {
      lines.push(`Bilancio energetico: ${formatNumber(input.balance.delta, 0)} kcal/gg`)
    }
    if (input.latestCheckin) {
      lines.push(`Ultimo check-in (${input.latestCheckin.checkin_date}): energia ${input.latestCheckin.energy_score ?? "—"}, sonno ${input.latestCheckin.sleep_score ?? "—"}, stress ${input.latestCheckin.stress_score ?? "—"}`)
    }
  }

  lines.push("\nRispondi in italiano chiaro, diretto e con azioni concrete per le prossime 2 settimane.")
  return lines.join("\n")
}
