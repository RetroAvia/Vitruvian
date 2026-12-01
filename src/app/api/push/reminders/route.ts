/**
 * Promemoria Push Intelligenti (opt-in):
 *  - POST (utente autenticato via Bearer token): invia subito una notifica di prova
 *    per integratori serali, skincare PM o check-in in scadenza.
 *  - GET (Vercel Cron con CRON_SECRET + SUPABASE_SERVICE_ROLE_KEY): controlla gli
 *    utenti opt-in la cui ora preferita (Europe/Rome) corrisponde all'ora corrente.
 */
import { timingSafeEqual } from "crypto"
import { createClient } from "@supabase/supabase-js"

import { env } from "@/lib/env"
import { sendPush, vapidFromEnv } from "@/lib/server/web-push"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Database } from "@/types/database.types"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type ReminderKind = "supplements" | "skincare" | "checkin"

const COPY: Record<ReminderKind, { title: string; body: string; url: string; tag: string }> = {
  supplements: {
    title: "💊 Integratori serali",
    body: "Ricordati di segnare gli integratori di oggi su Vitruvian.",
    url: "/supplements",
    tag: "vt-rem-supplements",
  },
  skincare: {
    title: "✨ Skincare serale",
    body: "Completa la routine PM e registra la sensazione della pelle.",
    url: "/skincare",
    tag: "vt-rem-skincare",
  },
  checkin: {
    title: "🫶 Check-in periodico",
    body: "È il momento di fare un check-in rapido su dieta, palestra ed energia.",
    url: "/checkin",
    tag: "vt-rem-checkin",
  },
}

function safeEq(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB)
}

function romeHour(): number {
  const str = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    hour: "2-digit",
    hour12: false,
  }).format(new Date())
  return Number(str) || 0
}

export async function POST(request: Request) {
  const keys = vapidFromEnv()
  if (!keys) return Response.json({ error: "Notifiche non configurate sul server" }, { status: 503 })

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
  if (!token) return Response.json({ error: "Non autenticato" }, { status: 401 })

  let body: { kind?: unknown }
  try {
    body = (await request.json()) as { kind?: unknown }
  } catch {
    return Response.json({ error: "Richiesta non valida" }, { status: 400 })
  }
  const kind = body.kind === "supplements" || body.kind === "skincare" || body.kind === "checkin" ? body.kind : "supplements"

  const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: auth, error: authErr } = await supabase.auth.getUser(token)
  if (authErr || !auth.user) return Response.json({ error: "Sessione scaduta" }, { status: 401 })

  const { data: subs, error: subErr } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_id", auth.user.id)
  if (subErr) return Response.json({ error: subErr.message }, { status: 400 })
  if (!subs?.length) return Response.json({ error: "Attiva prima le notifiche push su questo dispositivo." }, { status: 404 })

  const msg = COPY[kind]
  let sent = 0
  for (const s of subs) {
    try {
      const status = await sendPush(s, msg, keys, 300)
      if (status >= 200 && status < 300) sent++
      else if (status === 404 || status === 410) {
        await supabase.from("push_subscriptions").delete().eq("endpoint", s.endpoint)
      }
    } catch {
      /* ignora singolo endpoint non raggiungibile */
    }
  }
  return Response.json({ ok: true, sent })
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const authHeader = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? ""
  if (!secret || !authHeader || !safeEq(authHeader, secret)) {
    return Response.json({ error: "Non autorizzato" }, { status: 401 })
  }

  const keys = vapidFromEnv()
  const admin = createAdminClient()
  if (!keys || !admin) {
    return Response.json({ error: "Configurazione push o service_role mancante" }, { status: 503 })
  }

  const hour = romeHour()
  const { data: prefs, error } = await admin.from("reminder_preferences").select("*")
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return Response.json({ ok: true, dispatched: 0 })
    return Response.json({ error: error.message }, { status: 500 })
  }

  let dispatched = 0
  for (const p of prefs ?? []) {
    const dueKinds: ReminderKind[] = []
    if (p.supplements_evening && p.supplements_hour === hour) dueKinds.push("supplements")
    if (p.skincare_pm && p.skincare_hour === hour) dueKinds.push("skincare")
    if (p.checkin_due && hour === 10) dueKinds.push("checkin")
    if (!dueKinds.length) continue

    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth")
      .eq("user_id", p.user_id)
    if (!subs?.length) continue

    for (const k of dueKinds) {
      const msg = COPY[k]
      for (const s of subs) {
        try {
          const st = await sendPush(s, msg, keys, 1800)
          if (st >= 200 && st < 300) dispatched++
          else if (st === 404 || st === 410) {
            await admin.from("push_subscriptions").delete().eq("endpoint", s.endpoint)
          }
        } catch {
          /* continua sugli altri endpoint */
        }
      }
    }
  }

  return Response.json({ ok: true, hour, dispatched })
}
