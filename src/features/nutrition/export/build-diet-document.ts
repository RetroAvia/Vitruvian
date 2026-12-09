/**
 * Dati del PDF "Piano alimentare + composizione corporea".
 * Funzione pura: riceve piano, ricette, report biometrico e profilo e
 * restituisce tutto già calcolato, così il documento si limita a disegnare.
 */
import { buildAdvice } from "@/features/advice/engine/advice"
import { ACTIVITY_LEVELS, SEX_LABELS } from "@/config/constants"
import { computeDelta } from "@/features/biometrics/engine/deltas"
import { computeGoals, type GoalProgress } from "@/features/biometrics/engine/goals"
import type { Insight } from "@/features/biometrics/engine/insights"
import { METRICS, type MetricKey } from "@/features/biometrics/engine/metrics"
import type { RecompResult } from "@/features/biometrics/engine/recomposition"
import {
  bmiBand,
  bodyFatBand,
  ffmiBand,
  hydrationBand,
  visceralBand,
  whtrBand,
  type BandResult,
} from "@/features/biometrics/engine/reference"
import type { BiometricReport } from "@/features/biometrics/engine/report"
import { isNum, todayISO } from "@/lib/format"
import type { Checkup, DietRecipe, Profile } from "@/types/domain"

import { energyBalance, perKg, type EnergyBalance } from "../engine/balance"
import { foodProfile } from "../engine/foods"
import { buildNutritionInsights } from "../engine/insights"
import { dayForDate, dayTotals, macroSplit, mealStructure, mealTotals, type Macros } from "../engine/totals"
import type { DayWithMeals, PlanTree } from "../types"

export type Polarity = "lower-better" | "higher-better" | "neutral"

export interface DocMetric {
  key: string
  label: string
  value: number
  unit: string
  digits: number
  /** variazione rispetto alla visita precedente (null = prima visita o n.c.) */
  delta: number | null
  /** true se il riferimento esiste ma è di uno strumento diverso */
  notComparable: boolean
  polarity: Polarity
  band: BandResult | null
}

export interface DocBody {
  date: string
  biaDate: string | null
  instrument: string | null
  previousDate: string | null
  /** metriche principali (riquadri grandi) */
  primary: DocMetric[]
  /** circonferenze e indici */
  measures: DocMetric[]
  composition: { fatKg: number; ffmKg: number; fatPct: number } | null
  energy: { bmr: number | null; tdee: number | null }
  recomp: Array<{ label: string; r: RecompResult }>
  goals: GoalProgress[]
  insights: Insight[]
}

export interface DocDay {
  day: DayWithMeals
  totals: Macros
  meals: Array<{
    meal: DayWithMeals["meals"][number]
    totals: Macros
    structure: ReturnType<typeof mealStructure>
  }>
}

export interface DietDocumentData {
  generatedAt: string
  athlete: { name: string; line: string }
  plan: PlanTree["plan"]
  targets: {
    kcal: number | null
    protein_g: number | null
    carbs_g: number | null
    fat_g: number | null
    fiber_g: number | null
    /** "target" = dichiarati nel piano · "sum" = somma degli alimenti del giorno di riferimento */
    source: "target" | "sum"
  }
  split: { protein: number; carbs: number; fat: number }
  balance: EnergyBalance
  proteinPerKg: number | null
  proteinPerFfm: number | null
  days: DocDay[]
  recipes: DietRecipe[]
  nutritionInsights: Insight[]
  body: DocBody | null
  stats: { meals: number; alternatives: number; variants: number; recipes: number }
}

const PRIMARY: MetricKey[] = ["weight", "fat_pct", "fat_kg", "ffm", "tbw_pct", "visceral", "bmr", "ffmi", "bmi"]
const MEASURES: MetricKey[] = ["waist", "abdomen", "hips", "chest", "arm", "thigh", "whtr", "whr"]

function bandFor(key: MetricKey, v: number, profile: Profile | null, age: number | null): BandResult | null {
  const sex = profile?.sex ?? null
  switch (key) {
    case "fat_pct":
      return bodyFatBand(v, sex, age)
    case "ffmi":
      return ffmiBand(v, sex)
    case "whtr":
      return whtrBand(v)
    case "bmi":
      return bmiBand(v)
    case "visceral":
      return visceralBand(v)
    case "tbw_pct":
      return hydrationBand(v, sex)
    default:
      return null
  }
}

