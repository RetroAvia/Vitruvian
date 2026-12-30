/**
 * Promemoria Push Intelligenti (opt-in):
 *  - POST (utente autenticato via Bearer token): invia subito una notifica di prova
 *    per integratori serali, skincare PM o check-in in scadenza.
 *  - GET (Cron con CRON_SECRET + SUPABASE_SERVICE_ROLE_KEY): controlla gli
 *    utenti opt-in la cui ora preferita (Europe/Rome) corrisponde all'ora corrente.
 *    Nota: su Vercel Hobby i cron di vercel.json sono limitati a 1/giorno; per l'invio
 *    orario si può invocare questo endpoint da un cron esterno / GitHub Actions con
 *    header `Authorization: Bearer $CRON_SECRET`.
 */
import { createClient } from "@supabase/supabase-js"

import { env } from "@/lib/env"
import { verifyBearerSecret } from "@/lib/server/cron-auth"
import { sendPush, vapidFromEnv } from "@/lib/server/web-push"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Database } from "@/types/database.types"

import { isCheckinDue, romeDateISO, romeHour } from "./schedule"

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

const DEFAULT_CHECKIN_CADENCE_DAYS = 14

export async function POST(request: Request) {
  const keys = vapidFromEnv()
  if (!keys) return Response.json({ error: "Notifiche non configurate sul server" }, { status: 503 })

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim()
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
  if (!verifyBearerSecret(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "Non autorizzato" }, { status: 401 })
  }

  const keys = vapidFromEnv()
  const admin = createAdminClient()
  if (!keys || !admin) {
    return Response.json({ error: "Configurazione push o service_role mancante" }, { status: 503 })
  }

  const now = new Date()
  const hour = romeHour(now)
  const todayIso = romeDateISO(now)

  const { data: prefs, error } = await admin.from("reminder_preferences").select("*")
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return Response.json({ ok: true, hour, dispatched: 0 })
    return Response.json({ error: error.message }, { status: 500 })
  }

  // Passo 1: raccogli i candidati per ogni utente senza query dentro il loop
  const candidates: Array<{ userId: string; kinds: ReminderKind[]; checkCheckin: boolean }> = []
  const checkinCandidateIds: string[] = []

  for (const p of prefs ?? []) {
    const kinds: ReminderKind[] = []
    if (p.supplements_evening && p.supplements_hour === hour) kinds.push("supplements")
    if (p.skincare_pm && p.skincare_hour === hour) kinds.push("skincare")
    const checkCheckin = Boolean(p.checkin_due && hour === 10)
    if (checkCheckin) checkinCandidateIds.push(p.user_id)
    if (kinds.length > 0 || checkCheckin) {
      candidates.push({ userId: p.user_id, kinds, checkCheckin })
    }
  }

  // Passo 2: verifica in batch check-in in scadenza + skip condizionale se integratori/skincare già completati oggi
  const cadenceByUser = new Map<string, number>()
  const latestCheckinByUser = new Map<string, string>()
  const supCandidateIds = candidates.filter((c) => c.kinds.includes("supplements")).map((c) => c.userId)
  const skinCandidateIds = candidates.filter((c) => c.kinds.includes("skincare")).map((c) => c.userId)
  const supDoneToday = new Set<string>()
  const skinDoneToday = new Set<string>()

  const [profilesRes, checkinsRes, supLogsRes, skinLogsRes] = await Promise.all([
    checkinCandidateIds.length > 0
      ? admin.from("profiles").select("id, checkin_cadence_days").in("id", checkinCandidateIds)
      : Promise.resolve({ data: null, error: null }),
    checkinCandidateIds.length > 0
      ? admin
          .from("wellbeing_checkins")
          .select("user_id, checkin_date")
          .in("user_id", checkinCandidateIds)
          .order("checkin_date", { ascending: false })
      : Promise.resolve({ data: null, error: null }),
    supCandidateIds.length > 0
      ? admin.from("supplement_logs").select("user_id").in("user_id", supCandidateIds).eq("log_date", todayIso).eq("taken", true)
      : Promise.resolve({ data: null, error: null }),
    skinCandidateIds.length > 0
      ? admin.from("skincare_logs").select("user_id").in("user_id", skinCandidateIds).eq("log_date", todayIso).eq("pm_done", true)
      : Promise.resolve({ data: null, error: null }),
  ])

  if (!profilesRes.error) {
    for (const row of profilesRes.data ?? []) {
      if (typeof row.checkin_cadence_days === "number") {
        cadenceByUser.set(row.id, row.checkin_cadence_days)
      }
    }
  }
  if (!checkinsRes.error) {
    for (const row of checkinsRes.data ?? []) {
      if (!latestCheckinByUser.has(row.user_id)) {
        latestCheckinByUser.set(row.user_id, row.checkin_date)
      }
    }
  }
  if (!supLogsRes.error) {
    for (const row of supLogsRes.data ?? []) supDoneToday.add(row.user_id)
  }
  if (!skinLogsRes.error) {
    for (const row of skinLogsRes.data ?? []) skinDoneToday.add(row.user_id)
  }

  const matchedUsers: Array<{ userId: string; kinds: ReminderKind[] }> = []
  for (const c of candidates) {
    const kinds = c.kinds.filter((k) => {
      if (k === "supplements" && supDoneToday.has(c.userId)) return false
      if (k === "skincare" && skinDoneToday.has(c.userId)) return false
      return true
    })
    if (c.checkCheckin) {
      const cadence = cadenceByUser.get(c.userId) ?? DEFAULT_CHECKIN_CADENCE_DAYS
      const latest = latestCheckinByUser.get(c.userId) ?? null
      if (isCheckinDue(latest, todayIso, cadence)) {
        kinds.push("checkin")
      }
    }
    if (kinds.length > 0) matchedUsers.push({ userId: c.userId, kinds })
  }

  if (matchedUsers.length === 0) {
    return Response.json({ ok: true, hour, dispatched: 0 })
  }

  // Passo 3: singola query per tutte le sottoscrizioni + invio parallelo
  const matchedUserIds = matchedUsers.map((u) => u.userId)
  const { data: allSubs } = await admin
    .from("push_subscriptions")
    .select("user_id, endpoint, p256dh, auth")
    .in("user_id", matchedUserIds)

  const subsByUser = new Map<string, Array<{ endpoint: string; p256dh: string; auth: string }>>()
  for (const s of allSubs ?? []) {
    const list = subsByUser.get(s.user_id)
    if (list) list.push(s)
    else subsByUser.set(s.user_id, [s])
  }

  const tasks: Array<Promise<{ endpoint: string; status: number }>> = []
  for (const user of matchedUsers) {
    const subs = subsByUser.get(user.userId)
    if (!subs?.length) continue
    for (const k of user.kinds) {
      const msg = COPY[k]
      for (const s of subs) {
        tasks.push(
          sendPush(s, msg, keys, 1800).then((status) => ({ endpoint: s.endpoint, status })),
        )
      }
    }
  }

  const results = await Promise.allSettled(tasks)
  let dispatched = 0
  const expiredEndpoints = new Set<string>()
  for (const r of results) {
    if (r.status !== "fulfilled") continue
    const { endpoint, status } = r.value
    if (status >= 200 && status < 300) dispatched++
    else if (status === 404 || status === 410) expiredEndpoints.add(endpoint)
  }

  if (expiredEndpoints.size > 0) {
    await admin.from("push_subscriptions").delete().in("endpoint", [...expiredEndpoints])
  }

  return Response.json({ ok: true, hour, dispatched })
}
