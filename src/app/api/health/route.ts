/**
 * Ricezione dei dati di Apple Salute dal Comando Rapido di iPhone.
 * Nessuna sessione: il Comando invia il codice personale generato in
 * Impostazioni → Apple Salute. Il database controlla il codice (ne conserva
 * solo l'impronta) e salva un valore al giorno.
 *
 * Accetta JSON, modulo o parametri nell'URL:
 *   token, date (vuota = oggi), steps, active_kcal, resting_hr, hrv, sleep_hours, weight_kg
 */
import { createClient } from "@supabase/supabase-js"
import { after } from "next/server"

import { sleepHours } from "@/features/health/engine/parse"
import { env } from "@/lib/env"
import { pushToOsBridge } from "@/lib/server/bridge-auth"
import { checkRateLimit, clientKeyFromRequest, rateLimitResponse } from "@/lib/server/rate-limit"
import type { Database } from "@/types/database.types"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const FIELDS = ["token", "date", "steps", "active_kcal", "resting_hr", "hrv", "sleep_hours", "weight_kg"] as const
type Field = (typeof FIELDS)[number]

/** Valore in testo: i Comandi Rapidi possono mandare numeri, testo o liste. */
function text(v: unknown): string | null {
  if (v === null || v === undefined) return null
  if (Array.isArray(v)) return text(v[v.length - 1])
  const s = String(v).trim()
  return s ? s.slice(0, 200) : null
}

async function readInput(request: Request): Promise<Partial<Record<Field, string | null>>> {
  const out: Partial<Record<Field, string | null>> = {}
  const url = new URL(request.url)
  // il codice personale non si accetta nell'URL (finirebbe nei log del server)
  for (const f of FIELDS) if (f !== "token" && url.searchParams.has(f)) out[f] = text(url.searchParams.get(f))
  const type = request.headers.get("content-type") ?? ""
  try {
    if (type.includes("application/json")) {
      const j = (await request.json()) as Record<string, unknown>
      for (const f of FIELDS) if (f in j) out[f] = text(j[f])
    } else if (type.includes("form")) {
      const fd = await request.formData()
      for (const f of FIELDS) if (fd.has(f)) out[f] = text(fd.get(f))
    }
  } catch {
    /* corpo vuoto o non leggibile: restano i parametri dell'URL */
  }
  const auth = request.headers.get("authorization")
  if (!out.token && auth) out.token = auth.replace(/^Bearer\s+/i, "").trim()
  return out
}

export async function POST(request: Request) {
  const rl = checkRateLimit(clientKeyFromRequest(request, "api-health"), 60, 60_000)
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec)

  const input = await readInput(request)
  if (!input.token) return Response.json({ ok: false, error: "Manca il codice personale (token)" }, { status: 400 })

  const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await supabase.rpc("ingest_health", {
    p_token: input.token,
    p_date: input.date ?? undefined,
    p_steps: input.steps ?? undefined,
    p_active_kcal: input.active_kcal ?? undefined,
    p_resting_hr: input.resting_hr ?? undefined,
    p_hrv: input.hrv ?? undefined,
    p_sleep_hours: sleepHours(input.sleep_hours) ?? undefined,
    p_weight_kg: input.weight_kg ?? undefined,
  })
  if (error) {
    const status = error.code === "28000" ? 401 : 400
    return Response.json({ ok: false, error: status === 401 ? "Codice non valido: generane uno nuovo in Impostazioni" : error.message }, { status })
  }
  const result = (data ?? { ok: true }) as Record<string, unknown>
  if (result.ok && !result.empty) {
    after(async () => {
      await pushToOsBridge("health_ingest", {
        day: result.day ?? null,
        steps: result.steps ?? null,
        active_calories: result.active_kcal ?? null,
        resting_hr: result.resting_hr ?? null,
        hrv_ms: result.hrv_ms ?? null,
        sleep_total_min: result.sleep_min ?? null,
        weight_kg: result.weight_kg ?? null,
      })
    })
  }
  return Response.json(result)
}

