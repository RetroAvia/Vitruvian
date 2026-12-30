import { describe, expect, it } from "vitest"

import { analyze } from "@/features/biometrics/engine/report"
import type { Checkup, DietRecipe, Profile } from "@/types/domain"

import type { PlanTree } from "../../types"
import { buildDietDocument, pdfFileName } from "../build-diet-document"

const baseProfile: Profile = {
  id: "u1",
  display_name: "Marco Rossi",
  birth_date: "1994-05-10",
  sex: "male",
  height_cm: 178,
  activity_level: "moderate",
  goal: "ricomposizione",
  target_weight_kg: 74,
  target_fat_pct: 12,
  target_waist_cm: 78,
  target_ffm_kg: 66,
  goals_start_date: null,
  target_date: "2027-03-01",
  last_backup_at: null,
  training_phase: "auto",
  experience_mode: "pro",
  checkin_cadence_days: 14,
  cycle_tracking_enabled: false,
  cycle_last_start: null,
  cycle_length_days: 28,
  created_at: "",
  updated_at: "",
}

const mkCheckup = (over: Partial<Checkup>): Checkup => ({
  id: "c1",
  user_id: "u1",
  checkup_date: "2026-10-01",
  weight_kg: 76,
  professional: "Dott. Bianchi",
  notes: null,
  source: "manual",
  protocol_id: "p1",
  protocol_name: "InBody 270",
  bmr_kcal: 1750,
  fat_mass_pct: 16,
  lean_mass_kg: 60.5,
  muscle_mass_kg: 36.2,
  bone_mass_kg: 3.3,
  total_body_water_pct: 61,
  visceral_fat: 5,
  phase_angle_deg: 6.8,
  metabolic_age: 29,
  bia_extra: null,
  fat_mass_kg: 12.16,
  ffm_kg: 63.84,
  tbw_kg: 46.36,
  lean_mass_pct: 79.6,
  waist_cm: 81,
  abdomen_cm: 83,
  chest_cm: 102,
  arm_cm: 35,
  thigh_cm: 57,
  hips_cm: 95,
  all_sites: null,
  height_cm: 178,
  bmi: 24,
  ffmi: 20.15,
  ffmi_normalized: 20.2,
  waist_to_height: 0.455,
  waist_to_abdomen: 0.976,
  waist_to_hip: 0.853,
  visit_number: 1,
  days_since_prev: null,
  ...over,
})

const mkTree = (overPlan?: Partial<PlanTree["plan"]>): PlanTree => ({
  plan: {
    id: "plan-1",
    user_id: "u1",
    name: "Piano Autunno — Ricomposizione",
    professional: "Dott. Bianchi",
    valid_from: "2026-11-01",
    valid_to: null,
    is_active: true,
    target_kcal: 2400,
    target_protein_g: 155,
    target_carbs_g: 270,
    target_fat_g: 70,
    target_fiber_g: 30,
    notes: "Bere almeno 2,5 L di acqua al giorno. Olio EVO misurato a crudo.",
    source: "ai_import",
    raw_payload: null,
    created_at: "2026-11-01T10:00:00Z",
    updated_at: "2026-11-01T10:00:00Z",
    ...overPlan,
  },
  days: [
    {
      id: "d1",
      plan_id: "plan-1",
      user_id: "u1",
      day_of_week: 1,
      label: "Lunedì",
      sort_order: 1,
      created_at: "",
      updated_at: "",
      meals: [
        {
          id: "m1",
          day_id: "d1",
          user_id: "u1",
          slot: "breakfast",
          label: "Colazione",
          time_hint: "07:30:00",
          notes: "Preferire frutta di stagione",
          alternatives: [
            {
              title: "Pancake proteici",
              kcal: 480,
              notes: "Versione dolce weekend",
              items: [{ food: "Albumi", quantity: 200, unit: "g", kcal: 100, protein_g: 22, carbs_g: 1, fat_g: 0 }],
            },
          ],
          sort_order: 1,
          created_at: "",
          updated_at: "",
          items: [
            {
              id: "i1",
              meal_id: "m1",
              user_id: "u1",
              food_name: "Yogurt greco 0%",
              quantity: 200,
              unit: "g",
              kcal: 118,
              protein_g: 20,
              carbs_g: 8,
              fat_g: 0,
              fiber_g: 0,
              alternative_group: null,
              notes: null,
              sort_order: 1,
              created_at: "",
              updated_at: "",
            },
            {
              id: "i2",
              meal_id: "m1",
              user_id: "u1",
              food_name: "Fiocchi d'avena",
              quantity: 60,
              unit: "g",
              kcal: 225,
              protein_g: 8,
              carbs_g: 37,
              fat_g: 4,
              fiber_g: 6,
              alternative_group: 1,
              notes: null,
              sort_order: 2,
              created_at: "",
              updated_at: "",
            },
            {
              id: "i3",
              meal_id: "m1",
              user_id: "u1",
              food_name: "Pane integrale",
              quantity: 85,
              unit: "g",
              kcal: 210,
              protein_g: 7,
              carbs_g: 36,
              fat_g: 2.5,
              fiber_g: 5,
              alternative_group: 1,
              notes: "tostato",
              sort_order: 3,
              created_at: "",
              updated_at: "",
            },
          ],
        },
      ],
    },
  ],
})

