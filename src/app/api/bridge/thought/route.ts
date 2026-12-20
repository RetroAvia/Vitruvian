import { z } from "zod"

import { resolveOwnerUserId, verifyBridgeBearer } from "@/lib/server/bridge-auth"
import { checkRateLimit, clientKeyFromRequest, rateLimitResponse } from "@/lib/server/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const BodySchema = z.object({
  external_id: z.string().uuid(),
  thought_text: z.string().min(1).max(600),
  category: z.enum(["esame", "progetto", "personale", "urgenza_falsa", "generale"]).default("generale"),
  intensity_before: z.number().int().min(1).max(5).nullable().optional(),
  intensity_after: z.number().int().min(1).max(5).nullable().optional(),
  distortion_tag: z.string().max(80).nullable().optional(),
  balanced_reframe: z.string().max(600).nullable().optional(),
  next_micro_action: z.string().max(240).nullable().optional(),
  status: z.enum(["parked", "reframed", "released", "resolved"]).default("parked"),
  source_app: z.enum(["vitruvian", "arachnoforge", "hub"]).default("arachnoforge"),
  linked_context: z.string().max(200).nullable().optional(),
})

export async function POST(request: Request) {
  const rl = checkRateLimit(clientKeyFromRequest(request, "bridge-thought"), 60, 60_000)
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

  const { error } = await admin.from("thought_journal_entries").upsert(
    {
      user_id: userId,
      external_id: parsed.data.external_id,
      thought_text: parsed.data.thought_text,
      category: parsed.data.category,
      intensity_before: parsed.data.intensity_before ?? null,
      intensity_after: parsed.data.intensity_after ?? null,
      distortion_tag: parsed.data.distortion_tag ?? null,
      balanced_reframe: parsed.data.balanced_reframe ?? null,
      next_micro_action: parsed.data.next_micro_action ?? null,
      status: parsed.data.status,
      source_app: parsed.data.source_app,
      linked_context: parsed.data.linked_context ?? null,
    },
    { onConflict: "external_id" },
  )

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 })
  return Response.json({ ok: true })
}
