import { describe, expect, it } from "vitest"

import { buildAppleFitnessShortcutUrl, estimateActiveKcal, inferActivityType } from "../apple-fitness"

describe("Apple Fitness sync helper", () => {
  it("deduce correttamente forza vs cardio dagli esercizi", () => {
    expect(
      inferActivityType([{ code: "bench_press", name: "Panca piana", sets: [{ type: "normal" }] }], "Push A"),
    ).toBe("traditional_strength_training")
    expect(
      inferActivityType([{ code: "running", name: "Corsa", sets: [{ duration_min: 30 }] }], "Cardio"),
    ).toBe("running")
    expect(
      inferActivityType([{ code: "cycling", name: "Bici", sets: [{ duration_min: 45 }] }], "Giro"),
    ).toBe("cycling")
  })

  it("stima le calorie attive in funzione di durata, peso e RPE", () => {
    const low = estimateActiveKcal({ durationMin: 60, weightKg: 75, sessionRpe: 6, activityType: "traditional_strength_training" })
    const high = estimateActiveKcal({ durationMin: 60, weightKg: 75, sessionRpe: 9, activityType: "traditional_strength_training" })
    expect(low).toBeGreaterThan(250)
    expect(high!).toBeGreaterThan(low!)
  })

  it("costruisce deep-link URL Comandi Rapidi valido", () => {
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
  })
})
