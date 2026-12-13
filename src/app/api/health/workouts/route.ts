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

function toRomeLocalDateTime(iso: unknown): string | null {
  if (typeof iso !== "string" || !iso) return null
  const dt = new Date(iso)
  if (!Number.isFinite(dt.getTime())) return null
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt)
}

async function handle(token: string | null, daysRaw: number, autoAck: boolean, latestOnly = false) {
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
  const raw = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : []
  const enriched: Array<Record<string, unknown>> = raw.map((w) => ({
    ...w,
    started_at_local: toRomeLocalDateTime(w.started_at),
  }))

  let ackCount = 0
  if (autoAck && enriched.length > 0) {
    const targetList = latestOnly ? enriched.slice(0, 1) : enriched
    const ids = targetList.map((w) => w.id).filter((id): id is string => typeof id === "string" && id.length > 0)
    if (ids.length > 0) {
      const ack = await supabase.rpc("ack_synced_workouts", { p_token: token, p_ids: ids })
      if (!ack.error && typeof ack.data === "number") ackCount = ack.data
    }
  }

  return Response.json({
    ok: true,
    count: enriched.length,
    latest: enriched[0] ?? null,
    workouts: enriched,
    acked: autoAck ? ackCount : 0,
  })
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const days = Number(url.searchParams.get("days") ?? 14)
  const autoAck = url.searchParams.get("auto_ack") === "1" || url.searchParams.get("auto_ack") === "true"
  const latestOnly = url.searchParams.get("latest_only") === "1" || url.searchParams.get("latest_only") === "true"
  return handle(bearerToken(request), days, autoAck, latestOnly)
}

export async function POST(request: Request) {
  let token = bearerToken(request)
  let days = 14
  let autoAck = false
  let latestOnly = false
  try {
    const body = (await request.json()) as { token?: unknown; days?: unknown; auto_ack?: unknown; latest_only?: unknown }
    if (!token && typeof body.token === "string") token = body.token.trim()
    if (body.days !== undefined) days = Number(body.days)
    if (body.auto_ack === true || body.auto_ack === "true" || body.auto_ack === "1") autoAck = true
    if (body.latest_only === true || body.latest_only === "true" || body.latest_only === "1") latestOnly = true
  } catch {
    /* corpo vuoto o non JSON */
  }
  return handle(token, days, autoAck, latestOnly)
}
