import { describe, expect, it } from "vitest"

import {
  analyzeDreamPatterns,
  autoTitleFromDream,
  buildDreamAiPrompt,
  buildDreamContext,
  collectCustomTags,
  type DreamEntry,
  evaluateDreamSoftAlert,
  extractActionSuggestions,
  isHighTensionDream,
  summarizeDreamStudioKpis,
} from "../dreams"

function makeDream(overrides: Partial<DreamEntry> = {}): DreamEntry {
  return {
    id: overrides.id ?? "d-1",
    user_id: "u-1",
    dream_date: overrides.dream_date ?? "2026-12-30",
    recorded_at: overrides.recorded_at ?? "2026-12-30T07:15:00.000Z",
    title: overrides.title ?? null,
    content: overrides.content ?? "Ero in aula prima di un esame e non trovavo i miei appunti sul tavolo.",
    waking_emotion: overrides.waking_emotion ?? "ansia",
    emotion_intensity: overrides.emotion_intensity ?? 4,
    is_lucid: overrides.is_lucid ?? false,
    has_multiple_awakenings: overrides.has_multiple_awakenings ?? false,
    is_nightmare: overrides.is_nightmare ?? false,
    is_recurring: overrides.is_recurring ?? false,
    tags: overrides.tags ?? ["Università", "Controllo"],
    ai_analysis: overrides.ai_analysis ?? null,
    action_items: overrides.action_items ?? [],
    linked_thought_id: overrides.linked_thought_id ?? null,
    created_at: "2026-12-30T07:15:00.000Z",
    updated_at: "2026-12-30T07:15:00.000Z",
  }
}

