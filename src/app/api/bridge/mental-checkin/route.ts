import { z } from "zod"

import { todayISO } from "@/lib/format"
import { resolveOwnerUserId, verifyBridgeBearer } from "@/lib/server/bridge-auth"
import { checkRateLimit, clientKeyFromRequest, rateLimitResponse } from "@/lib/server/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const BodySchema = z.object({
  log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  mood_score: z.number().int().min(1).max(5).nullable().optional(),
  anxiety_score: z.number().int().min(1).max(5).nullable().optional(),
  rumination_score: z.number().int().min(1).max(5).nullable().optional(),
  mental_clarity: z.number().int().min(1).max(5).nullable().optional(),
  energy_score: z.number().int().min(1).max(5).nullable().optional(),
  stress_score: z.number().int().min(1).max(5).nullable().optional(),
  caffeine_mg: z.number().int().min(0).max(2000).nullable().optional(),
  dominant_state: z.enum(["flow", "calm", "tense", "overthinking", "drained", "anxious"]).optional(),
  source_app: z.enum(["vitruvian", "arachnoforge", "hub"]).default("hub"),
})

export async function POST(request: Request) {
  const rl = checkRateLimit(clientKeyFromRequest(request, "bridge-mental"), 60, 60_000)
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

  const logDate = parsed.data.log_date ?? todayISO()
  const { error } = await admin.from("mental_daily_logs").upsert(
    {
      user_id: userId,
      log_date: logDate,
      ...(parsed.data.mood_score !== undefined ? { mood_score: parsed.data.mood_score } : {}),
      ...(parsed.data.anxiety_score !== undefined ? { anxiety_score: parsed.data.anxiety_score } : {}),
      ...(parsed.data.rumination_score !== undefined ? { rumination_score: parsed.data.rumination_score } : {}),
      ...(parsed.data.mental_clarity !== undefined ? { mental_clarity: parsed.data.mental_clarity } : {}),
      ...(parsed.data.energy_score !== undefined ? { energy_score: parsed.data.energy_score } : {}),
      ...(parsed.data.stress_score !== undefined ? { stress_score: parsed.data.stress_score } : {}),
      ...(parsed.data.caffeine_mg !== undefined ? { caffeine_mg: parsed.data.caffeine_mg } : {}),
      ...(parsed.data.dominant_state !== undefined ? { dominant_state: parsed.data.dominant_state } : {}),
      source_app: parsed.data.source_app,
    },
    { onConflict: "user_id,log_date" },
  )

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 })
  return Response.json({ ok: true, log_date: logDate })
}
