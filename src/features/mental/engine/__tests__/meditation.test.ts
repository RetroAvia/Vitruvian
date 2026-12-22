import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
  AUDIO_ASSET_VERSION,
  BREATHING_CLIP_IDS,
  getBreathingClipId,
  getCloseClipId,
  getMeditationClipUrl,
  getMeditationCueClipId,
  getPrepClipId,
  getReentryClipId,
  SHARED_MEDITATION_CLIPS,
} from "@/lib/meditation-audio"

import {
  computeIntervalBellSeconds,
  computePathProgress,
  encodeMeditationNote,
  extractMeditationStats,
  getActiveMeditationStep,
  getMomentRecommendation,
  getRecommendedMomentForHour,
  mapStress10To5,
  MEDITATION_MOMENTS,
  MEDITATION_PATHS,
  MEDITATION_PROGRAMS,
  parseMeditationSession,
  resolveMeditationTimeline,
  SHARED_MEDITATION_TEXTS,
} from "../meditation"
import { REGULATION_PROTOCOLS } from "../protocols"

describe("meditation engine", () => {
  it("ships 12 enriched programs across beginner, intermediate, and advanced levels", () => {
    const beg = MEDITATION_PROGRAMS.filter((p) => p.level === "beginner")
    const mid = MEDITATION_PROGRAMS.filter((p) => p.level === "intermediate")
    const adv = MEDITATION_PROGRAMS.filter((p) => p.level === "advanced")
    expect(beg).toHaveLength(4)
    expect(mid).toHaveLength(4)
    expect(adv).toHaveLength(4)

    for (const p of MEDITATION_PROGRAMS) {
      expect(p.durationsMin.length).toBeGreaterThanOrEqual(3)
      expect(p.cues.length).toBeGreaterThanOrEqual(1)
      expect(p.goalAndBenefit.length).toBeGreaterThan(20)
      expect(p.normalToFeel.length).toBeGreaterThan(20)
      expect(p.commonMistakes.length).toBeGreaterThan(20)
      expect(p.shortDurationMin).toBeLessThanOrEqual(p.fullDurationMin)
      expect(p.momentTags.length).toBeGreaterThanOrEqual(1)

      let prev = -1
      for (const c of p.cues) {
        expect(c.atPct).toBeGreaterThanOrEqual(0)
        expect(c.atPct).toBeLessThan(1)
        expect(c.atPct).toBeGreaterThan(prev)
        prev = c.atPct
        // Nessun comando obbligatorio di chiudere gli occhi in nessuna pratica
        expect(c.guidance.toLowerCase()).not.toMatch(/\bchiudi (dolcemente |subito )?gli occhi\b/)
      }
    }
    for (const [k, v] of Object.entries(SHARED_MEDITATION_TEXTS)) {
      expect(v.text.toLowerCase(), `Shared text ${k} must not force closing eyes`).not.toMatch(
        /\bchiudi (dolcemente |subito )?gli occhi\b/,
      )
    }
  })

  it("applies open-eyes room anchoring, eye-mode closures, and anti-startle beginner pacing", () => {
    const anchor = MEDITATION_PROGRAMS.find((p) => p.id === "breath_anchor")!
    const open8m = resolveMeditationTimeline(anchor, 480, { eyeMode: "open_soft" })
    expect(open8m[0]?.startSec).toBe(0)
    expect(open8m[open8m.length - 1]?.endSec).toBe(480)
    expect(open8m.some((s) => s.clipId === "anchor_room_1")).toBe(true)
    expect(open8m[open8m.length - 1]?.clipId).toBe("close_eyes_open")

    // Nessun salto > 65s senza check-in morbido nelle sessioni principiante
    for (let i = 0; i < open8m.length - 1; i++) {
      const gap = open8m[i + 1]!.startSec - open8m[i]!.startSec
      expect(gap, `Gap too long between step ${i} and ${i + 1}: ${gap}s`).toBeLessThanOrEqual(65)
    }

    const closed5m = resolveMeditationTimeline(anchor, 300, { eyeMode: "closed" })
    expect(closed5m.some((s) => s.clipId === "anchor_room_1")).toBe(false)
    expect(closed5m[closed5m.length - 1]?.clipId).toBe("close_eyes_closed")

    const mid = getActiveMeditationStep(open8m, 200)
    expect(mid.current).not.toBeNull()
    expect(mid.phaseProgress).toBeGreaterThanOrEqual(0)
    expect(mid.phaseProgress).toBeLessThanOrEqual(1)
  })

  it("configures sleep_winddown with gradual volume taper and no end bell", () => {
    const sleep = MEDITATION_PROGRAMS.find((p) => p.id === "sleep_winddown")!
    expect(sleep.disableEndBellByDefault).toBe(true)
    expect(sleep.recommendOpenEyes).toBe(true)

    const timeline = resolveMeditationTimeline(sleep, 600, { eyeMode: "open_soft" })
    const firstVol = timeline[0]!.volumeMultiplier
    const lastVol = timeline[timeline.length - 1]!.volumeMultiplier
    expect(lastVol).toBeLessThan(firstVol)
    expect(lastVol).toBeLessThanOrEqual(0.62)
    // Ultima frase di saluto non fa rientro brusco
    expect(timeline[timeline.length - 1]!.isReentry).toBe(false)
  })

  it("computes interval bells without colliding with start or end", () => {
    expect(computeIntervalBellSeconds(600, "none")).toEqual([])
    expect(computeIntervalBellSeconds(600, "halfway")).toEqual([300])
    expect(computeIntervalBellSeconds(1200, "every_5m")).toEqual([300, 600, 900])
    expect(computeIntervalBellSeconds(1800, "every_10m")).toEqual([600, 1200])
  })

  it("supports 7/14/30 day paths and 5 contextual moment recommendations", () => {
    expect(MEDITATION_PATHS.map((p) => p.id)).toEqual(["7d", "14d", "30d"])
    expect(MEDITATION_MOMENTS.map((m) => m.id)).toEqual([
      "pre_study",
      "post_workout",
      "evening_sleep",
      "after_conflict",
      "pre_exam",
    ])
    expect(getRecommendedMomentForHour(22)).toBe("evening_sleep")
    expect(getRecommendedMomentForHour(18)).toBe("post_workout")
    expect(getRecommendedMomentForHour(9)).toBe("pre_study")
    expect(getMomentRecommendation("evening_sleep", "beginner").program.id).toBe("sleep_winddown")

    const prog = computePathProgress("7d", [])
    expect(prog.completedDays).toBe(0)
    expect(prog.nextDay.day).toBe(1)
  })

  it("round-trips legacy notes AND 1–10 stress/focus/sleep + eyeMode metadata", () => {
    expect(mapStress10To5(1)).toBe(1)
    expect(mapStress10To5(6)).toBe(3)
    expect(mapStress10To5(10)).toBe(5)

    const legacyNote = encodeMeditationNote({ level: "advanced", programId: "vipassana_equanimity", title: "Vipassana" }, "Ottima calma")
    const parsedLegacy = parseMeditationSession({
      protocol: "worry_window",
      duration_sec: 1200,
      anxiety_before: 4,
      anxiety_after: 2,
      notes: legacyNote,
      completed_at: "2026-12-20T08:00:00Z",
    })
    expect(parsedLegacy?.level).toBe("advanced")
    expect(parsedLegacy?.userNote).toBe("Ottima calma")

    const richNote = encodeMeditationNote(
      {
        level: "beginner",
        programId: "sleep_winddown",
        title: "De-attivazione Serale",
        metrics: {
          stressBefore10: 8,
          stressAfter10: 3,
          focusBefore10: 4,
          focusAfter10: 7,
          sleepBefore10: 4,
          sleepAfter10: 8,
          eyeMode: "open_soft",
        },
      },
      "Molto meglio",
    )
    const parsedRich = parseMeditationSession({
      protocol: "meditation_beginner",
      duration_sec: 600,
      anxiety_before: mapStress10To5(8),
      anxiety_after: mapStress10To5(3),
      notes: richNote,
      completed_at: "2026-12-22T22:00:00Z",
    })
    expect(parsedRich?.stressBefore10).toBe(8)
    expect(parsedRich?.stressAfter10).toBe(3)
    expect(parsedRich?.focusBefore10).toBe(4)
    expect(parsedRich?.focusAfter10).toBe(7)
    expect(parsedRich?.sleepBefore10).toBe(4)
    expect(parsedRich?.sleepAfter10).toBe(8)
    expect(parsedRich?.eyeMode).toBe("open_soft")
    expect(parsedRich?.userNote).toBe("Molto meglio")
  })

  it("extracts non-punitive 7d/30d/14d consistency stats and 1–10 impact deltas", () => {
    const stats = extractMeditationStats(
      [
        {
          protocol: "meditation_beginner",
          duration_sec: 600,
          anxiety_before: 4,
          anxiety_after: 2,
          notes: encodeMeditationNote({
            level: "beginner",
            programId: "breath_anchor",
            title: "Ancora del Respiro",
            metrics: { stressBefore10: 8, stressAfter10: 3, focusBefore10: 5, focusAfter10: 8 },
          }),
          completed_at: "2026-12-20T09:00:00Z",
        },
        {
          protocol: "worry_window",
          duration_sec: 900,
          anxiety_before: 5,
          anxiety_after: 2,
          notes: encodeMeditationNote({ level: "intermediate", programId: "nsdr_recovery", title: "NSDR" }),
          completed_at: "2026-12-19T14:00:00Z",
        },
        {
          protocol: "box_breathing",
          duration_sec: 120,
          anxiety_before: 3,
          anxiety_after: 2,
          notes: null,
          completed_at: "2026-12-18T10:00:00Z",
        },
      ],
      "2026-12-20",
    )
    expect(stats.totalSessions).toBe(2)
    expect(stats.totalMinutes).toBe(25)
    expect(stats.streakDays).toBe(2)
    expect(stats.activeDays7d).toBe(2)
    expect(stats.activeDays30d).toBe(2)
    expect(stats.last14Days).toHaveLength(14)
    expect(stats.avgTensionDrop).toBeCloseTo(2.5, 2)
    expect(stats.avgStressDrop10).toBeCloseTo(5, 2)
    expect(stats.avgFocusGain10).toBeCloseTo(3, 2)
  })

  it("maps breathing labels, shared clips, and versioned URLs accurately", () => {
    for (const protocol of REGULATION_PROTOCOLS) {
      for (const phase of protocol.phases) {
        const clipId = getBreathingClipId(phase.label)
        expect(clipId, `Missing breathing clip mapping for phase "${phase.label}"`).not.toBeNull()
        expect(BREATHING_CLIP_IDS).toContain(clipId)
      }
    }
    expect(getPrepClipId("open_soft")).toBe("prep_eyes_open")
    expect(getPrepClipId("closed")).toBe("prep_eyes_closed")
    expect(getCloseClipId("open_soft")).toBe("close_eyes_open")
    expect(getCloseClipId("closed")).toBe("close_eyes_closed")
    expect(SHARED_MEDITATION_CLIPS).toContain(getReentryClipId(1))
    expect(getMeditationCueClipId("breath_anchor", 2)).toBe("breath_anchor_2")
    expect(getMeditationClipUrl("aura", "breath_anchor_2")).toBe(
      `/audio/meditation/aura/breath_anchor_2.mp3?v=${AUDIO_ASSET_VERSION}`,
    )
  })

  it("has all required Aura preserved + breathing + beginner MP3 assets on disk", () => {
    const auraDir = path.resolve(process.cwd(), "public", "audio", "meditation", "aura")
    const required = [
      "voice_preview",
      ...BREATHING_CLIP_IDS,
      ...SHARED_MEDITATION_CLIPS,
      "breath_anchor_0",
      "breath_anchor_1",
      "breath_anchor_2",
      "breath_anchor_3",
      "body_scan_basic_0",
      "body_scan_basic_1",
      "body_scan_basic_2",
      "body_scan_basic_3",
      "body_scan_basic_4",
      "stress_labeling_0",
      "stress_labeling_1",
      "stress_labeling_2",
      "stress_labeling_3",
      "sleep_winddown_0",
      "sleep_winddown_1",
      "sleep_winddown_2",
      "sleep_winddown_3",
      "sleep_winddown_4",
    ]
    for (const clipId of required) {
      const filePath = path.join(auraDir, `${clipId}.mp3`)
      expect(fs.existsSync(filePath), `Missing Aura audio asset: ${filePath}`).toBe(true)
      const stat = fs.statSync(filePath)
      expect(stat.size, `Audio asset too small: ${filePath} (${stat.size}B)`).toBeGreaterThan(1000)
    }
  })

  it("has all 18 Intermediate Aura MP3 assets on disk", () => {
    const auraDir = path.resolve(process.cwd(), "public", "audio", "meditation", "aura")
    const intermediateClips = [
      "samatha_focus_0",
      "samatha_focus_1",
      "samatha_focus_2",
      "samatha_focus_3",
      "nsdr_recovery_0",
      "nsdr_recovery_1",
      "nsdr_recovery_2",
      "nsdr_recovery_3",
      "nsdr_recovery_4",
      "rain_emotions_0",
      "rain_emotions_1",
      "rain_emotions_2",
      "rain_emotions_3",
      "rain_emotions_4",
      "athlete_visualization_0",
      "athlete_visualization_1",
      "athlete_visualization_2",
      "athlete_visualization_3",
    ]
    for (const clipId of intermediateClips) {
      const filePath = path.join(auraDir, `${clipId}.mp3`)
      expect(fs.existsSync(filePath), `Missing Intermediate Aura asset: ${filePath}`).toBe(true)
      expect(fs.statSync(filePath).size).toBeGreaterThan(1000)
    }
  })

  it("simulates complete Beginner sessions end-to-end with anti-startle and eye-mode rules", () => {
    const auraDir = path.resolve(process.cwd(), "public", "audio", "meditation", "aura")
    const scenarios: Array<{ programId: string; durationMin: number; eyeMode: "open_soft" | "closed" }> = [
      { programId: "breath_anchor", durationMin: 5, eyeMode: "open_soft" },
      { programId: "breath_anchor", durationMin: 8, eyeMode: "open_soft" },
      { programId: "breath_anchor", durationMin: 5, eyeMode: "closed" },
      { programId: "body_scan_basic", durationMin: 8, eyeMode: "open_soft" },
      { programId: "stress_labeling", durationMin: 6, eyeMode: "open_soft" },
      { programId: "sleep_winddown", durationMin: 10, eyeMode: "open_soft" },
    ]

    for (const sc of scenarios) {
      const program = MEDITATION_PROGRAMS.find((p) => p.id === sc.programId)!
      expect(program).toBeDefined()

      // 1. Verifica clip di preparazione presente su disco
      const prepClip = getPrepClipId(sc.eyeMode)
      expect(fs.existsSync(path.join(auraDir, `${prepClip}.mp3`))).toBe(true)

      // 2. Costruisci timeline completa
      const totalSec = sc.durationMin * 60
      const timeline = resolveMeditationTimeline(program, totalSec, { eyeMode: sc.eyeMode })
      expect(timeline[0]?.startSec).toBe(0)
      expect(timeline[timeline.length - 1]?.endSec).toBe(totalSec)

      let prevVol = Infinity
      for (let i = 0; i < timeline.length; i++) {
        const step = timeline[i]!
        // Ogni clip della timeline esiste davvero su disco
        const clipPath = path.join(auraDir, `${step.clipId}.mp3`)
        expect(fs.existsSync(clipPath), `Missing clip ${step.clipId} in ${sc.programId}`).toBe(true)

        // Nessun comando obbligatorio di chiudere gli occhi
        expect(step.guidance.toLowerCase()).not.toMatch(/\bchiudi (dolcemente |subito )?gli occhi\b/)

        // Ogni step dopo il primo è o un rientro morbido oppure una chiusura / dissolvenza dolce
        if (i > 0) {
          const isClosureOrFade =
            step.clipId === "close_eyes_open" ||
            step.clipId === "close_eyes_closed" ||
            step.clipId === "sleep_winddown_4"
          expect(step.isReentry || isClosureOrFade).toBe(true)

          // Nessuna pausa lunga improvvisa tra uno step e il successivo nelle sessioni principiante
          // (sleep_winddown usa 66s di finestra che include ~35s di parlato -> ~31s di silenzio calmo)
          const gap = step.startSec - timeline[i - 1]!.startSec
          const maxGap = sc.programId === "sleep_winddown" ? 68 : 65
          expect(gap, `Gap ${gap}s too long in ${sc.programId} (${sc.durationMin}m)`).toBeLessThanOrEqual(maxGap)
        }

        // Sleep winddown deve avere volume strettamente decrescente
        if (sc.programId === "sleep_winddown") {
          expect(step.volumeMultiplier).toBeLessThanOrEqual(prevVol)
          prevVol = step.volumeMultiplier
        }
      }

      if (sc.programId === "sleep_winddown") {
        expect(program.disableEndBellByDefault).toBe(true)
        expect(timeline[timeline.length - 1]?.clipId).toBe("sleep_winddown_4")
      }
    }
  })
})
