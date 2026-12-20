import { z } from "zod"

import { shiftISO, todayISO } from "@/lib/format"
import { resolveOwnerUserId, verifyBridgeBearer } from "@/lib/server/bridge-auth"
import { checkRateLimit, clientKeyFromRequest, rateLimitResponse } from "@/lib/server/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const BodySchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  study_minutes: z.number().int().min(0).max(1440).default(0),
  study_sessions: z.number().int().min(0).max(50).default(0),
  study_target_minutes: z.number().int().min(0).max(1440).nullable().optional(),
  next_exam_label: z.string().max(120).nullable().optional(),
  next_exam_days: z.number().int().min(-30).max(365).nullable().optional(),
  exam_pressure_index: z.number().int().min(0).max(100).nullable().optional(),
  post_study_state: z.string().max(60).nullable().optional(),
  recovery_day_active: z.boolean().optional().default(false),
  rumination_events: z.number().int().min(0).max(200).optional().default(0),
})

export async function POST(request: Request) {
  const rl = checkRateLimit(clientKeyFromRequest(request, "bridge-cognitive"), 60, 60_000)
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec)
  if (!verifyBridgeBearer(request)) return Response.json({ error: "Unauthorized" }, { status: 401 })

  const admin = createAdminClient()
  if (!admin) return Response.json({ error: "SUPABASE_SERVICE_ROLE_KEY mancante" }, { status: 503 })
  const userId = await resolveOwnerUserId()
  if (!userId) return Response.json({ error: "Owner user_id non risolto" }, { status: 503 })

  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return Response.json({ error: "JSON non valido" }, { status: 400 })
  }
  const parsed = BodySchema.safeParse(raw)
  if (!parsed.success) return Response.json({ error: "Payload non valido" }, { status: 400 })

  const today = parsed.data.day ?? todayISO()
  const { error } = await admin.from("cognitive_daily_load").upsert(
    {
      user_id: userId,
      day: today,
      study_minutes: parsed.data.study_minutes,
      study_sessions: parsed.data.study_sessions,
      study_target_minutes: parsed.data.study_target_minutes ?? null,
      next_exam_label: parsed.data.next_exam_label ?? null,
      next_exam_days: parsed.data.next_exam_days ?? null,
      exam_pressure_index: parsed.data.exam_pressure_index ?? null,
      post_study_state: parsed.data.post_study_state ?? null,
      recovery_day_active: parsed.data.recovery_day_active,
      rumination_events: parsed.data.rumination_events,
      source_app: "arachnoforge",
    },
    { onConflict: "user_id,day" },
  )

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 })

  // Auto-sync exam streak protection window into Vitruvian calendar_periods when exam is <= 10 days away
  if (parsed.data.next_exam_label && typeof parsed.data.next_exam_days === "number" && parsed.data.next_exam_days >= 0 && parsed.data.next_exam_days <= 10) {
    const label = `Esame: ${parsed.data.next_exam_label.slice(0, 60)}`
    const examDate = shiftISO(today, parsed.data.next_exam_days)
    const { data: existing } = await admin
      .from("calendar_periods")
      .select("id")
      .eq("user_id", userId)
      .eq("kind", "exams")
      .eq("label", label)
      .maybeSingle()
    if (!existing) {
      await admin.from("calendar_periods").insert({
        user_id: userId,
        label,
        kind: "exams",
        start_date: today,
        end_date: examDate,
        pause_streaks: true,
        calorie_mode: "flexible",
        training_mode: "reduced",
        notes: "Sincronizzato automaticamente da ArachnoForge",
      })
    }
  }

  return Response.json({ ok: true, day: today })
}
