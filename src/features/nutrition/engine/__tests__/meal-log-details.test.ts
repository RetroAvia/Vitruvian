import { describe, expect, it } from "vitest"

import type { MealItem, MealWithItems } from "../../types"
import { computeFoodMacros, findCatalogFoodById, FOOD_CATALOG, searchCatalogFoods } from "../food-catalog"
import {
  createCustomFoodEntryFromCatalog,
  effectiveMealTotals,
  MEAL_LOG_DETAILS_PREFIX,
  parseMealLogDetails,
  serializeMealLogDetails,
  summarizeMealModification,
} from "../meal-log-details"
import { mealTotals } from "../totals"

const NOW = "2026-12-21T12:00:00Z"

function makeItem(overrides: Partial<MealItem> & { id: string; food_name: string }): MealItem {
  return {
    meal_id: "m1",
    user_id: "u1",
    quantity: 100,
    unit: "g",
    kcal: 200,
    protein_g: 10,
    carbs_g: 30,
    fat_g: 4,
    fiber_g: 2,
    alternative_group: null,
    notes: null,
    sort_order: 0,
    created_at: NOW,
    updated_at: NOW,
    ...overrides,
  }
}

function makeMeal(items: MealItem[]): MealWithItems {
  return {
    id: "m1",
    day_id: "d1",
    user_id: "u1",
    slot: "lunch",
    label: "Pranzo",
    time_hint: "13:00",
    notes: null,
    alternatives: [],
    sort_order: 0,
    created_at: NOW,
    updated_at: NOW,
    items,
  }
}

describe("FOOD_CATALOG", () => {
  it("contains at least 180 foods with valid unique ids, non-negative macros and valid default units", () => {
    expect(FOOD_CATALOG.length).toBeGreaterThanOrEqual(180)
    const ids = new Set<string>()
    for (const f of FOOD_CATALOG) {
      expect(ids.has(f.id)).toBe(false)
      ids.add(f.id)
      expect(f.kcal).toBeGreaterThanOrEqual(0)
      expect(f.protein_g).toBeGreaterThanOrEqual(0)
      expect(f.carbs_g).toBeGreaterThanOrEqual(0)
      expect(f.fat_g).toBeGreaterThanOrEqual(0)
      expect(f.defaultQty).toBeGreaterThan(0)
      const validUnits = new Set([f.baseUnit, ...f.portions.map((p) => p.label)])
      expect(validUnits.has(f.defaultUnit)).toBe(true)
    }
  })

  it("supports accent-insensitive, alias, multi-token and category searches", () => {
    expect(searchCatalogFoods("caffe").some((f) => f.id === "caffe_amaro")).toBe(true)
    expect(searchCatalogFoods("poke").some((f) => f.id === "poke_salmone")).toBe(true)
    expect(searchCatalogFoods("evo").some((f) => f.id === "olio_evo")).toBe(true)
    expect(searchCatalogFoods("petto pollo").some((f) => f.id === "petto_pollo")).toBe(true)
    expect(searchCatalogFoods("yogurt greco 0").some((f) => f.id === "yogurt_greco_0")).toBe(true)
    expect(searchCatalogFoods("", "bevande").every((f) => f.category === "bevande")).toBe(true)
  })

  it("calculates macros accurately for both grams and household portions and clamps invalid quantities", () => {
    const pasta = findCatalogFoodById("pasta_semola_cruda")
    expect(pasta).toBeDefined()
    const m75 = computeFoodMacros(pasta!, 75, "g")
    expect(m75.grams).toBe(75)
    expect(m75.kcal).toBe(Math.round(pasta!.kcal * 0.75))

    const uova = findCatalogFoodById("uova_intere")
    expect(uova).toBeDefined()
    const twoEggs = computeFoodMacros(uova!, 2, "uovo medio")
    expect(twoEggs.grams).toBe(110)
    expect(twoEggs.kcal).toBe(Math.round(uova!.kcal * 1.1))

    const evo = findCatalogFoodById("olio_evo")
    expect(evo).toBeDefined()
    const oneSpoon = computeFoodMacros(evo!, 1, "cucchiaio")
    expect(oneSpoon.grams).toBe(10)
    expect(oneSpoon.kcal).toBe(88)
    expect(oneSpoon.fat_g).toBe(10)

    const neg = computeFoodMacros(evo!, -5, "g")
    expect(neg.kcal).toBe(0)
    expect(neg.grams).toBe(0)
  })
})

