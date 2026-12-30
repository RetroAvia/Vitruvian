"use client"

import { ClipboardCopy, FileDown, FileText, Printer, TriangleAlert } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { useSessionUser } from "@/components/layout/session-user-context"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { ACTIVITY_LEVELS, MEDICAL_KIND_LABELS, MEDICAL_OUTCOME_LABELS, SEX_LABELS, SUPPLEMENT_FORM_LABELS, SUPPLEMENT_FREQUENCY_LABELS } from "@/config/constants"
import { computeDelta, type DeltaBase } from "@/features/biometrics/engine/deltas"
import { computeGoals } from "@/features/biometrics/engine/goals"
import { METRICS, type MetricKey } from "@/features/biometrics/engine/metrics"
import { useBiometricReport } from "@/features/biometrics/hooks/use-biometric-report"
import { useHealthDays } from "@/features/health/api/health"
import { summarizeHealth } from "@/features/health/engine/health"
import { useLabResults } from "@/features/labs/api/labs"
import { derivedFlag } from "@/features/labs/engine/derived"
import { evaluateOptimalRange, formatOptimalRangeLabel } from "@/features/labs/engine/optimal-ranges"
import { analyzeLabs } from "@/features/labs/engine/report"
import { FLAG_LABELS } from "@/features/labs/engine/status"
import { useMedicalReports } from "@/features/medical/api/medical"
import { useDietPlans, useMealLogs, usePlanTree } from "@/features/nutrition/api/nutrition"
import { computeAdaptiveTdee } from "@/features/nutrition/engine/adaptive-tdee"
import { adherenceScore, adherenceSeries } from "@/features/nutrition/engine/adherence"
import { energyBalance, perKg } from "@/features/nutrition/engine/balance"
import { effectiveMealTotals } from "@/features/nutrition/engine/meal-log-details"
import { dayForDate, dayTotals } from "@/features/nutrition/engine/totals"
import { useSkincareProducts, useSkincareRoutines } from "@/features/skincare/api/skincare"
import { useSupplements } from "@/features/supplements/api/supplements"
import { computeTotals } from "@/features/supplements/engine/analysis"
import { useMesocycles } from "@/features/training/api/mesocycles"
import { MUSCLES } from "@/features/training/engine/catalog"
import { computeMesocycleProgress } from "@/features/training/engine/mesocycle"
import { useTraining } from "@/features/training/hooks/use-training"
import { GOAL_LABELS } from "@/features/training/types"
import { formatDate, formatNumber, formatSigned, isNum, shiftISO, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Checkup } from "@/types/domain"

const ROWS: MetricKey[] = ["weight", "fat_pct", "fat_kg", "ffm", "bmr", "tbw_pct", "visceral", "waist", "abdomen", "hips", "chest", "arm", "thigh", "ffmi", "whtr", "whr"]
const BASES: DeltaBase[] = ["previous", "segment", "baseline"]

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("break-inside-avoid", className)}>
      <h2 className="mb-3 border-b pb-1.5 text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">{title}</h2>
      {children}
    </section>
  )
}