describe("dreams engine", () => {
  it("autoTitleFromDream extracts a concise title from opening words", () => {
    expect(autoTitleFromDream("   correvo in un corridoio infinito con porte chiuse ovunque. Poi mi sono svegliato.")).toBe(
      "Correvo in un corridoio infinito con porte…",
    )
    expect(autoTitleFromDream("")).toBe("Sogno senza titolo")
  })

  it("collectCustomTags deduplicates preset tags case-insensitively and sorts by frequency", () => {
    const custom = collectCustomTags([
      makeDream({ tags: ["università", "Mare", "Treno"] }),
      makeDream({ id: "d-2", tags: ["mare", "Famiglia", "Volo"] }),
    ])
    expect(custom).toEqual(["Mare", "Treno", "Volo"])
  })

  it("isHighTensionDream flags nightmares, multiple awakenings, and intense tense emotions", () => {
    expect(isHighTensionDream(makeDream({ waking_emotion: "calma", emotion_intensity: 2, is_nightmare: false }))).toBe(false)
    expect(isHighTensionDream(makeDream({ waking_emotion: "calma", emotion_intensity: 1, has_multiple_awakenings: true }))).toBe(true)
    expect(isHighTensionDream(makeDream({ waking_emotion: "ansia", emotion_intensity: 3 }))).toBe(false)
    expect(isHighTensionDream(makeDream({ waking_emotion: "ansia", emotion_intensity: 4 }))).toBe(true)
  })

  it("buildDreamContext joins sleep/HRV, today & previous evening check-in, and recurring tags", () => {
    const dream = makeDream({ id: "d-main", dream_date: "2026-12-30", tags: ["Università"] })
    const ctx = buildDreamContext(dream, {
      healthDays: [{ day: "2026-12-30", sleep_min: 390, steps: 6000, hrv_ms: 48, resting_hr: 58 }],
      mentalLogs: [
        { log_date: "2026-12-30", mood_score: 3, mental_clarity: 3, anxiety_score: 4, rumination_score: 4, energy_score: 3, stress_score: 4, caffeine_mg: 180 },
        { log_date: "2026-12-29", mood_score: 3, mental_clarity: 2, anxiety_score: 4, rumination_score: 5, energy_score: 2, stress_score: 5, caffeine_mg: 220 },
      ],
      recentDreams: [
        dream,
        makeDream({ id: "d-old-1", dream_date: "2026-12-20", tags: ["Controllo", "Università"] }),
        makeDream({ id: "d-old-2", dream_date: "2026-12-10", tags: ["Controllo", "Famiglia"] }),
        makeDream({ id: "d-old-3", dream_date: "2026-12-05", tags: ["Controllo"] }),
        makeDream({ id: "d-old-4", dream_date: "2026-12-01", tags: ["Università"] }),
      ],
    })

    expect(ctx.sleepHours).toBe(6.5)
    expect(ctx.hrvMs).toBe(48)
    expect(ctx.restingHr).toBe(58)
    expect(ctx.dayCheckin?.anxiety).toBe(4)
    expect(ctx.prevEveningCheckin?.rumination).toBe(5)
    expect(ctx.recurringTags).toEqual(["Controllo", "Università"])
  })

  it("buildDreamAiPrompt includes dream text, flags, context, and 3 explicit requests", () => {
    const dream = makeDream({ has_multiple_awakenings: true, is_recurring: true })
    const ctx = buildDreamContext(dream, {
      healthDays: [{ day: "2026-12-30", sleep_min: 360, steps: 5000, hrv_ms: 42, resting_hr: 60 }],
      mentalLogs: [],
      recentDreams: [],
    })
    const prompt = buildDreamAiPrompt(dream, ctx)

    expect(prompt).toContain("non trovavo i miei appunti")
    expect(prompt).toContain("Risvegli multipli")
    expect(prompt).toContain("Ricorrente")
    expect(prompt).toContain("Sonno 6.0 h")
    expect(prompt).toContain("HRV 42 ms")
    expect(prompt).toContain("Interpretazione approfondita")
    expect(prompt).toContain("Collegamento con il momento attuale")
    expect(prompt).toContain("Azioni pratiche")
  })

  it("extractActionSuggestions pulls practical bullets preferentially from action section", () => {
    const aiText = `
1. **Interpretazione approfondita**
- Il corridoio rappresenta il senso di urgenza.

3. **Azioni pratiche**
- Scrivi 1 sola priorità per domani sera prima delle 22:00.
- Fai 5 cicli di sospiro fisiologico al risveglio.
- Parla con un collega per dividere il carico.
`
    expect(extractActionSuggestions(aiText)).toEqual([
      "Scrivi 1 sola priorità per domani sera prima delle 22:00.",
      "Fai 5 cicli di sospiro fisiologico al risveglio.",
      "Parla con un collega per dividere il carico.",
    ])
  })

  it("analyzeDreamPatterns compares calm vs agitated sleep and stress correlation", () => {
    const dreams = [
      makeDream({ id: "1", dream_date: "2026-12-28", waking_emotion: "ansia", emotion_intensity: 4, tags: ["Università"] }),
      makeDream({ id: "2", dream_date: "2026-12-29", waking_emotion: "tensione", emotion_intensity: 5, tags: ["Università", "Controllo"] }),
      makeDream({ id: "3", dream_date: "2026-12-30", waking_emotion: "calma", emotion_intensity: 2, tags: ["Famiglia"] }),
    ]
    const mentalLogs = [
      { log_date: "2026-12-28", mood_score: 2, mental_clarity: 2, anxiety_score: 4, rumination_score: 5, energy_score: 2, stress_score: 4, caffeine_mg: 200 },
      { log_date: "2026-12-29", mood_score: 2, mental_clarity: 2, anxiety_score: 4, rumination_score: 4, energy_score: 2, stress_score: 5, caffeine_mg: 180 },
    ]
    const healthDays = [
      { day: "2026-12-28", sleep_min: 360, steps: 5000, hrv_ms: 40 },
      { day: "2026-12-29", sleep_min: 390, steps: 5200, hrv_ms: 42 },
      { day: "2026-12-30", sleep_min: 480, steps: 8000, hrv_ms: 60 },
    ]

    const p = analyzeDreamPatterns(dreams, mentalLogs, healthDays)
    expect(p.topTags[0]).toEqual({ tag: "Università", count: 2 })
    expect(p.agitatedCount).toBe(2)
    expect(p.calmCount).toBe(1)
    expect(p.avgSleepAgitated).toBe(6.3)
    expect(p.avgSleepCalm).toBe(8)
    expect(p.highStressAgitatedPct).toBe(100)
    expect(p.insights.length).toBeGreaterThanOrEqual(2)
  })

  it("evaluateDreamSoftAlert counts distinct nights in last 3 days only", () => {
    // Two dreams on the SAME night -> still only 1 night -> no alert
    const sameNight = [
      makeDream({ id: "a", dream_date: "2026-12-30", is_nightmare: true }),
      makeDream({ id: "b", dream_date: "2026-12-30", waking_emotion: "ansia", emotion_intensity: 5 }),
    ]
    expect(evaluateDreamSoftAlert(sameNight, "2026-12-30")).toBeNull()

    // Two distinct nights in last 3 days -> alert active
    const twoNights = [
      makeDream({ id: "a", dream_date: "2026-12-30", is_nightmare: true }),
      makeDream({ id: "b", dream_date: "2026-12-28", has_multiple_awakenings: true }),
    ]
    const alert = evaluateDreamSoftAlert(twoNights, "2026-12-30")
    expect(alert?.active).toBe(true)
    expect(alert?.recentTenseNights).toBe(2)

    // Older night outside 3-day window -> no alert
    const spreadOut = [
      makeDream({ id: "a", dream_date: "2026-12-30", is_nightmare: true }),
      makeDream({ id: "b", dream_date: "2026-12-26", is_nightmare: true }),
    ]
    expect(evaluateDreamSoftAlert(spreadOut, "2026-12-30")).toBeNull()
  })

  it("buildDreamAiPrompt omits biometric lines when includeBiometrics is false while keeping recurring tags", () => {
    const dream = makeDream({ id: "d-main", dream_date: "2026-12-30", tags: ["Università"] })
    const ctx = buildDreamContext(dream, {
      healthDays: [{ day: "2026-12-30", sleep_min: 360, steps: 5000, hrv_ms: 42, resting_hr: 60 }],
      mentalLogs: [
        { log_date: "2026-12-30", mood_score: 3, mental_clarity: 3, anxiety_score: 4, rumination_score: 4, energy_score: 3, stress_score: 4, caffeine_mg: 180 },
      ],
      recentDreams: [
        dream,
        makeDream({ id: "d-2", dream_date: "2026-12-25", tags: ["Controllo"] }),
      ],
    })
    const prompt = buildDreamAiPrompt(dream, ctx, { includeBiometrics: false })

    expect(prompt).toContain("non trovavo i miei appunti")
    expect(prompt).toContain("Dati biometrici esclusi su scelta dell'utente")
    expect(prompt).toContain("Tag ricorrenti nei sogni degli ultimi 30 giorni: Controllo")
    expect(prompt).not.toContain("Sonno 6.0 h")
    expect(prompt).not.toContain("HRV 42 ms")
    expect(prompt).not.toContain("Check-in mentale del giorno")
  })

  it("summarizeDreamStudioKpis returns accurate empty and populated metrics", () => {
    expect(summarizeDreamStudioKpis([], "2026-12-30")).toEqual({
      total: 0,
      last14Days: 0,
      pendingAiCount: 0,
      agitatedSharePct: null,
      topTag: null,
    })

    const dreams = [
      makeDream({ id: "1", dream_date: "2026-12-30", waking_emotion: "ansia", emotion_intensity: 4, tags: ["Controllo", "Università"], ai_analysis: null }),
      makeDream({ id: "2", dream_date: "2026-12-20", waking_emotion: "calma", emotion_intensity: 2, tags: ["controllo"], ai_analysis: "Analisi salvata" }),
      makeDream({ id: "3", dream_date: "2026-12-01", waking_emotion: "calma", emotion_intensity: 2, tags: ["Famiglia"], ai_analysis: "   " }),
    ]

    expect(summarizeDreamStudioKpis(dreams, "2026-12-30")).toEqual({
      total: 3,
      last14Days: 2,
      pendingAiCount: 2,
      agitatedSharePct: 33,
      topTag: "Controllo",
    })
  })
})
