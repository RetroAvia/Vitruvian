import { describe, expect, it } from "vitest"

import type { HealthMetric, MetricSummary } from "@/features/health/engine/health"
import type { CognitiveDailyLoad, MentalDailyLog } from "@/features/mental/api/mental"
import { MUSCLE_KEYS } from "@/features/training/engine/catalog"
import type { MuscleRecoveryMap } from "@/features/training/engine/muscle-fatigue"

import { computeVitruvianState } from "../vitruvian-state"

const TODAY = "2026-12-30"

function makeMetric(metric: HealthMetric, latest: number | null, avg28: number | null = latest): MetricSummary {
  return {
    metric,
    latest,
    latestDay: latest !== null ? TODAY : null,
    avg7: latest,
    prev7: avg28,
    avg28,
    days7: latest !== null ? 7 : 0,
    series14: [],
  }
}

function makeHealth(opts: { sleepH?: number | null; hrv?: number | null; hrvBase?: number | null; rhr?: number | null; rhrBase?: number | null }) {
  return {
    steps: makeMetric("steps", 9000),
    sleep_min: makeMetric("sleep_min", opts.sleepH ?? null),
    resting_hr: makeMetric("resting_hr", opts.rhr ?? null, opts.rhrBase ?? null),
    active_kcal: makeMetric("active_kcal", 500),
    hrv_ms: makeMetric("hrv_ms", opts.hrv ?? null, opts.hrvBase ?? null),
    weight_kg: makeMetric("weight_kg", 78),
  }
}

function makeRecovery(pct: number, sets = 6): MuscleRecoveryMap {
  return Object.fromEntries(
    MUSCLE_KEYS.map((m) => [
      m,
      {
        muscle: m,
        recoveryPct: pct,
        status: pct >= 80 ? "fresh" : pct >= 55 ? "recovering" : pct >= 30 ? "fatigued" : "overworked",
        recentSets72h: sets,
        recentSets7d: sets,
        lastTrainedDate: TODAY,
        hoursSinceLast: 18,
        estimatedReadyHours: pct < 80 ? 24 : 0,
        recoveryWindowHours: 56,
      },
    ]),
  ) as MuscleRecoveryMap
}

function makeMental(partial: Partial<MentalDailyLog>): MentalDailyLog {
  return {
    user_id: "u1",
    log_date: TODAY,
    mood_score: 4,
    anxiety_score: 1,
    rumination_score: 1,
    mental_clarity: 4,
    energy_score: 5,
    stress_score: 1,
    social_battery: 4,
    caffeine_mg: 180,
    dominant_state: "focused",
    triggers: [],
    gratitude_or_win: null,
    evening_unload: null,
    source_app: "vitruvian",
    created_at: `${TODAY}T08:00:00Z`,
    updated_at: `${TODAY}T08:00:00Z`,
    ...partial,
  }
}

function makeCognitive(partial: Partial<CognitiveDailyLoad>): CognitiveDailyLoad {
  return {
    user_id: "u1",
    day: TODAY,
    study_minutes: 180,
    study_sessions: 3,
    study_target_minutes: 240,
    next_exam_label: null,
    next_exam_days: null,
    exam_pressure_index: 20,
    post_study_state: "calm",
    recovery_day_active: false,
    rumination_events: 0,
    source_app: "vitruvian",
    updated_at: `${TODAY}T18:00:00Z`,
    ...partial,
  }
}

describe("computeVitruvianState", () => {
  it("calcola fascia Picco quando tutti e 5 i pilastri sono ottimi", () => {
    const res = computeVitruvianState({
      today: TODAY,
      health: makeHealth({ sleepH: 8.1, hrv: 72, hrvBase: 64, rhr: 50, rhrBase: 55 }),
      precomputedRecovery: makeRecovery(92),
      mealAdherencePct: 92,
      mentalLogs: [makeMental({ mood_score: 5, energy_score: 5, stress_score: 1, anxiety_score: 1, caffeine_mg: 150 })],
      cognitiveLogs: [makeCognitive({ study_minutes: 180, exam_pressure_index: 20 })],
    })

    expect(res.score).not.toBeNull()
    expect(res.score!).toBeGreaterThanOrEqual(82)
    expect(res.band).toBe("peak")
    expect(res.coverageCount).toBe(5)
    expect(res.confidence).toBe("high")
    expect(res.positiveDrivers.length).toBeGreaterThan(0)
    expect(res.negativeDrivers.length).toBe(0)
  })

  it("esegue re-weighting automatico con dati parziali senza NaN", () => {
    const res = computeVitruvianState({
      today: TODAY,
      health: makeHealth({ sleepH: 7.5 }),
      mentalLogs: [makeMental({ mood_score: 4, stress_score: 2, energy_score: 4, anxiety_score: 2, caffeine_mg: null })],
    })

    expect(res.score).not.toBeNull()
    expect(Number.isFinite(res.score!)).toBe(true)
    expect(res.coverageCount).toBe(2)
    expect(res.confidence).toBe("medium")
    const weightSum = res.pillars.reduce((a, p) => a + p.effectiveWeight, 0)
    expect(weightSum).toBe(100)
  })

  it("rileva fascia Recupero e driver causali negativi in caso di sovraccarico", () => {
    const res = computeVitruvianState({
      today: TODAY,
      health: makeHealth({ sleepH: 5.1, hrv: 42, hrvBase: 62, rhr: 66, rhrBase: 56 }),
      precomputedRecovery: makeRecovery(28, 12),
      mealAdherencePct: 45,
      mentalLogs: [makeMental({ mood_score: 2, energy_score: 2, stress_score: 5, anxiety_score: 4, caffeine_mg: 480 })],
      cognitiveLogs: [makeCognitive({ study_minutes: 480, exam_pressure_index: 90 })],
    })

    expect(res.score).not.toBeNull()
    expect(res.score!).toBeLessThan(48)
    expect(res.band).toBe("recovery")
    expect(res.negativeDrivers.length).toBe(3)
    expect(res.negativeDrivers[0]?.impact).toBeLessThan(0)
  })

  it("gestisce input vuoto degradando in modo pulito e sicuro", () => {
    const res = computeVitruvianState({ today: TODAY })
    expect(res.score).toBeNull()
    expect(res.band).toBeNull()
    expect(res.coverageCount).toBe(0)
    expect(res.confidence).toBe("low")
    expect(res.recommendedAction.href).toBe("/mind")
  })
})
