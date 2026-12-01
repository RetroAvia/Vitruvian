/**
 * Conferma avvenuta sincronizzazione di uno o più allenamenti in Apple Fitness.
 */
import { createClient } from "@supabase/supabase-js"

import { env } from "@/lib/env"
import type { Database } from "@/types/database.types"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? ""
  let token = auth.replace(/^Bearer\s+/i, "").trim()
  let ids: string[] = []

  try {
    const body = (await request.json()) as { token?: unknown; ids?: unknown; id?: unknown }
    if (!token && typeof body.token === "string") token = body.token.trim()
    if (Array.isArray(body.ids)) {
      ids = body.ids.filter((x): x is string => typeof x === "string" && UUID_RE.test(x.trim())).map((x) => x.trim())
    } else if (typeof body.id === "string" && UUID_RE.test(body.id.trim())) {
      ids = [body.id.trim()]
    }
  } catch {
    return Response.json({ ok: false, error: "Corpo JSON non valido" }, { status: 400 })
  }

  if (!token) {
    return Response.json({ ok: false, error: "Manca il token di accesso" }, { status: 400 })
  }
  if (ids.length === 0) {
    return Response.json({ ok: true, synced: 0 })
  }

  const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.rpc("ack_synced_workouts", {
    p_token: token,
    p_ids: ids.slice(0, 50),
  })
  if (error) {
    const status = error.code === "28000" ? 401 : 400
    return Response.json(
      { ok: false, error: status === 401 ? "Codice non valido: generane uno nuovo in Impostazioni" : error.message },
      { status },
    )
  }
  return Response.json({ ok: true, synced: data ?? 0 })
}