function metricRows(keys: MetricKey[], report: BiometricReport, latest: Checkup, latestBia: Checkup, profile: Profile | null): DocMetric[] {
  const out: DocMetric[] = []
  for (const k of keys) {
    const m = METRICS[k]
    const target = m.bia ? latestBia : latest
    const v = m.get(target)
    if (!isNum(v)) continue
    const d = computeDelta(report.chronological, report.segments, target, m, "previous")
    const band = bandFor(k, v, profile, report.age)
    out.push({
      key: k,
      label: m.label,
      value: v,
      unit: m.unit,
      digits: m.digits,
      delta: d.value,
      notComparable: !d.comparable,
      polarity: m.polarity,
      band: band && band.band !== "unknown" ? band : null,
    })
  }
  return out
}

/** Metriche BIA fuori dal catalogo (angolo di fase, muscolo, età metabolica). */
function extraBia(latestBia: Checkup, prevBia: Checkup | null): DocMetric[] {
  const defs: Array<{ key: string; label: string; unit: string; digits: number; polarity: Polarity; get: (c: Checkup) => number | null }> = [
    { key: "muscle", label: "Massa muscolare", unit: "kg", digits: 1, polarity: "higher-better", get: (c) => c.muscle_mass_kg },
    { key: "phase", label: "Angolo di fase", unit: "°", digits: 1, polarity: "higher-better", get: (c) => c.phase_angle_deg },
    { key: "metage", label: "Età metabolica", unit: "anni", digits: 0, polarity: "lower-better", get: (c) => c.metabolic_age },
  ]
  const sameInstrument = prevBia && prevBia.protocol_id === latestBia.protocol_id
  return defs.flatMap((d) => {
    const v = d.get(latestBia)
    if (!isNum(v)) return []
    const p = prevBia ? d.get(prevBia) : null
    return [
      {
        key: d.key,
        label: d.label,
        value: v,
        unit: d.unit,
        digits: d.digits,
        delta: sameInstrument && isNum(p) ? v - p : null,
        notComparable: Boolean(prevBia && !sameInstrument && isNum(p)),
        polarity: d.polarity,
        band: null,
      },
    ]
  })
}

function buildBody(report: BiometricReport | null, profile: Profile | null): DocBody | null {
  const latest = report?.latest
  if (!report || !latest) return null
  const latestBia = report.latestBia ?? latest
  const biaIdx = report.chronological.findIndex((c) => c.id === latestBia.id)
  const prevBia =
    biaIdx > 0
      ? ([...report.chronological.slice(0, biaIdx)].reverse().find((c) => isNum(c.fat_mass_pct) || isNum(c.ffm_kg)) ?? null)
      : null
  const latestIdx = report.chronological.findIndex((c) => c.id === latest.id)
  const previous = latestIdx > 0 ? report.chronological[latestIdx - 1] : null

  const primary = [...metricRows(PRIMARY, report, latest, latestBia, profile), ...extraBia(latestBia, prevBia)]
  const measures = metricRows(MEASURES, report, latest, latestBia, profile)

  const fatKg = latestBia.fat_mass_kg
  const ffmKg = latestBia.ffm_kg
  const composition =
    isNum(fatKg) && isNum(ffmKg) && fatKg + ffmKg > 0 ? { fatKg, ffmKg, fatPct: (fatKg / (fatKg + ffmKg)) * 100 } : null

  const recomp: DocBody["recomp"] = []
  if (report.lastRecomp && report.lastRecomp.type !== "insufficient" && report.lastRecomp.from)
    recomp.push({ label: "Ultimo intervallo", r: report.lastRecomp })
  if (report.segmentRecomp && report.segmentRecomp.type !== "insufficient" && report.segmentRecomp.from)
    recomp.push({ label: "Con lo strumento attuale", r: report.segmentRecomp })

  const isBia = isNum(latestBia.fat_mass_pct) || isNum(latestBia.ffm_kg) || isNum(latestBia.bmr_kcal)

  return {
    date: latest.checkup_date,
    biaDate: isBia ? latestBia.checkup_date : null,
    instrument: latestBia.protocol_name ?? null,
    previousDate: previous?.checkup_date ?? null,
    primary,
    measures,
    composition,
    energy: { bmr: report.energy.bmr, tdee: report.energy.tdee },
    recomp,
    goals: computeGoals(profile, report.chronological),
    insights: report.insights.filter((i) => i.kind === "alert" || i.kind === "watch" || i.kind === "strength"),
  }
}

export interface BuildInput {
  tree: PlanTree
  recipes: DietRecipe[]
  report: BiometricReport | null
  profile: Profile | null
  fallbackName: string
  today?: string
}

