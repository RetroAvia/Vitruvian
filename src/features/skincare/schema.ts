import { z } from "zod"

const CATEGORIES = ["cleanser", "toner", "serum", "treatment", "moisturizer", "spf", "exfoliant", "mask", "eye", "lip", "hair", "other"] as const
const SLOTS = ["am", "pm", "weekly"] as const

const text = z
  .string()
  .nullable()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : null))

export const skincareImportSchema = z.object({
  schema: z.string().optional(),
  products: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        brand: text,
        category: z.enum(CATEGORIES).optional().catch("other").default("other"),
        actives: z.array(z.string().trim().min(1)).optional().default([]),
        pao_months: z.preprocess((v) => (v === "" || v === undefined || v === null ? null : Number(v)), z.number().int().min(1).max(60).nullable()).optional().catch(null),
        opened_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().catch(null),
        is_active: z.boolean().optional().default(true),
        notes: text,
      }),
    )
    .optional()
    .default([]),
  routines: z
    .array(
      z.object({
        slot: z.enum(SLOTS).catch("am"),
        name: z.string().trim().min(1),
        notes: text,
        steps: z
          .array(
            z.object({
              step_order: z.coerce.number().int().min(1).max(30).default(1),
              product_name: text,
              custom_label: text,
              frequency: z.string().trim().optional().default("daily"),
              notes: text,
            }),
          )
          .default([]),
      }),
    )
    .min(1, "Serve almeno una routine AM/PM"),
})

export type SkincareImport = z.output<typeof skincareImportSchema>
