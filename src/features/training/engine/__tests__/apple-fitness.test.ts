import { describe, expect, it } from "vitest"

import type { WorkoutSummary } from "../../types"
import {
  APPLE_ACTIVITY_LABELS,
  buildAppleFitnessFromSummary,
  buildAppleFitnessShortcutUrl,
  buildTestAppleFitnessShortcutUrl,
  estimateActiveKcal,
  formatLocalShortcutDate,
  inferActivityType,
} from "../apple-fitness"

describe("Apple Fitness sync helper", () => {
  it("deduce correttamente forza vs cardio dagli esercizi e usa etichetta italiana corretta", () => {
    expect(
      inferActivityType([{ code: "bench_press", name: "Panca piana", sets: [{ type: "normal" }] }], "Push A"),
    ).toBe("traditional_strength_training")
    expect(
      inferActivityType([{ code: "running", name: "Corsa", sets: [{ duration_min: 30 }] }], "Cardio"),
    ).toBe("running")
    expect(
      inferActivityType([{ code: "cycling", name: "Bici", sets: [{ duration_min: 45 }] }], "Giro"),
    ).toBe("cycling")
    expect(APPLE_ACTIVITY_LABELS.functional_strength_training).toBe("Allenamento funzionale della forza")
  })

  it("stima le calorie attive in funzione di durata, peso e RPE", () => {
    const low = estimateActiveKcal({ durationMin: 60, weightKg: 75, sessionRpe: 6, activityType: "traditional_strength_training" })
    const high = estimateActiveKcal({ durationMin: 60, weightKg: 75, sessionRpe: 9, activityType: "traditional_strength_training" })
    expect(low).toBeGreaterThan(250)
    expect(high!).toBeGreaterThan(low!)
  })

  it("formatta la data locale per Comandi Rapidi iOS (YYYY-MM-DD HH:mm)", () => {
    const formatted = formatLocalShortcutDate(new Date(2026, 9, 15, 18, 5))
    expect(formatted).toBe("2026-10-15 18:05")
  })

  it("costruisce deep-link URL Comandi Rapidi valido con campo date incluso", () => {
    const url = buildAppleFitnessShortcutUrl({
      id: "11111111-1111-1111-1111-111111111111",
      title: "Push A",
      startedAt: "2026-10-15T17:00:00.000Z",
      endedAt: "2026-10-15T18:00:00.000Z",
      durationMin: 60,
      activityType: "traditional_strength_training",
      appleActivity: "Allenamento della forza tradizionale",
      activeKcal: 390,
    })
    expect(url.startsWith("shortcuts://run-shortcut?name=Vitruvian%20Fitness&input=text&text=")).toBe(true)
    const encodedJson = url.split("&text=")[1]!
    const parsed = JSON.parse(decodeURIComponent(encodedJson)) as { date?: string; durationMin?: number; activeKcal?: number }
    expect(parsed.date).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)
    expect(parsed.durationMin).toBe(60)
    expect(parsed.activeKcal).toBe(390)
  })

  it("genera URL di prova valido e payload da WorkoutSummary storico", () => {
    const testUrl = buildTestAppleFitnessShortcutUrl()
    expect(testUrl.startsWith("shortcuts://run-shortcut?name=Vitruvian%20Fitness&input=text&text=")).toBe(true)
    const testPayload = JSON.parse(decodeURIComponent(testUrl.split("&text=")[1]!)) as { title: string; durationMin: number; activeKcal: number }
    expect(testPayload.title).toBe("Test Vitruvian")
    expect(testPayload.durationMin).toBe(1)
    expect(testPayload.activeKcal).toBe(10)

    const summary = {
      id: "22222222-2222-4222-8222-222222222222",
      user_id: "u",
      workout_date: "2026-11-02",
      plan_day_id: null,
      plan_id: null,
      title: "Upper A",
      duration_min: 55,
      session_rpe: 8,
      notes: null,
      source: "manual",
      total_sets: 16,
      total_volume: 4200,
      summary: [{ c: "bench_press", n: "Panca piana", sets: 4 }],
      started_at: "2026-11-02T17:10:00.000Z",
      ended_at: "2026-11-02T18:05:00.000Z",
      activity_type: "traditional_strength_training",
      est_active_kcal: null,
      apple_health_synced_at: null,
      created_at: "",
      updated_at: "",
    } satisfies WorkoutSummary
    const built = buildAppleFitnessFromSummary(summary, 76)
    expect(built.durationMin).toBe(55)
    expect(built.activityType).toBe("traditional_strength_training")
    expect(built.activeKcal).toBeGreaterThan(250)
    expect(built.date).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)
  })
})