export function ReportView() {
  const user = useSessionUser()
  const { report, profile, isPending, error } = useBiometricReport()
  const labsQ = useLabResults()
  const plansQ = useDietPlans()
  const activePlan = plansQ.data?.find((p) => p.is_active) ?? null
  const treeQ = usePlanTree(activePlan?.id ?? null)
  const from = useMemo(() => shiftISO(todayISO(), -30), [])
  // domande per il nutrizionista: per utente, sul solo dispositivo
  const NOTES_KEY = `vitruvian-report-questions:${user.id}`
  const logsQ = useMealLogs(from)
  const { report: training, workouts } = useTraining()
  const mesocyclesQ = useMesocycles()
  const supplementsQ = useSupplements()
  const [sections, setSections] = useState({
    biometrics: true,
    nutrition: true,
    training: true,
    labs: true,
    extras: true,
  })
  const medicalQ = useMedicalReports()
  const healthQ = useHealthDays(14)
  const skincareRoutQ = useSkincareRoutines()
  const skincareProdQ = useSkincareProducts()

  const activeSupplements = useMemo(
    () => (supplementsQ.data ?? []).filter((s) => s.is_active),
    [supplementsQ.data],
  )
  const supTotals = useMemo(
    () => computeTotals(supplementsQ.data ?? [], profile?.sex ?? null, todayISO()).totals,
    [supplementsQ.data, profile?.sex],
  )
  const recentMedical = useMemo(
    () => (medicalQ.data ?? []).toSorted((a, b) => b.report_date.localeCompare(a.report_date)).slice(0, 3),
    [medicalQ.data],
  )
  const health14 = useMemo(() => {
    const sum = summarizeHealth(healthQ.data ?? [], todayISO())
    if (!sum) return null
    const avg14 = (arr: Array<number | null>) => {
      const v = arr.filter((x): x is number => x !== null)
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
    }
    const steps = avg14(sum.steps.series14)
    const kcal = avg14(sum.active_kcal.series14)
    const sleep = avg14(sum.sleep_min.series14)
    const hr = avg14(sum.resting_hr.series14)
    if (steps === null && kcal === null && sleep === null && hr === null) return null
    return { steps, kcal, sleep, hr }
  }, [healthQ.data])
  const activeSkincareRoutines = useMemo(
    () => (skincareRoutQ.data ?? []).filter((r) => r.is_active),
    [skincareRoutQ.data],
  )
  const activeSkincareActives = useMemo(() => {
    const set = new Set<string>()
    for (const p of skincareProdQ.data ?? []) {
      if (!p.is_active) continue
      for (const a of p.actives) set.add(a)
    }
    return [...set]
  }, [skincareProdQ.data])

  function buildFullCopyText() {
    if (!report?.latest) return report?.notes ?? ""
    const lines: string[] = []
    lines.push(`VITRUVIAN · REPORT COMPLETO (${formatDate(todayISO(), "long")})`)
    lines.push(`Atleta: ${profile?.display_name || user.displayName}`)
    lines.push(`Ultima visita: ${formatDate(report.latest.checkup_date, "long")}`)
    lines.push("")
    lines.push("## MISURE E VARIAZIONI")
    const lBia = report.latestBia ?? report.latest
    for (const k of ROWS) {
      const m = METRICS[k]
      const target = m.bia ? lBia : report.latest
      const v = m.get(target)
      if (!isNum(v)) continue
      const dPrev = computeDelta(report.chronological, report.segments, target, m, "previous")
      const dStr = dPrev.value !== null ? ` (vs prec: ${formatSigned(dPrev.value, m.digits)}${m.unit ? ` ${m.unit}` : ""})` : ""
      lines.push(`- ${m.label}: ${formatNumber(v, m.digits)}${m.unit ? ` ${m.unit}` : ""}${dStr}`)
    }
    if (nutrition) {
      lines.push("")
      lines.push("## ALIMENTAZIONE")
      lines.push(`- Piano: ${nutrition.plan.name}${nutrition.kcal !== null ? ` (${formatNumber(nutrition.kcal, 0)} kcal)` : ""}`)
      if (nutrition.proteinKg !== null) lines.push(`- Proteine: ${formatNumber(nutrition.proteinKg, 1)} g/kg`)
      if (nutrition.adh.score !== null) lines.push(`- Aderenza 14g: ${formatNumber(nutrition.adh.score * 100, 0)}%`)
    }
    if (training?.hasData) {
      lines.push("")
      lines.push("## ALLENAMENTO")
      if (training.tree) lines.push(`- Scheda: ${training.tree.plan.name} (${training.plan?.sessionsPerWeek ?? training.tree.days.length} gg/sett.)`)
      lines.push(`- Media ultime 4 settimane: ${formatNumber(training.logged.sessionsPerWeek, 1)} sessioni/sett.`)
    }
    if (labs?.latestDate) {
      const out = labs.series.filter((s) => s.latest.date === labs.latestDate && (s.latest.flag === "high" || s.latest.flag === "low"))
      lines.push("")
      lines.push(`## ANALISI (${formatDate(labs.latestDate, "medium")})`)
      lines.push(out.length === 0 ? "- Tutto nella norma nei range disponibili." : out.map((s) => `- ${s.name}: ${formatNumber(s.latest.value, s.digits)} ${s.unit} (${FLAG_LABELS[s.latest.flag]})`).join("\n"))
    }
    if (activeSupplements.length > 0) {
      lines.push("")
      lines.push("## INTEGRATORI ATTIVI")
      for (const s of activeSupplements) lines.push(`- ${s.name}${s.dose_label ? ` · ${s.dose_label}` : ""} (${SUPPLEMENT_FREQUENCY_LABELS[s.frequency]})`)
    }
    if (recentMedical.length > 0) {
      lines.push("")
      lines.push("## REFERTI MEDICI RECENTI")
      for (const m of recentMedical) lines.push(`- ${formatDate(m.report_date, "short")} · ${m.title || MEDICAL_KIND_LABELS[m.kind]} (${MEDICAL_OUTCOME_LABELS[m.outcome]})`)
    }
    if (health14) {
      lines.push("")
      lines.push("## APPLE SALUTE (MEDIA 14 GIORNI)")
      const parts = [
        health14.steps !== null ? `Passi ${formatNumber(health14.steps, 0)}/gg` : null,
        health14.kcal !== null ? `Kcal attive ${formatNumber(health14.kcal, 0)}/gg` : null,
        health14.sleep !== null ? `Sonno ${formatNumber(health14.sleep, 1)} h` : null,
        health14.hr !== null ? `FC riposo ${formatNumber(health14.hr, 0)} bpm` : null,
      ].filter(Boolean)
      lines.push(`- ${parts.join(" · ")}`)
    }
    if (activeSkincareRoutines.length > 0) {
      lines.push("")
      lines.push("## SKINCARE ATTIVA")
      for (const r of activeSkincareRoutines) lines.push(`- ${r.slot.toUpperCase()} (${r.name}): ${r.steps.map((s) => s.product?.name ?? s.custom_label ?? "Step").join(" → ")}`)
    }
    if (questions.trim()) {
      lines.push("")
      lines.push("## DOMANDE E NOTE")
      lines.push(questions.trim())
    }
    return lines.join("\n")
  }

  const [questions, setQuestions] = useState("")
  useEffect(() => {
    try {
      // versione precedente senza utente: passa al primo account che apre il report
      const legacy = localStorage.getItem("vitruvian-report-questions")
      if (legacy !== null) {
        if (localStorage.getItem(NOTES_KEY) === null) localStorage.setItem(NOTES_KEY, legacy)
        localStorage.removeItem("vitruvian-report-questions")
      }
      setQuestions(localStorage.getItem(NOTES_KEY) ?? "")
    } catch {
      /* storage non disponibile */
    }
  }, [NOTES_KEY])
  function saveQuestions(v: string) {
    setQuestions(v)
    try {
      localStorage.setItem(NOTES_KEY, v)
    } catch {
      /* ignora */
    }
  }

  const labs = useMemo(
    () => (labsQ.data && labsQ.data.length > 0 ? analyzeLabs(labsQ.data, profile) : null),
    [labsQ.data, profile],
  )

  const nutrition = useMemo(() => {
    const tree = treeQ.data
    if (!tree || !report) return null
    const day = dayForDate(tree.days, todayISO())
    const totals = day ? dayTotals(day) : null
    const kcal = tree.plan.target_kcal ?? (totals && totals.kcal > 0 ? totals.kcal : null)
    const balance = energyBalance(kcal, report.energy.tdee, report.energy.bmr)
    const protein = totals && totals.protein_g > 0 ? totals.protein_g : tree.plan.target_protein_g
    const adh = adherenceScore(adherenceSeries(tree.days, logsQ.data ?? [], todayISO(), 14, tree.plan.valid_from))
    const byDate = new Map<string, number>()
    const mealById = new Map(tree.days.flatMap((d) => d.meals.map((m) => [m.id, m])))
    for (const l of logsQ.data ?? []) {
      if (l.status !== "done" && l.status !== "swapped") continue
      const m = mealById.get(l.meal_id)
      if (!m) continue
      byDate.set(l.log_date, (byDate.get(l.log_date) ?? 0) + effectiveMealTotals(m, l).macros.kcal)
    }
    const adaptive = computeAdaptiveTdee({
      weights: report.chronological.filter((c) => isNum(c.weight_kg)).map((c) => ({ date: c.checkup_date, weightKg: c.weight_kg as number })),
      intakes: [...byDate.entries()].map(([date, kcalVal]) => ({ date, kcal: kcalVal })),
      formulaTdee: report.energy.tdee,
      today: todayISO(),
    })
    return { plan: tree.plan, kcal, balance, proteinKg: perKg(protein, report.latest?.weight_kg), adh, adaptive }
  }, [treeQ.data, report, logsQ.data])

  const activeMesoStatus = useMemo(() => {
    const active = (mesocyclesQ.data ?? []).find((m) => m.status === "active")
    if (!active) return null
    return {
      name: active.name,
      progress: computeMesocycleProgress(active, workouts, todayISO(), training?.plan?.sessionsPerWeek ?? 4),
    }
  }, [mesocyclesQ.data, workouts, training?.plan?.sessionsPerWeek])

  const header = (
    <PageHeader
      icon={FileText}
      title="Report per il nutrizionista"
      description="Riepilogo da stampare o salvare in PDF prima del controllo. Le sezioni si compilano da sole con i tuoi dati."
      className="no-print"
      actions={
        <>
          <Button
            variant="outline"
            className="rounded-xl"
            onClick={() => {
              void navigator.clipboard.writeText(buildFullCopyText()).then(
                () => toast.success("Report completo copiato"),
                () => toast.error("Copia non riuscita"),
              )
            }}
          >
            <ClipboardCopy className="size-4" /> Copia testo
          </Button>
          {nutrition && (
            <Button asChild variant="outline" className="rounded-xl">
              <Link href={`/nutrition/pdf?plan=${nutrition.plan.id}`}>
                <FileDown className="size-4" /> Dieta in PDF
              </Link>
            </Button>
          )}
          <Button className="rounded-xl" onClick={() => window.print()}>
            <Printer className="size-4" /> Stampa / PDF
          </Button>
        </>
      }
    />
  )

  if (isPending) {
    return (
      <>
        {header}
        <Skeleton className="h-[600px] rounded-2xl" />
      </>
    )
  }
  if (error || !report?.latest) {
    return (
      <>
        {header}
        <EmptyState icon={TriangleAlert} title="Dati insufficienti" description={error?.message ?? "Registra almeno una visita."} />
      </>
    )
  }

  const latest = report.latest
  const latestBia = report.latestBia ?? latest
  const goals = computeGoals(profile, report.chronological)
  const issues = report.insights.filter((i) => i.kind === "alert" || i.kind === "watch")
  const strengths = report.insights.filter((i) => i.kind === "strength")

  return (
    <>
      {header}
      <div className="no-print mx-auto mb-4 flex max-w-4xl flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Sezioni PDF:</span>
        {(
          [
            ["biometrics", "Biometria"],
            ["nutrition", "Dieta & TDEE"],
            ["training", "Allenamento"],
            ["labs", "Esami"],
            ["extras", "Integratori & Salute"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={sections[key]}
            onClick={() => setSections((p) => ({ ...p, [key]: !p[key] }))}
            className={cn(
              "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
              sections[key] ? "border-primary/40 bg-primary/12 text-primary" : "border-border text-muted-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <article className="print-sheet glass-raised mx-auto w-full min-w-0 max-w-4xl space-y-8 rounded-2xl p-4 text-sm sm:p-10">
        {/* Intestazione */}
        <header className="flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neon">Vitruvian · Report di composizione corporea</p>
            <h1 className="mt-1 text-2xl font-semibold">{profile?.display_name || user.displayName}</h1>
            <p className="mt-1 text-muted-foreground">
              {[
                profile?.sex ? SEX_LABELS[profile.sex] : null,
                report.age !== null ? `${report.age} anni` : null,
                profile?.height_cm ? `${formatNumber(profile.height_cm, 0)} cm` : null,
                profile?.activity_level ? `attività ${ACTIVITY_LEVELS[profile.activity_level].label.toLowerCase()}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-muted-foreground">Generato il {formatDate(todayISO(), "long")}</p>
            <p>
              Ultima misura: <strong>{formatDate(latest.checkup_date, "long")}</strong>
            </p>
            {latest.protocol_name && <p className="text-muted-foreground">Strumento: {latest.protocol_name}</p>}
          </div>
        </header>

        {sections.biometrics && (
        <Section title="Misure e variazioni">
          <div className="w-full max-w-full overflow-x-auto">
            <table className="w-full tabular">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-1.5 pr-3 font-medium">Parametro</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Attuale</th>
                  <th className="py-1.5 pr-3 text-right font-medium">vs precedente</th>
                  <th className="py-1.5 pr-3 text-right font-medium">vs inizio strumento</th>
                  <th className="py-1.5 text-right font-medium">vs prima visita</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((k) => {
                  const m = METRICS[k]
                  const target: Checkup = m.bia ? latestBia : latest
                  const v = m.get(target)
                  if (!isNum(v)) return null
                  return (
                    <tr key={k} className="border-t">
                      <td className="py-1.5 pr-3">
                        {m.label}
                        {m.unit && <span className="text-muted-foreground"> ({m.unit})</span>}
                      </td>
                      <td className="py-1.5 pr-3 text-right font-semibold">{formatNumber(v, m.digits)}</td>
                      {BASES.map((b) => {
                        const d = computeDelta(report.chronological, report.segments, target, m, b)
                        return (
                          <td key={b} className="py-1.5 pr-3 text-right last:pr-0">
                            {d.value !== null ? formatSigned(d.value, m.digits) : d.comparable ? "—" : "n.c."}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            n.c. = non confrontabile: valore BIA misurato con uno strumento diverso. Massa magra (FFM) = peso − massa grassa.
          </p>
        </Section>
        )}

        {(report.lastRecomp || report.segmentRecomp) && (
          <Section title="Ricomposizione corporea">
            <ul className="space-y-1.5">
              {[report.lastRecomp, report.segmentRecomp].map((r, i) =>
                r && r.type !== "insufficient" && r.from ? (
                  <li key={i}>
                    <strong>{i === 0 ? "Ultimo intervallo" : "Con lo strumento attuale"}</strong> ({formatDate(r.from.checkup_date, "medium")} →{" "}
                    {formatDate(r.to.checkup_date, "medium")}): {r.title.toLowerCase()} — grasso {formatSigned(r.dFatKg, 1)} kg, massa magra{" "}
                    {formatSigned(r.dFfmKg, 1)} kg{r.dWaist !== null ? `, vita ${formatSigned(r.dWaist, 1)} cm` : ""}.
                  </li>
                ) : null,
              )}
            </ul>
          </Section>
        )}

        <div className="grid gap-8 sm:grid-cols-2">
          <Section title="Da discutere">
            {issues.length === 0 ? (
              <p className="text-muted-foreground">Nessuna anomalia rilevata.</p>
            ) : (
              <ul className="list-disc space-y-1.5 pl-4">
                {issues.map((i) => (
                  <li key={i.id}>
                    <strong>{i.title}.</strong> <span className="text-muted-foreground">{i.detail}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Punti di forza">
            <ul className="list-disc space-y-1.5 pl-4">
              {strengths.map((i) => (
                <li key={i.id}>{i.title}</li>
              ))}
            </ul>
          </Section>
        </div>

        {goals.length > 0 && (
          <Section title="Obiettivi">
            <ul className="grid gap-2 sm:grid-cols-2">
              {goals.map((g) => (
                <li key={g.key}>
                  <strong>{g.label}</strong>: {formatNumber(g.current, g.digits)} → {formatNumber(g.target, g.digits)} {g.unit}{" "}
                  <span className="text-muted-foreground">
                    ({g.achieved ? "raggiunto" : `${formatNumber((g.progress ?? 0) * 100, 0)}% del percorso`})
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {sections.nutrition && nutrition && (
          <Section title="Alimentazione & TDEE Adattivo">
            <ul className="space-y-1">
              <li>
                Piano attivo: <strong>{nutrition.plan.name}</strong>
                {nutrition.kcal !== null && ` · ${formatNumber(nutrition.kcal, 0)} kcal`}
              </li>
              {nutrition.adaptive.estimatedTdee !== null && (
                <li>
                  TDEE reale adattivo: <strong>{formatNumber(nutrition.adaptive.estimatedTdee, 0)} kcal</strong> (confidenza {nutrition.adaptive.confidence} · peso trend EMA {formatNumber(nutrition.adaptive.latestTrendKg, 1)} kg)
                </li>
              )}
              {nutrition.balance.status !== "unknown" && (
                <li>
                  Bilancio stimato: {formatSigned(nutrition.balance.delta, 0)} kcal/giorno rispetto al TDEE formula ({formatNumber(nutrition.balance.tdee, 0)} kcal)
                </li>
              )}
              {nutrition.proteinKg !== null && <li>Proteine: {formatNumber(nutrition.proteinKg, 1)} g/kg di peso</li>}
              {nutrition.adh.score !== null && (
                <li>
                  Aderenza ultime 2 settimane: {formatNumber(nutrition.adh.score * 100, 0)}% ({nutrition.adh.trackedDays} giorni registrati)
                </li>
              )}
            </ul>
            <p className="no-print mt-2">
              <Link href={`/nutrition/pdf?plan=${nutrition.plan.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-neon hover:underline">
                <FileDown className="size-3.5" /> Apri scheda completa della dieta in PDF →
              </Link>
            </p>
          </Section>
        )}

        {sections.training && training?.hasData && (
          <Section title="Allenamento & Mesociclo">
            <ul className="space-y-1">
              {activeMesoStatus && (
                <li>
                  Mesociclo attivo: <strong>{activeMesoStatus.name}</strong> — Settimana {activeMesoStatus.progress.currentWeek}/{activeMesoStatus.progress.weeksTotal} ({activeMesoStatus.progress.currentPhase.phaseLabel})
                </li>
              )}
              {training.tree && (
                <li>
                  Scheda: <strong>{training.tree.plan.name}</strong> · {GOAL_LABELS[training.tree.plan.goal] ?? training.tree.plan.goal} ·{" "}
                  {training.plan?.sessionsPerWeek ?? training.tree.days.length} giorni/settimana · {formatNumber(training.plan?.totalSets, 0)} serie settimanali
                </li>
              )}
              <li>
                Ultime 4 settimane: {formatNumber(training.logged.sessionsPerWeek, 1)} sessioni/settimana
                {training.adherence !== null && ` (costanza ${training.adherence}%)`}
                {training.logged.cardioMinPerWeek > 0 && ` · cardio ${formatNumber(training.logged.cardioMinPerWeek, 0)} min/settimana`}
                {workouts.length > 0 && ` · ${workouts.length} sedute totali`}
              </li>
              {training.progress.filter((p) => p.kind === "load").slice(0, 4).length > 0 && (
                <li>
                  Massimali stimati:{" "}
                  {training.progress
                    .filter((p) => p.kind === "load")
                    .slice(0, 4)
                    .map((p) => `${p.name} ${formatNumber(p.best.value, 0)} kg`)
                    .join(" · ")}
                </li>
              )}
              {training.physique.weaknesses.length > 0 && (
                <li>Distretti da potenziare: {training.physique.weaknesses.map((w) => MUSCLES[w.muscle].toLowerCase()).join(", ")}</li>
              )}
            </ul>
          </Section>
        )}

        {sections.labs && labs?.latestDate && (
          <Section title={`Analisi del sangue · ${formatDate(labs.latestDate, "long")}`}>
            {labs.series.filter((s) => s.latest.date === labs.latestDate && (s.latest.flag === "high" || s.latest.flag === "low")).length === 0 ? (
              <p>Tutti gli esami con range clinico di riferimento sono nella norma.</p>
            ) : (
              <ul className="list-disc space-y-1 pl-4">
                {labs.series
                  .filter((s) => s.latest.date === labs.latestDate && (s.latest.flag === "high" || s.latest.flag === "low"))
                  .map((s) => (
                    <li key={s.code}>
                      <strong>{s.name}</strong>: {formatNumber(s.latest.value, s.digits)} {s.unit} — {FLAG_LABELS[s.latest.flag].toLowerCase()}
                    </li>
                  ))}
              </ul>
            )}
            {(() => {
              const subopt = labs.series
                .map((s) => ({
                  s,
                  opt: evaluateOptimalRange({ code: s.code, name: s.name, value: s.latest.value, sex: profile?.sex ?? null }),
                }))
                .filter((x) => x.opt && (x.opt.status === "suboptimal_low" || x.opt.status === "suboptimal_high"))
              if (subopt.length === 0) return null
              return (
                <div className="mt-2.5 text-xs text-muted-foreground">
                  <p className="font-semibold text-foreground">Fuori target ottimale atletico (pur se eventualmente nei limiti clinici):</p>
                  <p className="mt-0.5">
                    {subopt
                      .map(({ s, opt }) => `${s.name} ${formatNumber(s.latest.value, s.digits)} (ottimale ${formatOptimalRangeLabel(opt!)})`)
                      .join(" · ")}
                  </p>
                </div>
              )
            })()}
            {labs.derived.length > 0 && (
              <p className="mt-2 text-muted-foreground">
                Indici:{" "}
                {labs.derived
                  .map((d) => `${d.name} ${formatNumber(d.points[d.points.length - 1]?.value, d.digits)} (${FLAG_LABELS[derivedFlag(d)].toLowerCase()})`)
                  .join(" · ")}
              </p>
            )}
          </Section>
        )}

        {sections.extras && activeSupplements.length > 0 && (
          <Section title="Integratori attivi">
            <ul className="grid gap-1 sm:grid-cols-2">
              {activeSupplements.map((s) => (
                <li key={s.id}>
                  <strong>{s.name}</strong>
                  {s.dose_label && ` · ${s.dose_label}`} ({SUPPLEMENT_FORM_LABELS[s.form]} · {SUPPLEMENT_FREQUENCY_LABELS[s.frequency]})
                </li>
              ))}
            </ul>
            {supTotals.length > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                Totali giornalieri (piano attivo):{" "}
                {supTotals
                  .slice(0, 12)
                  .map((t) => `${t.def.name} ${formatNumber(t.def.basis === "avg" ? t.avg : t.perDay, t.def.unit === "g" ? 1 : 0)} ${t.def.unit}`)
                  .join(" · ")}
              </p>
            )}
          </Section>
        )}

        {sections.extras && recentMedical.length > 0 && (
          <Section title="Referti medici recenti">
            <ul className="space-y-1">
              {recentMedical.map((m) => (
                <li key={m.id}>
                  {formatDate(m.report_date, "medium")} · <strong>{m.title || MEDICAL_KIND_LABELS[m.kind]}</strong> —{" "}
                  <span className="text-muted-foreground">{MEDICAL_OUTCOME_LABELS[m.outcome]}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {sections.extras && health14 && (
          <Section title="Apple Salute (media ultimi 14 giorni)">
            <p>
              {[
                health14.steps !== null ? `Passi ${formatNumber(health14.steps, 0)}/giorno` : null,
                health14.kcal !== null ? `Calorie attive ${formatNumber(health14.kcal, 0)} kcal/giorno` : null,
                health14.sleep !== null ? `Sonno ${formatNumber(health14.sleep, 1)} h/notte` : null,
                health14.hr !== null ? `FC a riposo ${formatNumber(health14.hr, 0)} bpm` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </Section>
        )}

        {sections.extras && activeSkincareRoutines.length > 0 && (
          <Section title="Skincare attiva">
            <ul className="space-y-1">
              {activeSkincareRoutines.map((r) => (
                <li key={r.id}>
                  <strong>{r.slot.toUpperCase()} ({r.name})</strong>:{" "}
                  {r.steps.map((s) => s.product?.name ?? s.custom_label ?? "Step").join(" → ")}
                </li>
              ))}
            </ul>
            {activeSkincareActives.length > 0 && (
              <p className="mt-1.5 text-xs text-muted-foreground">Principi attivi in uso: {activeSkincareActives.join(", ")}</p>
            )}
          </Section>
        )}

        <Section title="Domande e note per il controllo">
          <Textarea
            value={questions}
            onChange={(e) => saveQuestions(e.target.value)}
            rows={5}
            placeholder="Scrivi qui le domande da fare al nutrizionista (restano salvate su questo dispositivo)…"
            className="rounded-lg print:border-0 print:p-0"
          />
        </Section>

        <footer className="border-t pt-4 text-[11px] text-muted-foreground">
          Valori indicativi calcolati da Vitruvian sui dati inseriti; non costituiscono diagnosi medica.
        </footer>
      </article>
    </>
  )
}
