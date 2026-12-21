import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
  BREATHING_CLIP_IDS,
  getBreathingClipId,
  getMeditationClipUrl,
  getMeditationCueClipId,
  MEDITATION_VOICES,
} from "@/lib/meditation-audio"

import {
  computeIntervalBellSeconds,
  encodeMeditationNote,
  extractMeditationStats,
  getActiveMeditationStep,
  MEDITATION_PROGRAMS,
  parseMeditationSession,
  resolveMeditationTimeline,
} from "../meditation"
import { REGULATION_PROTOCOLS } from "../protocols"

describe("meditation engine", () => {
  it("ships 12 complete programs across beginner, intermediate, and advanced levels", () => {
    const beg = MEDITATION_PROGRAMS.filter((p) => p.level === "beginner")
    const mid = MEDITATION_PROGRAMS.filter((p) => p.level === "intermediate")
    const adv = MEDITATION_PROGRAMS.filter((p) => p.level === "advanced")
    expect(beg).toHaveLength(4)
    expect(mid).toHaveLength(4)
    expect(adv).toHaveLength(4)

    for (const p of MEDITATION_PROGRAMS) {
      expect(p.durationsMin.length).toBeGreaterThanOrEqual(3)
      expect(p.cues.length).toBeGreaterThanOrEqual(1)
      let prev = -1
      for (const c of p.cues) {
        expect(c.atPct).toBeGreaterThanOrEqual(0)
        expect(c.atPct).toBeLessThan(1)
        expect(c.atPct).toBeGreaterThan(prev)
        prev = c.atPct
      }
    }
  })

  it("resolves timeline steps and active guidance accurately", () => {
    const program = MEDITATION_PROGRAMS.find((p) => p.id === "breath_anchor")!
    const timeline = resolveMeditationTimeline(program, 300)
    expect(timeline[0].startSec).toBe(0)
    expect(timeline[timeline.length - 1].endSec).toBe(300)

    const mid = getActiveMeditationStep(timeline, 150)
    expect(mid.current).not.toBeNull()
    expect(mid.phaseProgress).toBeGreaterThanOrEqual(0)
    expect(mid.phaseProgress).toBeLessThanOrEqual(1)
  })

  it("computes interval bells without colliding with start or end", () => {
    expect(computeIntervalBellSeconds(600, "none")).toEqual([])
    expect(computeIntervalBellSeconds(600, "halfway")).toEqual([300])
    expect(computeIntervalBellSeconds(1200, "every_5m")).toEqual([300, 600, 900])
    expect(computeIntervalBellSeconds(1800, "every_10m")).toEqual([600, 1200])
  })

  it("round-trips meditation metadata for both native and pre-migration fallback rows", () => {
    const note = encodeMeditationNote({ level: "advanced", programId: "vipassana_equanimity", title: "Vipassana" }, "Ottima calma")
    const parsedFallback = parseMeditationSession({
      protocol: "worry_window",
      duration_sec: 1200,
      anxiety_before: 4,
      anxiety_after: 2,
      notes: note,
      completed_at: "2026-12-20T08:00:00Z",
    })
    expect(parsedFallback).not.toBeNull()
    expect(parsedFallback?.level).toBe("advanced")
    expect(parsedFallback?.programId).toBe("vipassana_equanimity")
    expect(parsedFallback?.userNote).toBe("Ottima calma")

    const parsedNative = parseMeditationSession({
      protocol: "meditation_beginner",
      duration_sec: 300,
      anxiety_before: 3,
      anxiety_after: 2,
      notes: null,
      completed_at: "2026-12-19T08:00:00Z",
    })
    expect(parsedNative?.level).toBe("beginner")
  })

  it("extracts meditation stats, streak, and tension drop", () => {
    const stats = extractMeditationStats(
      [
        {
          protocol: "worry_window",
          duration_sec: 600,
          anxiety_before: 4,
          anxiety_after: 2,
          notes: encodeMeditationNote({ level: "beginner", programId: "breath_anchor", title: "Ancora del Respiro" }),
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
    expect(stats.avgTensionDrop).toBeCloseTo(2.5, 2)
  })

  it("maps every breathing phase label and meditation cue to valid audio clip paths", () => {
    for (const protocol of REGULATION_PROTOCOLS) {
      for (const phase of protocol.phases) {
        const clipId = getBreathingClipId(phase.label)
        expect(clipId, `Missing breathing clip mapping for phase "${phase.label}"`).not.toBeNull()
        expect(BREATHING_CLIP_IDS).toContain(clipId)
      }
    }
    expect(getBreathingClipId("Completato")).toBe("breath_done")
    expect(getMeditationCueClipId("breath_anchor", 2)).toBe("breath_anchor_2")
    expect(getMeditationClipUrl("aura", "breath_anchor_2")).toBe("/audio/meditation/aura/breath_anchor_2.mp3")
  })

  it("ships all 66 studio-mastered MP3 clips for every registered meditation voice", () => {
    const guidedCueIds = MEDITATION_PROGRAMS.filter((p) => !p.isSilentTimer).flatMap((p) =>
      p.cues.map((_, idx) => getMeditationCueClipId(p.id, idx)),
    )
    const expectedClipIds = ["prep_intro", "voice_preview", ...BREATHING_CLIP_IDS, ...guidedCueIds]
    expect(expectedClipIds).toHaveLength(66)

    for (const voice of MEDITATION_VOICES) {
      const voiceDir = path.resolve(process.cwd(), "public", "audio", "meditation", voice.id)
      for (const clipId of expectedClipIds) {
        const filePath = path.join(voiceDir, `${clipId}.mp3`)
        expect(fs.existsSync(filePath), `Missing audio asset: ${filePath}`).toBe(true)
        const stat = fs.statSync(filePath)
        expect(stat.size, `Audio asset too small: ${filePath} (${stat.size}B)`).toBeGreaterThan(1000)
      }
    }
  })
})
