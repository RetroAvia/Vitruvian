/**
 * Tipi di dominio — derivati dai tipi del database, con le garanzie che il
 * database già offre ma che i tipi generati delle viste non esprimono
 * (es. id e data sempre presenti in v_checkups).
 */
import type { Enums, Json, Tables } from "./database.types"

/* ----------------------------- Enum ----------------------------- */
export type Sex = Enums<"sex_type">
export type ActivityLevel = Enums<"activity_level">
export type DataSource = Enums<"data_source">
export type BodySide = Enums<"body_side">
export type MealSlot = Enums<"meal_slot">
export type MealLogStatus = Enums<"meal_log_status">
export type LabCategory = Enums<"lab_category">
export type LabFlag = Enums<"lab_flag">
export type MedicalReportKind = Enums<"medical_report_kind">
export type MedicalOutcome = Enums<"medical_outcome">

/* ----------------------------- Righe ---------------------------- */
export type Profile = Tables<"profiles">
export type BiaProtocol = Tables<"bia_protocols">
export type MeasurementSite = Tables<"measurement_sites">
export type DietPlan = Tables<"diet_plans">
export type DietRecipeRow = Tables<"diet_recipes">

export interface MealAlternativeItem {
  food: string
  quantity?: number | null
  unit?: string | null
  kcal?: number | null
  protein_g?: number | null
  carbs_g?: number | null
  fat_g?: number | null
}

export interface MealAlternative {
  title: string
  notes?: string | null
  kcal?: number | null
  items: MealAlternativeItem[]
}

export interface ExerciseAlternative {
  code?: string | null
  name: string
  muscle_focus?: string | null
  reason?: string | null
}

export interface RecipeIngredient {
  food: string
  quantity?: number | null
  unit?: string | null
}

export type DietRecipe = Omit<DietRecipeRow, "ingredients"> & {
  ingredients: RecipeIngredient[]
}

export type WellbeingCheckin = Tables<"wellbeing_checkins">
export type CalendarPeriod = Tables<"calendar_periods">
export type SkincareProduct = Tables<"skincare_products">
export type SkincareRoutine = Tables<"skincare_routines">
export type SkincareRoutineStep = Tables<"skincare_routine_steps">
export type SkincareLog = Tables<"skincare_logs">
export type ProgressPhoto = Tables<"progress_photos">
export type ExerciseGoal = Tables<"exercise_goals">
export type ExtraMeal = Tables<"extra_meals">
export type ReminderPreferences = Tables<"reminder_preferences">

type NonNullableKeys<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> }

/** Una visita completa, come restituita dalla vista v_checkups. */
export type Checkup = NonNullableKeys<
  Tables<"v_checkups">,
  "id" | "user_id" | "checkup_date" | "visit_number"
>

export type LabAnalyte = Tables<"lab_analytes">
export type LabReport = Tables<"lab_reports">

/** Un risultato di laboratorio con range effettivo (vista v_lab_results). */
export type LabResult = NonNullableKeys<
  Tables<"v_lab_results">,
  "id" | "report_id" | "report_date" | "analyte_id" | "code" | "name" | "category" | "digits" | "sort_order"
>

/* ------------------------ Referti medici ------------------------ */
export interface MedicalMeasurement {
  code: string
  label: string
  value: number | null
  value_text?: string | null
  unit?: string | null
  ref_low?: number | null
  ref_high?: number | null
}

export type MedicalReport = Omit<Tables<"medical_reports">, "measurements"> & {
  measurements: MedicalMeasurement[]
}

/* -------------------------- Integratori -------------------------- */
export type SupplementForm = "capsule" | "tablet" | "softgel" | "powder" | "liquid" | "drops" | "gummy" | "sachet" | "other"
export type SupplementFrequency = "daily" | "training_days" | "weekly" | "as_needed" | "cycle"

export interface SupplementIngredient {
  code: string
  name: string
  amount: number | null
  unit: string | null
}

export type Supplement = Omit<Tables<"supplements">, "ingredients" | "form" | "frequency"> & {
  form: SupplementForm
  frequency: SupplementFrequency
  ingredients: SupplementIngredient[]
}

export type SupplementLog = Tables<"supplement_logs">

export type CircumferencePoint = NonNullableKeys<
  Tables<"v_circumference_series">,
  "checkup_date" | "site_code" | "site_label" | "value_cm"
>

/* ----------------------- Payload delle RPC ----------------------- */
/** Payload v1 di public.upsert_checkup — semantica merge (null = non toccare). */
export interface CheckupPayload {
  checkup_date: string // YYYY-MM-DD
  weight_kg?: number | null
  professional?: string | null
  notes?: string | null
  source?: DataSource
  bia?: {
    protocol_id?: string | null
    bmr_kcal?: number | null
    fat_mass_pct?: number | null
    lean_mass_kg?: number | null
    muscle_mass_kg?: number | null
    bone_mass_kg?: number | null
    total_body_water_pct?: number | null
    visceral_fat?: number | null
    phase_angle_deg?: number | null
    metabolic_age?: number | null
    extra?: { [key: string]: Json | undefined }
  } | null
  circumferences?: Array<{
    site: string // code di measurement_sites
    value_cm: number
    side?: BodySide
  }>
}

/* ------------------------- Utente sessione ----------------------- */
export interface SessionUser {
  id: string
  email: string
  displayName: string
}
