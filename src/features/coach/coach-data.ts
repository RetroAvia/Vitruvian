/**
 * "Fascicolo" dei dati personali per l'IA esterna: profilo, composizione,
 * circonferenze, analisi, referti, integratori, allenamento e alimentazione.
 * Testo semplice e compatto (poche migliaia di caratteri): si incolla nel prompt
 * o si scarica come file. Nessun dato identificativo oltre al nome scelto.
 */
import { ACTIVITY_LEVELS, MEAL_SLOT_LABELS, MEDICAL_KIND_LABELS, MEDICAL_OUTCOME_LABELS } from "@/config/constants"
import type { AdviceInput } from "@/features/advice/engine/advice"
import { analyzeCyclePhase } from "@/features/biometrics/engine/cycle"
import { sameSegment } from "@/features/biometrics/engine/segments"
import { formatMetric, HEALTH_METRICS } from "@/features/health/engine/health"
import { mealText } from "@/features/nutrition/engine/meal-text"
import { mealTotals } from "@/features/nutrition/engine/totals"
import type { DayWithMeals } from "@/features/nutrition/types"
import { setsLabel } from "@/features/training/engine/analysis"
import { MUSCLES } from "@/features/training/engine/catalog"
import { detectTrainingPhase } from "@/features/training/engine/phase"
import { latestSites, SITE_LABELS } from "@/features/training/engine/physique"
import { formatDate, formatNumber, isNum } from "@/lib/format"
import type { Profile } from "@/types/domain"

export interface SnapshotSections {
  body: boolean
  labs: boolean
  medical: boolean
  supplements: boolean
  training: boolean
  diet: boolean
}

export const SECTION_LABELS: Record<keyof SnapshotSections, string> = {
  body: "Corpo e composizione",
  labs: "Analisi del sangue",
  medical: "Referti medici",
  supplements: "Integratori",
  training: "Allenamento attuale",
  diet: "Dieta attuale",
}

const n = (v: number | null | undefined, d = 1) => (isNum(v) ? formatNumber(v, d) : "n.d.")

