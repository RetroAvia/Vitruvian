import { describe, expect, it } from "vitest"

import { parseDecimal } from "@/lib/number"
import type { Checkup, Profile } from "@/types/domain"

import { computeDelta } from "../deltas"
import { forecastGoals } from "../forecast"
import { computeGoals } from "../goals"
import { METRICS } from "../metrics"
import { classifyRecomposition, recompNoise } from "../recomposition"
import { bodyFatBand, ffmiBand, hydrationBand } from "../reference"
import { analyze } from "../report"
import { segmentByProtocol } from "../segments"

let n = 0
function visit(date: string, weight: number, fatPct: number | null, protocol: string | null, extra: Partial<Checkup> = {}): Checkup {
  n += 1
  const fat = fatPct === null ? null : (weight * fatPct) / 100
  return {
    id: `c${n}`,
    user_id: "u",
    visit_number: n,
    checkup_date: date,
    weight_kg: weight,
    fat_mass_pct: fatPct,
    fat_mass_kg: fat,
    ffm_kg: fat === null ? null : weight - fat,
    tbw_kg: fat === null ? null : (weight - fat) * 0.73,
    protocol_id: protocol,
    protocol_name: protocol,
    waist_cm: 80,
    ...extra,
  } as Checkup
}

describe("segmenti", () => {
  it("separa le visite al cambio di strumento", () => {
    const s = segmentByProtocol([visit("2024-01-01", 70, 15, "A"), visit("2024-03-01", 71, 15, "A"), visit("2024-06-01", 72, 14, "B")])
    expect(s).toHaveLength(2)
    expect(s[1]?.protocolId).toBe("B")
  })
})

describe("ricomposizione", () => {
  it("riconosce la ricomposizione", () => {
    const r = classifyRecomposition(visit("2024-01-01", 70, 15, "A"), visit("2024-03-01", 70, 12, "A"))
    expect(r.type).toBe("recomp")
  })
  it("segnala la perdita di massa magra", () => {
    const r = classifyRecomposition(visit("2024-01-01", 70, 15, "A"), visit("2024-03-01", 67, 15.7, "A"))
    expect(r.type).toBe("lean_loss_alert")
  })
  it("non confronta strumenti diversi", () => {
    const r = classifyRecomposition(visit("2024-01-01", 70, 15, "A"), visit("2024-03-01", 70, 12, "B"))
    expect(r.type).toBe("insufficient")
  })
  it("variazioni piccole = stabile", () => {
    const r = classifyRecomposition(visit("2024-01-01", 70, 15, "A"), visit("2024-03-01", 70.2, 15.2, "A"))
    expect(r.type).toBe("stable")
  })
})

describe("delta", () => {
  it("blocca il confronto BIA tra strumenti ma non quello del peso", () => {
    const list = [visit("2024-01-01", 70, 15, "A"), visit("2024-06-01", 72, 14, "B")]
    const segs = segmentByProtocol(list)
    const last = list[1] as Checkup
    expect(computeDelta(list, segs, last, METRICS.fat_pct, "previous").comparable).toBe(false)
    expect(computeDelta(list, segs, last, METRICS.weight, "previous").value).toBeCloseTo(2)
  })
})

describe("report", () => {
  it("produce insight e note", () => {
    const list = [visit("2024-01-01", 70, 15, "A"), visit("2024-03-01", 70, 12, "A"), visit("2024-05-01", 71, 11.5, "A")]
    const r = analyze(list, null, "2024-06-01")
    expect(r.lastRecomp?.type).toBeDefined()
    expect(r.insights.length).toBeGreaterThan(0)
    expect(r.notes).toContain("Note per il controllo")
  })
})

describe("fase 0 hardening & edge cases", () => {
  it("parseDecimal gestisce formati italiani/inglesi e rifiuta input non numerici", () => {
    expect(parseDecimal("75,2")).toBe(75.2)
    expect(parseDecimal("1.850")).toBe(1850)
    expect(parseDecimal("1.850,5")).toBe(1850.5)
    expect(parseDecimal("1,850.5")).toBe(1850.5)
    expect(parseDecimal("")).toBeNull()
    expect(Number.isNaN(parseDecimal("0x10"))).toBe(true)
    expect(Number.isNaN(parseDecimal("1e5"))).toBe(true)
    expect(Number.isNaN(parseDecimal(Infinity))).toBe(true)
  })

  it("reference bands distinguono male, female e unknown con sesso nullo", () => {
    expect(bodyFatBand(15, "male", 30).band).toBe("optimal")
    expect(bodyFatBand(25, "female", 30).band).toBe("optimal")
    expect(bodyFatBand(15, null, 30).band).toBe("unknown")
    expect(ffmiBand(18, null).band).toBe("unknown")
    expect(hydrationBand(52, null).band).toBe("unknown")
  })

  it("computeDelta non marca 'strumento diverso' sulle metriche non-BIA in modalità segment", () => {
    const list = [visit("2024-01-01", 70, 15, "A"), visit("2024-03-01", 72, 14, "B")]
    const segs = segmentByProtocol(list)
    const last = list[1] as Checkup
    const d = computeDelta(list, segs, last, METRICS.weight, "segment")
    expect(d.comparable).toBe(true)
    expect(d.value).toBeCloseTo(2)
  })

  it("recompNoise scala le soglie in base al peso", () => {
    expect(recompNoise(50).fatKg).toBe(0.4)
    expect(recompNoise(90).ffmKg).toBe(0.9)
  })

  it("computeGoals e forecastGoals gestiscono start === target e too_fast_gain vs too_fast", () => {
    const list = [
      visit("2024-01-01", 60, 18, "A"),
      visit("2024-02-15", 63, 18.5, "A"),
      visit("2024-04-01", 66, 19, "A"),
    ]
    const profile = {
      id: "u",
      sex: "male",
      height_cm: 175,
      target_weight_kg: 68,
      goals_start_date: "2024-01-01",
    } as Profile
    const g = computeGoals(profile, list)
    expect(g[0]?.start).toBe(60)
    const f = forecastGoals(analyze(list, profile, "2024-04-05"), profile, "2024-04-05")
    expect(f[0]?.pace).toBe("too_fast_gain")

    const exact = computeGoals({ ...profile, target_weight_kg: 66, goals_start_date: "2024-04-01" } as Profile, list)
    expect(exact[0]?.achieved).toBe(true)
    expect(exact[0]?.progress).toBe(1)
  })
})
