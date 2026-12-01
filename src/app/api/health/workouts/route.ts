/**
 * Pull degli allenamenti non ancora sincronizzati con Apple Fitness (Comandi Rapidi iOS).
 * Token personale inviato SOLO nell'header Authorization: Bearer <token> (o nel body JSON su POST).
 */
import { createClient } from "@supabase/supabase-js"

import { env } from "@/lib/env"
import type { Database } from "@/types/database.types"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function bearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization") ?? ""
  const token = auth.replace(/^Bearer\s+/i, "").trim()
  return token || null
}

async function handle(request: Request, token: string | null, daysRaw: number) {
  if (!token) {
    return Response.json({ ok: false, error: "Manca il token nell'header Authorization: Bearer <token>" }, { status: 400 })
  }
  const days = Number.isFinite(daysRaw) ? Math.max(1, Math.min(Math.round(daysRaw), 90)) : 14
  const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.rpc("pull_unsynced_workouts", {
    p_token: token,
    p_days: days,
  })
  if (error) {
    const status = error.code === "28000" ? 401 : 400
    return Response.json(
      { ok: false, error: status === 401 ? "Codice non valido: generane uno nuovo in Impostazioni" : error.message },
      { status },
    )
  }
  const workouts = Array.isArray(data) ? data : []
  return Response.json({ ok: true, count: workouts.length, workouts })
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const days = Number(url.searchParams.get("days") ?? 14)
  return handle(request, bearerToken(request), days)
}

export async function POST(request: Request) {
  let token = bearerToken(request)
  let days = 14
  try {
    const body = (await request.json()) as { token?: unknown; days?: unknown }
    if (!token && typeof body.token === "string") token = body.token.trim()
    if (body.days !== undefined) days = Number(body.days)
  } catch {
    /* corpo vuoto o non JSON */
  }
  return handle(request, token, days)
}