export function buildSnapshot(input: AdviceInput, diet: DayWithMeals[] | null, sections: SnapshotSections): string {
  const out: string[] = []
  const p = input.profile
  const bio = input.bio
  const L = bio?.latest
  const B = bio?.latestBia

  out.push("## PROFILO")
  out.push(`- Sesso: ${p?.sex === "female" ? "donna" : p?.sex === "male" ? "uomo" : "n.d."} · età: ${bio?.age ?? "n.d."} anni · altezza: ${n(p?.height_cm, 0)} cm`)
  out.push(`- Livello di attività quotidiana: ${p?.activity_level ? ACTIVITY_LEVELS[p.activity_level].label : "n.d."}`)
  if (p?.sex === "female") {
    const pExt = p as Profile & { cycle_tracking_enabled?: boolean | null; cycle_last_start?: string | null; cycle_length_days?: number | null }
    const cycle = analyzeCyclePhase({
      enabled: pExt.cycle_tracking_enabled,
      lastStart: pExt.cycle_last_start,
      lengthDays: pExt.cycle_length_days,
      today: input.today,
    })
    if (cycle) {
      out.push(`- Fase ciclo: ${cycle.label}${cycle.retentionExpected ? " (possibile ritenzione idrica fisiologica e RPE più alto)" : ""}`)
    }
  }
  if (p?.goal) out.push(`- Obiettivo dichiarato: ${p.goal}`)
  const targets = [
    isNum(p?.target_weight_kg) ? `peso ${n(p?.target_weight_kg)} kg` : null,
    isNum(p?.target_fat_pct) ? `massa grassa ${n(p?.target_fat_pct)}%` : null,
    isNum(p?.target_waist_cm) ? `vita ${n(p?.target_waist_cm)} cm` : null,
    isNum(p?.target_ffm_kg) ? `massa magra ${n(p?.target_ffm_kg)} kg` : null,
  ].filter(Boolean)
  if (targets.length) out.push(`- Obiettivi numerici: ${targets.join(", ")}${p?.target_date ? ` entro il ${formatDate(p.target_date, "long")}` : ""}`)

  if (sections.body && L) {
    out.push("", `## COMPOSIZIONE CORPOREA (ultima misura ${formatDate(L.checkup_date, "long")})`)
    out.push(`- Peso ${n(L.weight_kg)} kg · BMI ${n(L.bmi)}`)
    if (B) {
      out.push(`- Massa grassa ${n(B.fat_mass_pct)}% (${n(B.fat_mass_kg)} kg) · massa magra ${n(B.ffm_kg)} kg · FFMI ${n(B.ffmi)}`)
      out.push(`- Metabolismo basale (BIA) ${n(B.bmr_kcal, 0)} kcal · acqua ${n(B.total_body_water_pct)}% · grasso viscerale ${n(B.visceral_fat)}`)
    }
    if (bio?.energy.tdee) out.push(`- Fabbisogno stimato (TDEE) ${n(bio.energy.tdee, 0)} kcal/giorno`)
    const { values } = latestSites(bio?.chronological ?? [])
    const sites = Object.entries(values)
      .filter(([k]) => k in SITE_LABELS)
      .map(([k, v]) => `${SITE_LABELS[k]} ${n(v)} cm`)
    if (sites.length) out.push(`- Circonferenze: ${sites.join(", ")}`)
    if (isNum(L.waist_to_height)) out.push(`- Vita/altezza ${n(L.waist_to_height, 2)}`)
    if (isNum(L.waist_to_hip)) out.push(`- Vita/fianchi (WHR) ${n(L.waist_to_hip, 2)}`)

    // Confronto diretto Ultima Visita vs Visita Precedente (miglioramenti vs peggioramenti)
    const chrono = bio?.chronological ?? []
    const prev = chrono.length >= 2 ? chrono[chrono.length - 2] : null
    if (prev && prev.id !== L.id) {
      const biaComparable = sameSegment(bio?.segments ?? [], prev.id, L.id)
      const fmtD = (d: number, dec = 1, unit = "") => `${d >= 0 ? "+" : ""}${formatNumber(d, dec)}${unit ? ` ${unit}` : ""}`
      const better: string[] = []
      const worse: string[] = []
      const same: string[] = []
      const pushEval = (label: string, oldV: number | null, newV: number | null, lowerIsGood: boolean | null, dec = 1, unit = "") => {
        if (!isNum(oldV) || !isNum(newV)) return
        const delta = newV - oldV
        if (Math.abs(delta) < (dec === 2 ? 0.01 : 0.15)) {
          same.push(`${label} stabile (${formatNumber(newV, dec)}${unit ? ` ${unit}` : ""})`)
          return
        }
        const msg = `${label} ${fmtD(delta, dec, unit)} (${formatNumber(oldV, dec)} → ${formatNumber(newV, dec)})`
        if (lowerIsGood === null) same.push(msg)
        else if ((delta < 0) === lowerIsGood) better.push(msg)
        else worse.push(msg)
      }

      const wantsGainWeight = isNum(p?.target_weight_kg) && isNum(L.weight_kg) && p.target_weight_kg > L.weight_kg + 1
      const wantsLoseWeight = isNum(p?.target_weight_kg) && isNum(L.weight_kg) && p.target_weight_kg < L.weight_kg - 1
      pushEval("Peso", prev.weight_kg, L.weight_kg, wantsLoseWeight ? true : wantsGainWeight ? false : null, 1, "kg")
      if (biaComparable) {
        pushEval("Massa grassa %", prev.fat_mass_pct, L.fat_mass_pct, true, 1, "%")
        pushEval("Massa grassa kg", prev.fat_mass_kg, L.fat_mass_kg, true, 1, "kg")
        pushEval("Massa magra (FFM)", prev.ffm_kg, L.ffm_kg, false, 1, "kg")
        pushEval("FFMI", prev.ffmi, L.ffmi, false, 1, "")
      }
      pushEval("Vita", prev.waist_cm, L.waist_cm, true, 1, "cm")
      pushEval("Vita/altezza", prev.waist_to_height, L.waist_to_height, true, 2, "")
      pushEval("Fianchi", prev.hips_cm, L.hips_cm, null, 1, "cm")
      pushEval("Vita/fianchi", prev.waist_to_hip, L.waist_to_hip, true, 2, "")
      pushEval("Torace", prev.chest_cm, L.chest_cm, null, 1, "cm")
      pushEval("Braccio", prev.arm_cm, L.arm_cm, false, 1, "cm")
      pushEval("Coscia", prev.thigh_cm, L.thigh_cm, null, 1, "cm")

      out.push("", `## CONFRONTO ULTIMA VISITA VS VISITA PRECEDENTE (${formatDate(prev.checkup_date, "medium")} → ${formatDate(L.checkup_date, "medium")})`)
      out.push(`- Compatibilità BIA: ${biaComparable ? "stesso strumento (confronto diretto valido)" : "strumento diverso o BIA assente (confronto solo su peso e circonferenze)"}`)
      if (better.length) out.push(`- Miglioramenti: ${better.join("; ")}`)
      if (worse.length) out.push(`- Peggioramenti / aree da correggere: ${worse.join("; ")}`)
      if (same.length) out.push(`- Altre variazioni / stabilità: ${same.join("; ")}`)
    }

    // andamento: prima misura dell'ultimo anno vs ultima
    const year = (bio?.chronological ?? []).filter((c) => c.checkup_date >= `${Number(L.checkup_date.slice(0, 4)) - 1}${L.checkup_date.slice(4)}`)
    const first = year[0]
    if (first && first.id !== L.id) {
      const d = (a: number | null, b: number | null) => (isNum(a) && isNum(b) ? `${b - a >= 0 ? "+" : ""}${formatNumber(b - a, 1)}` : "n.d.")
      out.push(`- Andamento annuale da ${formatDate(first.checkup_date, "medium")}: peso ${d(first.weight_kg, L.weight_kg)} kg, massa grassa ${d(first.fat_mass_kg, B?.fat_mass_kg ?? null)} kg, massa magra ${d(first.ffm_kg, B?.ffm_kg ?? null)} kg, vita ${d(first.waist_cm, L.waist_cm)} cm`)
    }
    for (const f of input.forecasts) {
      out.push(`- Tendenza ${f.label.toLowerCase()}: ${f.direction === "reached" ? "obiettivo raggiunto" : f.direction === "toward" ? "verso l'obiettivo" : f.direction === "away" ? "si allontana dall'obiettivo" : "stabile"} (${formatNumber(f.perMonth, 2)} ${f.unit}/mese)`)
    }
  }

  const hs = input.health
  if (sections.body && hs) {
    const parts = (["steps", "sleep_min", "resting_hr", "active_kcal", "hrv_ms"] as const)
      .filter((m) => hs[m].avg7 !== null)
      .map((m) => `${HEALTH_METRICS[m].label.toLowerCase()} ${formatMetric(m, hs[m].avg7)}`)
    if (parts.length) out.push("", "## ATTIVITÀ QUOTIDIANA (Apple Salute, media ultimi 7 giorni)", `- ${parts.join(" · ")}`)
  }

  if (sections.labs && input.labs) {
    const labs = input.labs
    const out1 = labs.series.filter((s) => s.latest.flag === "high" || s.latest.flag === "low")
    out.push("", `## ANALISI DEL SANGUE (ultimo referto ${formatDate(labs.latestDate, "long")})`)
    if (out1.length) out.push(`- Fuori range: ${out1.map((s) => `${s.name} ${n(s.latest.value, s.digits)} ${s.unit ?? ""} (${s.latest.flag === "high" ? "alto" : "basso"}, rif. ${refText(s.latest.refLow, s.latest.refHigh, s.digits)})`).join("; ")}`)
    else out.push("- Tutti i valori nella norma")
    const labDeltas = labs.series
      .filter((s) => s.points.length >= 2 && isNum(s.latest.value) && isNum(s.points[s.points.length - 2]?.value))
      .map((s) => {
        const prevPt = s.points[s.points.length - 2]!
        const delta = (s.latest.value as number) - (prevPt.value as number)
        return { s, prevPt, delta, flagged: s.latest.flag === "high" || s.latest.flag === "low" || prevPt.flag === "high" || prevPt.flag === "low" }
      })
      .filter((x) => x.flagged && Math.abs(x.delta) > 0.01)
      .slice(0, 8)
    if (labDeltas.length) {
      out.push(
        `- Variazione rispetto al referto precedente: ${labDeltas
          .map(({ s, prevPt, delta }) => `${s.name} ${formatNumber(prevPt.value, s.digits)} → ${formatNumber(s.latest.value, s.digits)} ${s.unit ?? ""} (${delta >= 0 ? "+" : ""}${formatNumber(delta, s.digits)})`)
          .join("; ")}`,
      )
    }
    const inRange = labs.series.filter((s) => s.latest.date === labs.latestDate && s.latest.flag !== "high" && s.latest.flag !== "low" && isNum(s.latest.value))
    if (inRange.length) out.push(`- Nella norma: ${inRange.slice(0, 40).map((s) => `${s.name} ${n(s.latest.value, s.digits)}`).join(", ")}`)
  }

  if (sections.medical && input.medical && input.medical.reports.length) {
    out.push("", "## REFERTI MEDICI")
    for (const r of input.medical.reports.slice(0, 6)) {
      out.push(`- ${formatDate(r.report_date, "medium")} · ${MEDICAL_KIND_LABELS[r.kind]}: ${MEDICAL_OUTCOME_LABELS[r.outcome].toLowerCase()}${r.conclusion ? ` — ${r.conclusion}` : ""}`)
    }
  }

  if (sections.supplements) {
    const active = input.supplements.filter((s) => s.is_active)
    if (active.length) {
      out.push("", "## INTEGRATORI IN USO")
      for (const s of active) out.push(`- ${s.name}${s.brand ? ` (${s.brand})` : ""}${s.dose_label ? ` · ${s.dose_label}` : ""}${s.purpose ? ` · per ${s.purpose}` : ""}`)
    }
  }

  const tr = input.training
  const phase = detectTrainingPhase({
    profile: p,
    latestCheckup: L ?? null,
    recompType: bio?.lastRecomp?.type ?? null,
    forecasts: input.forecasts,
    balance: input.balance,
    labs: input.labs,
    health: hs,
    today: input.today,
  })
  if (sections.training && tr && tr.hasData) {
    out.push("", "## ALLENAMENTO ATTUALE")
    out.push(`- Fase rilevata dall'app: ${phase.label} (${phase.source === "manual" ? "manuale" : "automatica"}) — stato recupero: ${phase.recoveryStatus === "fatigued" ? "affaticato" : phase.recoveryStatus === "caution" ? "attenzione" : "ottimale"}`)
    if (phase.fatigueSignals.length) out.push(`- Segnali di fatica: ${phase.fatigueSignals.join("; ")}`)
    if (tr.tree) {
      out.push(`- Scheda attiva: ${tr.tree.plan.name} (${tr.tree.days.length} giorni)`)
      for (const d of tr.tree.days) out.push(`  - ${d.label}: ${d.exercises.map((e) => `${e.name} ${setsLabel(e)}`).join("; ")}`)
    }
    if (tr.logged.sessions > 0) out.push(`- Ultime 4 settimane: ${n(tr.logged.sessionsPerWeek)} sessioni/settimana${isNum(tr.logged.avgDuration) ? `, durata media ${n(tr.logged.avgDuration, 0)} min` : ""}${isNum(tr.logged.avgRpe) ? `, fatica media RPE ${n(tr.logged.avgRpe)}` : ""}`)
    const stalled = tr.progress.filter((x) => x.status === "stall" || x.status === "regress").slice(0, 6)
    if (stalled.length) out.push(`- Esercizi in stallo/calo: ${stalled.map((x) => `${x.name} (${x.status === "regress" ? "calo" : "stallo"})`).join(", ")}`)
    const loads = tr.progress.filter((x) => x.kind === "load" && isNum(x.last.best.weight)).slice(0, 15)
    if (loads.length) out.push(`- Carichi recenti (miglior serie): ${loads.map((x) => `${x.name} ${n(x.last.best.weight)} kg × ${x.last.best.reps}`).join("; ")}`)
    const weak = tr.physique.weaknesses.slice(0, 5)
    if (weak.length) out.push(`- Distretti carenti / da potenziare: ${weak.map((w) => MUSCLES[w.muscle]).join(", ")}`)
  }

  if (sections.diet && diet && diet.length) {
    out.push("", `## DIETA ATTUALE${input.planName ? ` (${input.planName})` : ""}`)
    for (const d of diet.slice(0, 7)) {
      out.push(`- ${d.label}:`)
      for (const m of d.meals) {
        const t = mealTotals(m)
        out.push(`  - ${m.label ?? MEAL_SLOT_LABELS[m.slot]} (${n(t.kcal, 0)} kcal): ${mealText(m.items)}`)
      }
    }
    if (input.mealAdherence !== null) out.push(`- Aderenza alla dieta (14 giorni): ${input.mealAdherence}%`)
  }

  if (input.latestCheckin || input.periodContext?.active.length || input.periodContext?.upcoming.length) {
    out.push("", "## CHECK-IN E CONTESTO CALENDARIO")
    if (input.latestCheckin) {
      const c = input.latestCheckin
      out.push(`- Ultimo check-in (${formatDate(c.checkin_date, "medium")}): stato ${c.mood_trend}, dieta ${c.diet_score ?? "—"}/5, allenamento ${c.training_score ?? "—"}/5, energia ${c.energy_score ?? "—"}/5, stress ${c.stress_score ?? "—"}/5, sonno ${c.sleep_score ?? "—"}/5`)
      if (c.notes) out.push(`- Note utente: ${c.notes}`)
    }
    if (input.periodContext?.active.length) {
      out.push(`- Periodi/festività attivi oggi: ${input.periodContext.active.map((x) => x.label).join(", ")}`)
    }
    if (input.periodContext?.upcoming.length) {
      out.push(`- In arrivo entro 3 giorni: ${input.periodContext.upcoming.map((x) => `${x.label} (${x.start_date})`).join(", ")}`)
    }
  }
  if (input.latestMentalLog || input.cognitiveLoad) {
    out.push("", "## BENESSERE MENTALE & CARICO COGNITIVO")
    if (input.latestMentalLog) {
      const m = input.latestMentalLog
      out.push(`- Stato mentale odierno: umore ${m.mood_score ?? "—"}/5, ansia ${m.anxiety_score ?? "—"}/5, rimuginio ${m.rumination_score ?? "—"}/5, lucidità ${m.mental_clarity ?? "—"}/5, caffeina ${m.caffeine_mg ?? "—"} mg`)
    }
    if (input.cognitiveLoad) {
      const c = input.cognitiveLoad
      out.push(`- Studio (ArachnoForge): ${c.study_minutes ?? 0} min oggi${c.next_exam_label ? ` · esame "${c.next_exam_label}" fra ${c.next_exam_days ?? "?"} gg` : ""}${c.recovery_day_active ? " · Recovery Day attivo" : ""}`)
    }
  }

  return out.join("\n")
}

function refText(lo: number | null, hi: number | null, digits: number) {
  if (isNum(lo) && isNum(hi)) return `${formatNumber(lo, digits)}–${formatNumber(hi, digits)}`
  if (isNum(lo)) return `> ${formatNumber(lo, digits)}`
  if (isNum(hi)) return `< ${formatNumber(hi, digits)}`
  return "n.d."
}
