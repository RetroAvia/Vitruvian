import { summarizeHealth } from "@/features/health/engine/health"
import { computeMindBodyReadiness } from "@/features/mental/engine/readiness"
import { todayISO } from "@/lib/format"
import { pushToOsBridge } from "@/lib/server/bridge-auth"
import { createClient } from "@/lib/supabase/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ ok: false, error: "Non autenticato" }, { status: 401 })

  const today = todayISO()
  const [healthRes, mentalRes, cogRes, periodsRes, workoutsRes] = await Promise.all([
    supabase.from("health_daily").select("*").order("day", { ascending: false }).limit(30),
    supabase.from("mental_daily_logs").select("*").eq("log_date", today).maybeSingle(),
    supabase.from("cognitive_daily_load").select("*").eq("day", today).maybeSingle(),
    supabase.from("calendar_periods").select("kind, label").lte("start_date", today).gte("end_date", today).limit(1),
    supabase.from("workouts").select("workout_date, session_rpe, is_deload").order("workout_date", { ascending: false }).limit(1),
  ])

  const healthDays = healthRes.data ?? []
  const exactTodayHealth = healthDays.find((h) => h.day === today) ?? null
  const todayHealth = exactTodayHealth ?? healthDays[0] ?? null
  const mentalToday = mentalRes.error ? null : mentalRes.data
  const cogToday = cogRes.error ? null : cogRes.data
  const healthSummary = summarizeHealth(healthDays, today)

  const readiness = computeMindBodyReadiness({
    sleepHours7d: healthSummary?.sleep_min?.avg7 ?? null,
    sleepHoursToday: exactTodayHealth?.sleep_min != null ? exactTodayHealth.sleep_min / 60 : null,
    hrv7d: healthSummary?.hrv_ms?.avg7 ?? null,
    hrv28d: healthSummary?.hrv_ms?.avg28 ?? null,
    rhr7d: healthSummary?.resting_hr?.avg7 ?? null,
    rhr28d: healthSummary?.resting_hr?.avg28 ?? null,
    mentalLog: mentalToday,
    cognitiveLoad: cogToday,
  })

  const result = await pushToOsBridge("vitruvian_sync", {
    day: today,
    sleep_total_min: todayHealth?.sleep_min ?? null,
    resting_hr: todayHealth?.resting_hr ?? null,
    steps: todayHealth?.steps ?? null,
    active_calories: todayHealth?.active_kcal ?? null,
    hrv_ms: todayHealth?.hrv_ms ?? null,
    weight_kg: todayHealth?.weight_kg ?? null,
    vitruvian_readiness: readiness.score,
    recommended_study_cap_pct: readiness.recommendedStudyCapPct,
    recommended_training_mode: readiness.recommendedTrainingMode,
    active_period_kind: periodsRes.data?.[0]?.kind ?? null,
    latest_workout_rpe: workoutsRes.data?.[0]?.session_rpe ?? null,
    latest_workout_is_deload: workoutsRes.data?.[0]?.is_deload ?? false,
    mental_log: mentalToday
      ? {
          mood_score: mentalToday.mood_score,
          anxiety_score: mentalToday.anxiety_score,
          rumination_score: mentalToday.rumination_score,
          mental_clarity: mentalToday.mental_clarity,
          energy_score: mentalToday.energy_score,
          stress_score: mentalToday.stress_score,
          caffeine_mg: mentalToday.caffeine_mg,
          dominant_state: mentalToday.dominant_state,
          triggers: mentalToday.triggers,
        }
      : null,
  })

  return Response.json({ ok: true, bridge: result, readiness })
}