const sampleRecipe: DietRecipe = {
  id: "r1",
  user_id: "u1",
  plan_id: "plan-1",
  title: "Porridge lampo",
  difficulty: "quick",
  prep_minutes: 8,
  meal_slot: "breakfast",
  kcal: 420,
  protein_g: 30,
  carbs_g: 52,
  fat_g: 8,
  ingredients: [{ food: "Avena", quantity: 60, unit: "g" }],
  steps: ["Cuoci 3 minuti", "Aggiungi yogurt"],
  tags: ["veloce"],
  notes: null,
  created_at: "",
  updated_at: "",
}

describe("buildDietDocument", () => {
  it("assembla piano, alternative, ricette, consigli e BIA confrontando i segmenti", () => {
    const checkups = [
      mkCheckup({ id: "c1", checkup_date: "2026-10-01", protocol_id: "p1", protocol_name: "InBody 270", weight_kg: 78, fat_mass_pct: 17, waist_cm: 83 }),
      mkCheckup({ id: "c2", checkup_date: "2026-11-15", protocol_id: "p2", protocol_name: "Tanita MC780", weight_kg: 76, fat_mass_pct: 15, waist_cm: 81 }),
    ]
    const report = analyze(checkups, baseProfile, "2026-12-09")

    const doc = buildDietDocument({
      tree: mkTree(),
      recipes: [sampleRecipe],
      report,
      profile: baseProfile,
      fallbackName: "Fallback",
      today: "2026-12-09",
    })

    expect(doc.athlete.name).toBe("Marco Rossi")
    expect(doc.targets.source).toBe("target")
    expect(doc.targets.kcal).toBe(2400)
    expect(doc.proteinPerKg).toBeCloseTo(155 / 76, 4)
    expect(doc.stats).toEqual({ meals: 1, alternatives: 1, variants: 1, recipes: 1 })
    expect(doc.days[0]?.meals[0]?.structure.fixed).toHaveLength(1)
    expect(doc.days[0]?.meals[0]?.structure.groups[0]?.options).toHaveLength(2)
    expect(doc.nutritionInsights.length).toBeGreaterThan(0)

    expect(doc.body).not.toBeNull()
    expect(doc.body?.instrument).toBe("Tanita MC780")
    const weight = doc.body?.primary.find((m) => m.key === "weight")
    const fatPct = doc.body?.primary.find((m) => m.key === "fat_pct")
    expect(weight?.delta).toBe(-2)
    expect(weight?.notComparable).toBe(false)
    expect(fatPct?.delta).toBeNull()
    expect(fatPct?.notComparable).toBe(true)
    expect(doc.body?.goals.length).toBe(4)
  })

  it("usa la somma degli alimenti quando mancano i target e gestisce l'assenza di BIA", () => {
    const doc = buildDietDocument({
      tree: mkTree({ target_kcal: null, target_protein_g: null, target_carbs_g: null, target_fat_g: null, target_fiber_g: null }),
      recipes: [],
      report: null,
      profile: null,
      fallbackName: "Atleta",
      today: "2026-12-09",
    })

    expect(doc.body).toBeNull()
    expect(doc.targets.source).toBe("sum")
    expect(doc.targets.kcal).toBe(343) // 118 + 225 (prima opzione del gruppo)
    expect(doc.targets.protein_g).toBe(28)
    expect(pdfFileName(doc)).toBe("Vitruvian_Dieta_Piano_Autunno_Ricomposizione_2026-12-09")
  })
})
