import { summarizeHealth } from "@/features/health/engine/health"
import { computeAdaptiveProtocol } from "@/features/dashboard/engine/adaptive-protocol"
import { computeMindBodyReadiness } from "@/features/mental/engine/readiness"
import { todayISO } from "@/lib/format"
import { resolveOwnerUserId, verifyBridgeBearer } from "@/lib/server/bridge-auth"
import { checkRateLimit, clientKeyFromRequest, rateLimitResponse } from "@/lib/server/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const rl = checkRateLimit(clientKeyFromRequest(request, "bridge-snapshot"), 60, 60_000)
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec)
  if (!verifyBridgeBearer(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const admin = createAdminClient()
  if (!admin) return Response.json({ error: "SUPABASE_SERVICE_ROLE_KEY mancante" }, { status: 503 })
  const userId = await resolveOwnerUserId()
  if (!userId) return Response.json({ error: "Owner user_id non risolto" }, { status: 503 })

  const today = todayISO()
  const [healthRes, workoutsRes, periodsRes, checkinsRes, mentalRes, cogRes, thoughtsRes] = await Promise.all([
    admin.from("health_daily").select("*").eq("user_id", userId).order("day", { ascending: false }).limit(30),
    admin.from("workouts").select("id, workout_date, title, duration_min, session_rpe, is_deload").eq("user_id", userId).order("workout_date", { ascending: false }).limit(14),
    admin.from("calendar_periods").select("*").eq("user_id", userId).gte("end_date", today).order("start_date", { ascending: true }).limit(10),
    admin.from("wellbeing_checkins").select("*").eq("user_id", userId).order("checkin_date", { ascending: false }).limit(5),
    admin.from("mental_daily_logs").select("*").eq("user_id", userId).order("log_date", { ascending: false }).limit(14),
    admin.from("cognitive_daily_load").select("*").eq("user_id", userId).order("day", { ascending: false }).limit(14),
    admin.from("thought_journal_entries").select("*").eq("user_id", userId).eq("status", "parked").order("created_at", { ascending: false }).limit(20),
  ])

  const healthDays = healthRes.data ?? []
  const mentalLogs = mentalRes.error ? [] : (mentalRes.data ?? [])
  const cognitiveLoads = cogRes.error ? [] : (cogRes.data ?? [])
  const parkedThoughts = thoughtsRes.error ? [] : (thoughtsRes.data ?? [])

  const exactTodayHealth = healthDays.find((h) => h.day === today) ?? null
  const todayHealth = exactTodayHealth ?? healthDays[0] ?? null
  const todayMental = mentalLogs.find((m) => m.log_date === today) ?? null
  const todayCog = cognitiveLoads.find((c) => c.day === today) ?? null
  const healthSummary = summarizeHealth(healthDays, today)

  const readiness = computeMindBodyReadiness({
    sleepHours7d: healthSummary?.sleep_min?.avg7 ?? null,
    sleepHoursToday: exactTodayHealth?.sleep_min != null ? exactTodayHealth.sleep_min / 60 : null,
    hrv7d: healthSummary?.hrv_ms?.avg7 ?? null,
    hrv28d: healthSummary?.hrv_ms?.avg28 ?? null,
    rhr7d: healthSummary?.resting_hr?.avg7 ?? null,
    rhr28d: healthSummary?.resting_hr?.avg28 ?? null,
    mentalLog: todayMental,
    cognitiveLoad: todayCog,
  })

  const adaptiveProtocol = computeAdaptiveProtocol({
    readinessScore: readiness.score ?? null,
    physicalScore: readiness.physicalScore ?? null,
    mentalScore: readiness.mentalScore ?? null,
    sleepHours: exactTodayHealth?.sleep_min != null ? exactTodayHealth.sleep_min / 60 : null,
    hour: Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Europe/Rome" }).format(new Date())),
  })

  return Response.json({
    ok: true,
    today,
    readiness,
    adaptive_protocol: adaptiveProtocol,
    health_today: todayHealth,
    health_days: healthDays.slice(0, 14),
    mental_today: todayMental,
    mental_logs: mentalLogs,
    latest_checkin: checkinsRes.data?.[0] ?? null,
    recent_workouts: workoutsRes.data ?? [],
    active_periods: periodsRes.data ?? [],
    cognitive_today: todayCog,
    parked_thoughts: parkedThoughts,
  })
}