describe("meal-log-details serialization", () => {
  it("round-trips structured details cleanly and preserves plain-text legacy notes", () => {
    const details = {
      overrides: { i1: { itemId: "i1", quantity: 70 }, i2: { itemId: "i2", omitted: true } },
      chosenOptions: { 1: "opt2" },
      note: "Pranzo veloce",
    }
    const serialized = serializeMealLogDetails(details)
    expect(serialized?.startsWith(MEAL_LOG_DETAILS_PREFIX)).toBe(true)
    expect(parseMealLogDetails(serialized)).toEqual(details)

    expect(parseMealLogDetails("Nota semplice")).toEqual({ note: "Nota semplice" })
    expect(serializeMealLogDetails({ note: "Solo testo" })).toBe("Solo testo")
    expect(serializeMealLogDetails({ overrides: {}, addedItems: [], swappedItems: [] })).toBeNull()
  })
})

describe("effectiveMealTotals", () => {
  const meal = makeMeal([
    makeItem({ id: "pasta", food_name: "Pasta", quantity: 100, unit: "g", kcal: 350, protein_g: 13, carbs_g: 72, fat_g: 1.5, fiber_g: 2.5, sort_order: 0 }),
    makeItem({ id: "pollo", food_name: "Petto di pollo", quantity: 150, unit: "g", kcal: 150, protein_g: 35, carbs_g: 0, fat_g: 1.2, fiber_g: 0, sort_order: 1 }),
    makeItem({ id: "opt_pane", food_name: "Pane", quantity: 50, unit: "g", kcal: 130, protein_g: 4, carbs_g: 26, fat_g: 0.5, fiber_g: 2, alternative_group: 1, sort_order: 2 }),
    makeItem({ id: "opt_patate", food_name: "Patate lesse", quantity: 200, unit: "g", kcal: 174, protein_g: 4, carbs_g: 40, fat_g: 0.2, fiber_g: 3.5, alternative_group: 1, sort_order: 3 }),
  ])

  it("matches planned mealTotals when done with no overrides", () => {
    const res = effectiveMealTotals(meal, { status: "done", notes: null })
    expect(res.isModified).toBe(false)
    expect(res.macros).toEqual(mealTotals(meal))
  })

  it("scales reduced quantities, omits skipped items, switches oppure options and adds extra catalog items", () => {
    const banana = findCatalogFoodById("banana")!
    const extraBanana = createCustomFoodEntryFromCatalog(banana, 1, "frutto medio")
    const notes = serializeMealLogDetails({
      overrides: {
        pasta: { itemId: "pasta", quantity: 70 },
        pollo: { itemId: "pollo", omitted: true },
      },
      chosenOptions: { 1: "opt_patate" },
      addedItems: [extraBanana],
    })
    const res = effectiveMealTotals(meal, { status: "done", notes })
    expect(res.isModified).toBe(true)
    expect(res.editedCount).toBe(1)
    expect(res.omittedCount).toBe(1)
    expect(res.addedCount).toBe(1)
    expect(res.chosenGroupChanged).toBe(true)
    expect(res.macros.kcal).toBe(245 + 174 + extraBanana.kcal)
    expect(summarizeMealModification(meal, { status: "done", notes })).toContain("1 dose modificata")
  })

  it("calculates real macros for swapped meals with multiple catalog foods and handles legacy swapped logs", () => {
    const pizza = findCatalogFoodById("pizza_margherita")!
    const birra = findCatalogFoodById("birra_chiara")!
    const items = [
      createCustomFoodEntryFromCatalog(pizza, 1, "pizza intera"),
      createCustomFoodEntryFromCatalog(birra, 1, "lattina"),
    ]
    const notes = serializeMealLogDetails({ swappedItems: items })
    const res = effectiveMealTotals(meal, { status: "swapped", notes })
    expect(res.isModified).toBe(true)
    expect(res.swappedCount).toBe(2)
    expect(res.macros.kcal).toBe(items[0]!.kcal + items[1]!.kcal)

    const legacy = effectiveMealTotals(meal, { status: "swapped", notes: null })
    expect(legacy.isModified).toBe(false)
    expect(legacy.macros).toEqual(mealTotals(meal))
  })

  it("returns zero macros for skipped meals", () => {
    const res = effectiveMealTotals(meal, { status: "skipped", notes: null })
    expect(res.macros.kcal).toBe(0)
    expect(res.macros.protein_g).toBe(0)
  })
})
