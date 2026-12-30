import { describe, expect, it } from "vitest"

import type { Supplement, SupplementLog } from "@/types/domain"

import { computeLoggedTotals, computeTotals, dayChecklist, parseIngredients, supplementInsights } from "../analysis"
import { resolveNutrient } from "../nutrients"

const mkSup = (over: Partial<Supplement>): Supplement => ({
  id: over.id ?? "sup-1",
  user_id: "u1",
  name: over.name ?? "Test",
  brand: null,
  form: "capsule",
  dose_label: "1 compressa",
  servings_per_day: 1,
  timing: ["breakfast"],
  frequency: "daily",
  days_per_week: null,
  ingredients: [],
  purpose: null,
  notes: null,
  start_date: null,
  end_date: null,
  is_active: true,
  sort_order: 10,
  source: "manual",
  raw_payload: null,
  servings_per_pack: null,
  servings_remaining: null,
  created_at: "2026-10-01T08:00:00Z",
  updated_at: "2026-10-01T08:00:00Z",
  ...over,
})

const mkLog = (supplement_id: string, log_date = "2026-12-21"): SupplementLog => ({
  id: `log-${supplement_id}-${log_date}`,
  user_id: "u1",
  supplement_id,
  log_date,
  taken: true,
  created_at: "2026-12-21T08:00:00Z",
  updated_at: "2026-12-21T08:00:00Z",
})

describe("nutrients catalog & resolution", () => {
  it("risolve i nomi visualizzati oltre a codici e alias", () => {
    expect(resolveNutrient("Biotina (B8)")?.code).toBe("biotin")
    expect(resolveNutrient("Aminoacidi essenziali / BCAA")?.code).toBe("eaa")
    expect(resolveNutrient("L-Teanina")?.code).toBe("l_theanine")
    expect(resolveNutrient("L-Istidina")?.code).toBe("histidine")
    expect(resolveNutrient("Cheratina idrolizzata")?.code).toBe("hydrolyzed_keratin")
  })
})

describe("dayChecklist — 100% integratori sempre selezionabili", () => {
  const stack: Supplement[] = [
    mkSup({ id: "biotina", name: "Biotina Complex", frequency: "daily", timing: ["breakfast"] }),
    mkSup({ id: "vitd", name: "Vitamina D3 + K2", frequency: "daily", timing: ["breakfast"] }),
    mkSup({ id: "zinco", name: "Zinco + Vitamina C + Istidina", frequency: "daily", timing: ["breakfast"] }),
    mkSup({ id: "crea", name: "Creatina", frequency: "daily", timing: ["post_workout"] }),
    mkSup({ id: "caf", name: "Caffeina 200 mg", frequency: "training_days", days_per_week: 3, timing: ["pre_workout"] }),
    mkSup({ id: "eaa", name: "EAAs", frequency: "training_days", days_per_week: 3, timing: ["pre_workout"] }),
    mkSup({ id: "thea", name: "L-Theanine", frequency: "training_days", days_per_week: 3, timing: ["pre_workout"] }),
    mkSup({ id: "whey", name: "Supreme Whey Protein", frequency: "training_days", days_per_week: 4, timing: ["post_workout"] }),
    mkSup({ id: "ashwa", name: "Ashwagandha KSM-66", frequency: "as_needed", timing: ["with_meal"] }),
    mkSup({ id: "mela", name: "Melatonina 1 mg", frequency: "as_needed", timing: ["bedtime"] }),
  ]

  it("nei giorni di riposo mostra 4 programmati e 6 opzionali (totale 10)", () => {
    const res = dayChecklist(stack, "2026-12-21", false, [])
    expect(res.totalActive).toBe(10)
    expect(res.scheduledCount).toBe(4)
    expect(res.optionalCount).toBe(6)
    const optReasons = res.optionalGroups.flatMap((g) => g.items.map((x) => x.reason))
    expect(optReasons.filter((r) => r === "training_days")).toHaveLength(4)
    expect(optReasons.filter((r) => r === "as_needed")).toHaveLength(2)
  })

  it("nei giorni di allenamento promuove i 4 training_days tra i programmati (8 + 2)", () => {
    const res = dayChecklist(stack, "2026-12-21", true, [])
    expect(res.totalActive).toBe(10)
    expect(res.scheduledCount).toBe(8)
    expect(res.optionalCount).toBe(2)
  })
})

