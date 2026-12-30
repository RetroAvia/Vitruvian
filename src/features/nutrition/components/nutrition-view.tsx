"use client"

import { Bot, FileText, Flame, LoaderCircle, Pencil, RefreshCw, Salad, ScanBarcode, Sparkles, Star, Trash2, TriangleAlert } from "lucide-react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { EmptyState } from "@/components/shared/empty-state"
import { AdvancedDisclosure, GuidedIntro } from "@/components/shared/experience-banner"
import { GlassCard } from "@/components/shared/glass-card"
import { InsightList } from "@/components/shared/insight-list"
import { PageHeader } from "@/components/shared/page-header"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { useBiometricReport } from "@/features/biometrics/hooks/use-biometric-report"
import { getActivePeriodContext } from "@/features/calendar/engine/holidays"
import { useCalendarPeriods } from "@/features/checkin/api/checkin"
import { buildNutritionCoachBrief } from "@/features/coach/engine/auto-coach"
import { formatDate, formatNumber, todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

import { useActivatePlan, useDeletePlan, useDietPlans, useMealLogs, usePlanTree, useSetMealLog } from "../api/nutrition"
import { useDietRecipes } from "../api/recipes"
import { adherenceScore, adherenceSeries } from "../engine/adherence"
import { energyBalance, perKg } from "../engine/balance"
import { buildNutritionInsights } from "../engine/insights"
import { effectiveMealTotals } from "../engine/meal-log-details"
import { dayForDate, dayShortLabel, dayTotals } from "../engine/totals"
import { useSessionUser } from "@/components/layout/session-user-context"
import { useLabResults } from "@/features/labs/api/labs"
import { analyzeLabs } from "@/features/labs/engine/report"
import { useProfile } from "@/features/profile/api/profile"
import { useSupplements } from "@/features/supplements/api/supplements"
import { computeTotals } from "@/features/supplements/engine/analysis"
import { useTraining } from "@/features/training/hooks/use-training"
import { useAddExtraMeal, useExtraMeals } from "../api/extra-meals"
import { computeAdaptiveTdee } from "../engine/adaptive-tdee"
import { buildMicronutrientBridge } from "../engine/micronutrient-bridge"
import { AdaptiveTdeeCard } from "./adaptive-tdee-card"
import { AdherenceCard } from "./adherence-card"
import { EnergyBalanceCard, MacroCard } from "./energy-macro-cards"
import { HydrationPeriWorkoutCard } from "./hydration-periworkout-card"
import { MealChecklist } from "./meal-checklist"
import { MicronutrientBridgeCard } from "./micronutrient-bridge-card"
import { RecipesCard } from "./recipes-card"

const DietPlanEditorDialog = dynamic(() => import("./diet-plan-editor-dialog").then((m) => m.DietPlanEditorDialog), {
  ssr: false,
  loading: () => null,
})
const BarcodeScannerDialog = dynamic(() => import("./barcode-scanner-dialog").then((m) => m.BarcodeScannerDialog), {
  ssr: false,
  loading: () => null,
})

function daysAgo(n: number) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  const pad = (x: number) => String(x).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function NutritionView() {
  const user = useSessionUser()
  const plansQ = useDietPlans()
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null)
  const plans = plansQ.data ?? []
  const planId = selectedPlan ?? plans.find((p) => p.is_active)?.id ?? plans[0]?.id ?? null
  const treeQ = usePlanTree(planId)

  const from = useMemo(() => daysAgo(30), [])
  const logsQ = useMealLogs(from)
  const extrasQ = useExtraMeals(from)
  const addExtra = useAddExtraMeal(from)
  const setLog = useSetMealLog(from)
  const activate = useActivatePlan()
  const del = useDeletePlan()
  const recipesQ = useDietRecipes(planId)
  const periodsQ = useCalendarPeriods()
  const profileQ = useProfile()
  const supQ = useSupplements()
  const labsQ = useLabResults()
  const training = useTraining()
  const { report } = useBiometricReport()

  const [date, setDate] = useState(todayISO())
  const [dayChoice, setDayChoice] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [barcodeOpen, setBarcodeOpen] = useState(false)
  const [coachSpark, setCoachSpark] = useState(0)

  const experienceMode = useUiStore((s) => s.experienceMode)
  const coachTone = useUiStore((s) => s.coachTone)
  const autoCoachEnabled = useUiStore((s) => s.autoCoachEnabled)

  const tree = treeQ.data
  const day = useMemo(() => {
    if (!tree) return undefined
    return tree.days.find((d) => d.id === dayChoice) ?? dayForDate(tree.days, date)
  }, [tree, dayChoice, date])

  const analysis = useMemo(() => {
    if (!tree || !day) return null
    const totals = dayTotals(day)
    const plan = tree.plan
    const planKcal = plan.target_kcal ?? (totals.kcal > 0 ? totals.kcal : null)
    const balance = energyBalance(planKcal, report?.energy.tdee ?? null, report?.energy.bmr ?? null)
    const weight = report?.latest?.weight_kg ?? null
    const ffm = report?.latestBia?.ffm_kg ?? null
    const protein = totals.protein_g > 0 ? totals.protein_g : plan.target_protein_g
    const since = plan.valid_from ?? plan.created_at.slice(0, 10)
    const today = todayISO()
    const periodCtx = getActivePeriodContext(today, periodsQ.data ?? [])
    const series = adherenceSeries(tree.days, logsQ.data ?? [], today, 14, since, periodCtx.pausedDates)
    const adh = adherenceScore(series)
    const insights = buildNutritionInsights({
      balance,
      day: totals,
      targetKcal: plan.target_kcal,
      proteinPerKg: perKg(protein, weight),
      proteinPerFfm: perKg(protein, ffm),
      lastRecomp: report?.lastRecomp ?? null,
      adherence: adh.score,
      trackedDays: adh.trackedDays,
    })
    return {
      totals,
      balance,
      weight,
      series,
      adh,
      insights,
      proteinPerKg: perKg(protein, weight),
      proteinDensity: totals.kcal > 0 ? Math.round((totals.protein_g / totals.kcal) * 1000) : null,
      source: plan.target_kcal ? ("target" as const) : ("sum" as const),
    }
  }, [tree, day, report, logsQ.data, periodsQ.data])

  const dayConsumed = useMemo(() => {
    if (!day) return undefined
    const logsForDate = new Map((logsQ.data ?? []).filter((l) => l.log_date === date).map((l) => [l.meal_id, l]))
    let kcal = 0
    let protein_g = 0
    let carbs_g = 0
    let fat_g = 0
    let fiber_g = 0
    let mealsLogged = 0
    for (const m of day.meals) {
      const log = logsForDate.get(m.id)
      if (!log || (log.status !== "done" && log.status !== "swapped")) continue
      mealsLogged += 1
      const eff = effectiveMealTotals(m, log)
      kcal += eff.macros.kcal
      protein_g += eff.macros.protein_g
      carbs_g += eff.macros.carbs_g
      fat_g += eff.macros.fat_g
      fiber_g += eff.macros.fiber_g
    }
    return { kcal, protein_g, carbs_g, fat_g, fiber_g, mealsLogged }
  }, [day, logsQ.data, date])

  const nutritionCoach = useMemo(() => {
    if (!day || !analysis || !autoCoachEnabled) return null
    const logsForDate = (logsQ.data ?? []).filter((l) => l.log_date === date)
    const statusByMeal = new Map(logsForDate.map((l) => [l.meal_id, l.status]))
    let mealsDone = 0
    let mealsSkipped = 0
    let mealsSubstituted = 0
    for (const m of day.meals) {
      const st = statusByMeal.get(m.id)
      if (st === "done") mealsDone += 1
      else if (st === "skipped") mealsSkipped += 1
      else if (st === "swapped") mealsSubstituted += 1
    }
    const delta = analysis.balance.delta
    const balanceKind = delta == null ? null : delta < -120 ? "deficit" : delta > 120 ? "surplus" : "maintenance"
    return buildNutritionCoachBrief({
      mealsDone,
      mealsTotal: day.meals.length,
      mealsSkipped,
      mealsSubstituted,
      hour: new Date().getHours(),
      adherencePct: analysis.adh.score !== null ? Math.round(analysis.adh.score * 100) : null,
      balanceKind,
      proteinPerKg: analysis.proteinPerKg,
      proteinTargetG: tree?.plan.target_protein_g ?? null,
      tone: coachTone,
      experienceMode,
      sparkIndex: coachSpark,
    })
  }, [day, analysis, autoCoachEnabled, logsQ.data, date, tree, coachTone, experienceMode, coachSpark])

  const isTrainingDay = useMemo(() => {
    if (training.workouts.some((w) => w.workout_date === date)) return true
    if (date === todayISO() && training.report?.tree?.days.every((d) => d.day_of_week)) {
      return !training.report.today.rest || Boolean(training.report.today.doneToday)
    }
    return false
  }, [training.workouts, training.report, date])

  const adaptiveTdee = useMemo(() => {
    const weights = (report?.chronological ?? [])
      .filter((c) => typeof c.weight_kg === "number")
      .map((c) => ({ date: c.checkup_date, weightKg: c.weight_kg as number }))
    const byDate = new Map<string, number>()
    if (tree) {
      const mealById = new Map(tree.days.flatMap((d) => d.meals.map((m) => [m.id, m])))
      for (const l of logsQ.data ?? []) {
        if (l.status !== "done" && l.status !== "swapped") continue
        const m = mealById.get(l.meal_id)
        if (!m) continue
        const eff = effectiveMealTotals(m, l)
        byDate.set(l.log_date, (byDate.get(l.log_date) ?? 0) + eff.macros.kcal)
      }
    }
    for (const ex of extrasQ.data ?? []) {
      if (ex.est_kcal) byDate.set(ex.log_date, (byDate.get(ex.log_date) ?? 0) + ex.est_kcal)
    }
    const intakes = [...byDate.entries()].map(([d, kcal]) => ({ date: d, kcal }))
    return computeAdaptiveTdee({
      weights,
      intakes,
      formulaTdee: report?.energy.tdee ?? null,
      today: todayISO(),
      windowDays: 28,
    })
  }, [report?.chronological, report?.energy.tdee, tree, logsQ.data, extrasQ.data])

  const microBridge = useMemo(() => {
    const supTotals = computeTotals(supQ.data ?? [], profileQ.data?.sex ?? null, todayISO()).totals
    const labs = labsQ.data && labsQ.data.length > 0 ? analyzeLabs(labsQ.data, profileQ.data ?? null) : null
    return buildMicronutrientBridge({ day: day ?? null, supTotals, labs })
  }, [day, supQ.data, profileQ.data, labsQ.data])

  const header = (
    <PageHeader
      icon={Salad}
      title="Nutrizione"
      description="Il piano del nutrizionista, la checklist dei pasti, TDEE adattivo e barcode scanner."
      actions={
        <>
          <Button type="button" variant="outline" className="rounded-xl" onClick={() => setBarcodeOpen(true)}>
            <ScanBarcode className="size-4" /> Barcode
          </Button>
          {planId && day && (
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setEditorOpen(true)}>
              <Pencil className="size-4" /> Modifica piano
            </Button>
          )}
          {planId && (
            <Button asChild variant="outline" className="rounded-xl">
              <Link href={`/nutrition/pdf?plan=${planId}`}>
                <FileText className="size-4" /> Esporta PDF
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/coach">
              <Bot className="size-4" /> Crea con Coach AI
            </Link>
          </Button>
          <Button asChild className="rounded-xl">
            <Link href="/bridge?tab=diet">
              <Sparkles className="size-4" /> Importa dieta
            </Link>
          </Button>
        </>
      }
    />
  )

  if (plansQ.isPending || (planId && treeQ.isPending)) {
    return (
      <>
        {header}
        <Skeleton className="h-96 rounded-2xl" />
      </>
    )
  }
  if (plansQ.error || treeQ.error) {
    return (
      <>
        {header}
        <EmptyState icon={TriangleAlert} title="Impossibile caricare il piano" description={(plansQ.error ?? treeQ.error)?.message} />
      </>
    )
  }
  if (!tree || !day || !analysis) {
    return (
      <>
        {header}
        <EmptyState
          icon={Salad}
          title="Nessun piano alimentare"
          description="Importa la dieta del nutrizionista dall'AI Bridge: pasti, grammature e macro vengono strutturati in automatico."
          action={
            <Button asChild className="rounded-xl">
              <Link href="/bridge?tab=diet">
                <Sparkles className="size-4" /> Importa la dieta
              </Link>
            </Button>
          }
        />
      </>
    )
  }

  const plan = tree.plan

  async function onDelete() {
    try {
      await del.mutateAsync(plan.id)
      setSelectedPlan(null)
      setConfirmDelete(false)
      playSound("success")
      toast.success("Piano eliminato")
    } catch (e) {
      playSound("error")
      toast.error("Eliminazione non riuscita", { description: e instanceof Error ? e.message : undefined })
    }
  }

  return (
    <>
      {header}
      <div className="space-y-5 sm:space-y-6">
        <GuidedIntro
          title="La tua checklist alimentare quotidiana"
          description="Segna i pasti man mano che li completi, modifica grammi o togli un alimento che non hai mangiato, oppure usa 'Sostituito' per scegliere ciò che hai mangiato davvero con calcolo automatico delle calorie."
          steps={["Scegli il giorno in alto se vuoi controllare un altro menu", "Segna Fatto (e regola porzioni/omissioni se serve) oppure Sostituito", "Confronta piano e consumato reale nei macro a fianco"]}
        />

        {nutritionCoach && (
          <GlassCard accent={nutritionCoach.accent} className="space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em]",
                  nutritionCoach.accent === "gain"
                    ? "border-gain/35 bg-gain/12 text-gain"
                    : nutritionCoach.accent === "warn"
                      ? "border-warn/35 bg-warn/12 text-warn"
                      : nutritionCoach.accent === "bia"
                        ? "border-bia/35 bg-bia/12 text-bia"
                        : "border-neon/35 bg-neon/12 text-neon",
                )}
              >
                <Flame className="size-3" /> {nutritionCoach.badge}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setCoachSpark((s) => s + 1)
                  playSound("tap")
                }}
                className="h-7 gap-1 rounded-lg px-2 text-[11px]"
              >
                <RefreshCw className="size-3" />
                Caricami
              </Button>
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold leading-snug sm:text-lg">{nutritionCoach.headline}</h2>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-[13px]">{nutritionCoach.message}</p>
            </div>
            {nutritionCoach.tips.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {nutritionCoach.tips.map((t) => (
                  <span key={t} className="surface-inset rounded-xl px-3 py-1.5 text-[11.5px] text-foreground/90">
                    {t}
                  </span>
                ))}
              </div>
            )}
          </GlassCard>
        )}

        {experienceMode === "pro" && (
          <GlassCard className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-4 sm:gap-3 sm:p-4">
            <div className="surface-inset rounded-xl px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Proteine / kg</p>
              <p className="mt-0.5 font-display text-lg font-semibold tabular">
                {analysis.proteinPerKg !== null ? `${formatNumber(analysis.proteinPerKg, 2)} g` : "—"}
              </p>
            </div>
            <div className="surface-inset rounded-xl px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Densità Prot.</p>
              <p className="mt-0.5 font-display text-lg font-semibold tabular">
                {analysis.proteinDensity !== null ? `${analysis.proteinDensity} g/1k` : "—"}
              </p>
            </div>
            <div className="surface-inset rounded-xl px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Bilancio kcal</p>
              <p className="mt-0.5 font-display text-lg font-semibold tabular">
                {analysis.balance.delta !== null ? `${analysis.balance.delta > 0 ? "+" : ""}${Math.round(analysis.balance.delta)}` : "—"}
              </p>
            </div>
            <div className="surface-inset rounded-xl px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Aderenza 14gg</p>
              <p className="mt-0.5 font-display text-lg font-semibold tabular">
                {analysis.adh.score !== null ? `${Math.round(analysis.adh.score * 100)}%` : "—"}
              </p>
            </div>
          </GlassCard>
        )}

        {/* Piano selezionato */}
        <GlassCard className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            {plans.length > 1 ? (
              <div className="w-full sm:w-64">
                <NativeSelect
                  aria-label="Piano"
                  value={plan.id}
                  onChange={(e) => {
                    setSelectedPlan(e.target.value)
                    setDayChoice(null)
                  }}
                  className="h-9 w-full rounded-lg"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.is_active ? " (attivo)" : ""}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            ) : (
              <p className="text-sm font-semibold">{plan.name}</p>
            )}
            {plan.is_active && (
              <span className="inline-flex items-center gap-1 rounded-full bg-neon/10 px-2 py-0.5 text-[11px] font-medium text-neon ring-1 ring-inset ring-neon/25">
                <Star className="size-3" /> Attivo
              </span>
            )}
            <span className="text-xs text-muted-foreground">
              {plan.professional && `${plan.professional} · `}
              {plan.valid_from ? `dal ${formatDate(plan.valid_from, "medium")}` : `importato il ${formatDate(plan.created_at.slice(0, 10), "medium")}`}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {!plan.is_active && (
              <Button
                variant="outline"
                size="sm"
                className="rounded-lg"
                disabled={activate.isPending}
                onClick={() =>
                  activate.mutate(plan.id, {
                    onSuccess: () => toast.success("Piano attivato"),
                    onError: (e) => toast.error("Attivazione non riuscita", { description: e.message }),
                  })
                }
              >
                <Star className="size-3.5" /> Rendi attivo
              </Button>
            )}
            <Button variant="ghost" size="sm" className="rounded-lg text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-3.5" /> Elimina
            </Button>
          </div>
        </GlassCard>

        {plan.notes && <p className="rounded-xl surface-inset px-4 py-3 text-xs text-muted-foreground">{plan.notes}</p>}

        {/* Giorni del piano */}
        {tree.days.length > 1 && (
          <div className="no-scrollbar -mx-3.5 flex gap-1.5 overflow-x-auto px-3.5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0" role="group" aria-label="Giorno del piano">
            {tree.days.map((d) => (
              <button
                key={d.id}
                type="button"
                aria-pressed={day.id === d.id}
                onClick={() => setDayChoice(d.id)}
                className={cn(
                  "h-9 shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring sm:h-8 sm:px-3.5",
                  day.id === d.id
                    ? "border-primary/35 bg-primary/12 text-primary"
                    : "surface-inset text-muted-foreground hover:text-foreground",
                )}
              >
                {dayShortLabel(d)}
              </button>
            ))}
          </div>
        )}

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <MealChecklist
            day={day}
            date={date}
            minDate={from}
            onDateChange={(d) => {
              setDate(d)
              setDayChoice(null)
            }}
            logs={logsQ.data ?? []}
            onSet={(mealId, status, notes) => {
              playSound(status === "done" ? "check" : status ? "tap" : "uncheck")
              setLog.mutate(
                { mealId, date, status, notes },
                { onError: (e) => toast.error("Non salvato", { description: e.message }) },
              )
            }}
          />
          <div className="min-w-0 space-y-4">
            <EnergyBalanceCard balance={analysis.balance} source={analysis.source} />
            <HydrationPeriWorkoutCard userId={user.id} date={date} isTrainingDay={isTrainingDay} weightKg={analysis.weight} />
            <MacroCard
              day={analysis.totals}
              weight={analysis.weight}
              consumed={dayConsumed}
              targets={{
                protein_g: plan.target_protein_g,
                carbs_g: plan.target_carbs_g,
                fat_g: plan.target_fat_g,
                fiber_g: plan.target_fiber_g,
              }}
            />
          </div>
        </div>

        <AdaptiveTdeeCard result={adaptiveTdee} />
        <MicronutrientBridgeCard items={microBridge} />

        <AdvancedDisclosure
          title="Osservazioni tecniche e aderenza 14 giorni"
          subtitle="Analisi incrociata tra dieta, bilancio energetico e ricomposizione"
        >
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <GlassCard className="p-4 sm:p-5">
              <h2 className="text-sm font-semibold">Osservazioni sul piano</h2>
              <p className="mb-4 mt-0.5 text-xs text-muted-foreground">Incrocio tra dieta, fabbisogno e andamento della composizione</p>
              <InsightList insights={analysis.insights} />
            </GlassCard>
            <AdherenceCard series={analysis.series} score={analysis.adh.score} tracked={analysis.adh.trackedDays} />
          </div>
        </AdvancedDisclosure>

        {(recipesQ.data ?? []).length > 0 && <RecipesCard recipes={recipesQ.data ?? []} />}
      </div>

      {editorOpen && planId && day && (
        <DietPlanEditorDialog open={editorOpen} onOpenChange={setEditorOpen} planId={planId} day={day} />
      )}
      {barcodeOpen && (
        <BarcodeScannerDialog
          open={barcodeOpen}
          onOpenChange={setBarcodeOpen}
          userId={user.id}
          onProductSaved={(prod, grams) => {
            void addExtra.mutateAsync({
              log_date: date,
              label: `${prod.name} (${grams} g)`,
              est_kcal: Math.round((prod.kcal100g * grams) / 100),
              is_free_meal: false,
            })
          }}
        />
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminare &ldquo;{plan.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              Verranno eliminati giorni, pasti, alimenti e lo storico della checklist di questo piano.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Annulla</AlertDialogCancel>
            <Button variant="destructive" className="rounded-xl" onClick={() => void onDelete()} disabled={del.isPending}>
              {del.isPending && <LoaderCircle className="size-4 animate-spin" />}
              Elimina
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
