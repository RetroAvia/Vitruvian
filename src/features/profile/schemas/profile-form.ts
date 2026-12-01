import { z } from "zod"

import { Constants } from "@/types/database.types"
import { todayISO } from "@/lib/format"
import type { Profile } from "@/types/domain"

import { parseDecimal, toInputValue } from "@/features/checkups/schemas/checkup-form"

const PHASES = ["auto", "bulk", "cut", "recomp", "maintenance", "deload"] as const

export const profileFormSchema = z.object({
  display_name: z.string().trim().max(60, "Massimo 60 caratteri"),
  sex: z.enum(["", ...Constants.public.Enums.sex_type]),
  birth_date: z
    .string()
    .refine((d) => d === "" || /^\d{4}-\d{2}-\d{2}$/.test(d), "Data non valida")
    .refine((d) => d === "" || (d >= "1900-01-01" && d <= todayISO()), "Data fuori intervallo"),
  height_cm: z.preprocess(
    parseDecimal,
    z
      .number({ error: "Altezza: inserisci un numero" })
      .min(100, "Altezza: minimo 100 cm")
      .max(250, "Altezza: massimo 250 cm")
      .nullable(),
  ),
  activity_level: z.enum(Constants.public.Enums.activity_level),
  training_phase: z.enum(PHASES),
  checkin_cadence_days: z.coerce.number().int().min(7).max(30),
  cycle_tracking_enabled: z.boolean(),
  cycle_last_start: z
    .string()
    .refine((d) => d === "" || /^\d{4}-\d{2}-\d{2}$/.test(d), "Data non valida")
    .refine((d) => d === "" || (d >= "2020-01-01" && d <= todayISO()), "Data fuori intervallo"),
  cycle_length_days: z.coerce.number().int().min(21).max(45),
  goal: z.string().max(500, "Massimo 500 caratteri"),
})

export type ProfileFormInput = z.input<typeof profileFormSchema>
export type ProfileFormValues = z.output<typeof profileFormSchema>

export function profileToFormInput(
  p:
    | (Profile & {
        training_phase?: string | null
        checkin_cadence_days?: number | null
        cycle_tracking_enabled?: boolean | null
        cycle_last_start?: string | null
        cycle_length_days?: number | null
      })
    | null
    | undefined,
): ProfileFormInput {
  const phase = PHASES.includes((p?.training_phase ?? "auto") as (typeof PHASES)[number]) ? (p?.training_phase as (typeof PHASES)[number]) : "auto"
  return {
    display_name: p?.display_name ?? "",
    sex: p?.sex ?? "",
    birth_date: p?.birth_date ?? "",
    height_cm: toInputValue(p?.height_cm),
    activity_level: p?.activity_level ?? "moderate",
    training_phase: phase,
    checkin_cadence_days: p?.checkin_cadence_days ?? 14,
    cycle_tracking_enabled: Boolean(p?.cycle_tracking_enabled),
    cycle_last_start: p?.cycle_last_start ?? "",
    cycle_length_days: p?.cycle_length_days ?? 28,
    goal: p?.goal ?? "",
  }
}