describe("computeLoggedTotals & custom ingredients", () => {
  it("calcola solo le dosi realmente assunte nella data selezionata", () => {
    const stack: Supplement[] = [
      mkSup({
        id: "caf",
        name: "Caffeina",
        frequency: "training_days",
        days_per_week: 3,
        timing: ["pre_workout"],
        ingredients: parseIngredients([{ code: "caffeine", name: "Caffeina", amount: 200, unit: "mg" }]),
      }),
      mkSup({
        id: "whey",
        name: "Whey",
        frequency: "training_days",
        days_per_week: 4,
        timing: ["post_workout"],
        ingredients: parseIngredients([
          { code: "protein", name: "Proteine", amount: 24, unit: "g" },
          { code: "carbohydrates", name: "Carboidrati", amount: 2.1, unit: "g" },
        ]),
      }),
      mkSup({
        id: "crea",
        name: "Creatina",
        frequency: "daily",
        timing: ["post_workout"],
        ingredients: parseIngredients([{ code: "creatine", name: "Creatina", amount: 3, unit: "g" }]),
      }),
    ]

    const logs = [mkLog("crea"), mkLog("caf"), mkLog("whey")]
    const logged = computeLoggedTotals(stack, logs, "2026-12-21", "male")
    expect(logged.takenCount).toBe(3)
    expect(logged.highlights.caffeineMg).toBe(200)
    expect(logged.highlights.proteinG).toBe(24)
    expect(logged.highlights.carbsG).toBeCloseTo(2.1)
    expect(logged.highlights.creatineG).toBe(3)
  })

  it("include nei totali anche gli ingredienti numerici non in catalogo EFSA", () => {
    const stack: Supplement[] = [
      mkSup({
        id: "ext",
        name: "Estratto Speciale",
        ingredients: parseIngredients([
          { code: "exotic_root", name: "Radice Esotica", amount: 350, unit: "mg" },
          { code: "no_qty", name: "Miscela Segreta", amount: null, unit: "mg" },
        ]),
      }),
    ]
    const res = computeTotals(stack, "male", "2026-12-21")
    expect(res.totals.some((t) => t.def.name === "Radice Esotica" && t.perDay === 350 && t.def.isCustom)).toBe(true)
    expect(res.unknown).toHaveLength(1)
    expect(res.unknown[0]?.name).toBe("Miscela Segreta")
  })
})

describe("supplementInsights — sinergie", () => {
  it("rileva sinergie Caffeina + L-Teanina, Vitamina D + K2 e Zinco + Istidina", () => {
    const stack: Supplement[] = [
      mkSup({
        id: "caf",
        name: "Caffeina",
        timing: ["pre_workout"],
        ingredients: parseIngredients([{ code: "caffeine", name: "Caffeina", amount: 200, unit: "mg" }]),
      }),
      mkSup({
        id: "thea",
        name: "L-Teanina",
        timing: ["pre_workout"],
        ingredients: parseIngredients([{ code: "l_theanine", name: "L-Teanina", amount: 125, unit: "mg" }]),
      }),
      mkSup({
        id: "dk",
        name: "Vitamina D3 + K2",
        timing: ["breakfast"],
        ingredients: parseIngredients([
          { code: "vitamin_d", name: "Vitamina D", amount: 50, unit: "µg" },
          { code: "vitamin_k", name: "Vitamina K", amount: 100, unit: "µg" },
        ]),
      }),
      mkSup({
        id: "zh",
        name: "Zinco + Vitamina C + Istidina",
        timing: ["breakfast"],
        ingredients: parseIngredients([
          { code: "zinc", name: "Zinco", amount: 5, unit: "mg" },
          { code: "vitamin_c", name: "Vitamina C", amount: 100, unit: "mg" },
          { code: "histidine", name: "L-Istidina", amount: 25, unit: "mg" },
        ]),
      }),
    ]
    const { totals } = computeTotals(stack, "male", "2026-12-21")
    const insights = supplementInsights(stack, totals, "2026-12-21")
    const ids = new Set(insights.map((i) => i.id))
    expect(ids.has("syn-caf-theanine")).toBe(true)
    expect(ids.has("syn-d-k2")).toBe(true)
    expect(ids.has("syn-zinc-imm")).toBe(true)
  })
})