export function buildDietDocument({ tree, recipes, report, profile, fallbackName, today = todayISO() }: BuildInput): DietDocumentData {
  const plan = tree.plan
  const refDay = dayForDate(tree.days, today)
  const refTotals = refDay ? dayTotals(refDay) : null

  const days: DocDay[] = tree.days.map((day) => ({
    day,
    totals: dayTotals(day),
    meals: day.meals.map((meal) => ({ meal, totals: mealTotals(meal), structure: mealStructure(meal) })),
  }))

  const useSum = !isNum(plan.target_kcal) && refTotals !== null && refTotals.kcal > 0
  const targets = {
    kcal: plan.target_kcal ?? (useSum ? refTotals.kcal : null),
    protein_g: plan.target_protein_g ?? (refTotals && refTotals.protein_g > 0 ? refTotals.protein_g : null),
    carbs_g: plan.target_carbs_g ?? (refTotals && refTotals.carbs_g > 0 ? refTotals.carbs_g : null),
    fat_g: plan.target_fat_g ?? (refTotals && refTotals.fat_g > 0 ? refTotals.fat_g : null),
    fiber_g: plan.target_fiber_g ?? (refTotals && refTotals.fiber_g > 0 ? refTotals.fiber_g : null),
    source: (isNum(plan.target_kcal) ? "target" : "sum") as "target" | "sum",
  }
  const split = macroSplit({ protein_g: targets.protein_g ?? 0, carbs_g: targets.carbs_g ?? 0, fat_g: targets.fat_g ?? 0 })

  const balance = energyBalance(targets.kcal, report?.energy.tdee ?? null, report?.energy.bmr ?? null)
  const weight = report?.latest?.weight_kg ?? null
  const ffm = report?.latestBia?.ffm_kg ?? null
  const protein = refTotals && refTotals.protein_g > 0 ? refTotals.protein_g : plan.target_protein_g
  const proteinPerKg = perKg(protein, weight)
  const proteinPerFfm = perKg(protein, ffm)

  const nutritionInsights = refTotals
    ? buildNutritionInsights({
        balance,
        day: refTotals,
        targetKcal: plan.target_kcal,
        proteinPerKg,
        proteinPerFfm,
        lastRecomp: report?.lastRecomp ?? null,
        adherence: null,
        trackedDays: 0,
      })
    : []

  const food = foodProfile(tree.days)
  const foodAdvice = buildAdvice({
    today,
    profile,
    bio: report,
    forecasts: [],
    quality: null,
    labs: null,
    balance,
    food,
    planName: plan.name,
    mealAdherence: null,
    supplements: [],
    supTotals: [],
    medical: null,
  })
    .filter((a) => a.category === "nutrition" && !["below-bmr", "protein-low", "protein-ok", "fiber"].includes(a.id))
    .map(
      (a): Insight => ({
        id: `adv-${a.id}`,
        kind: a.positive ? "strength" : a.priority === "high" ? "alert" : a.priority === "medium" ? "watch" : "info",
        title: a.title,
        detail: `${a.why} ${a.action}`.trim(),
      }),
    )

  const combinedNutritionInsights = [...nutritionInsights, ...foodAdvice]

  const line = [
    profile?.sex ? SEX_LABELS[profile.sex] : null,
    report?.age != null ? `${report.age} anni` : null,
    profile?.height_cm ? `${Math.round(profile.height_cm)} cm` : null,
    profile?.activity_level ? `attività ${ACTIVITY_LEVELS[profile.activity_level].label.toLowerCase()}` : null,
  ]
    .filter(Boolean)
    .join(" · ")

  const allMeals = days.flatMap((d) => d.meals)
  return {
    generatedAt: today,
    athlete: { name: profile?.display_name || fallbackName, line },
    plan,
    targets,
    split,
    balance,
    proteinPerKg,
    proteinPerFfm,
    days,
    recipes,
    nutritionInsights: combinedNutritionInsights,
    body: buildBody(report, profile),
    stats: {
      meals: allMeals.length,
      alternatives: allMeals.reduce((n, m) => n + m.structure.groups.length, 0),
      variants: allMeals.reduce((n, m) => n + (Array.isArray(m.meal.alternatives) ? m.meal.alternatives.length : 0), 0),
      recipes: recipes.length,
    },
  }
}

/** Nome file suggerito per "Salva come PDF" (il browser usa il titolo del documento). */
export function pdfFileName(data: DietDocumentData) {
  const clean = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
  return `Vitruvian_Dieta_${clean(data.plan.name) || "Piano"}_${data.generatedAt}`
}
