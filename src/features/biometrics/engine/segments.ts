/**
 * Segmentazione per strumento BIA.
 * Due misure BIA sono confrontabili solo se fatte con lo stesso strumento:
 * la serie viene divisa in "segmenti" consecutivi con lo stesso protocollo.
 * Le visite senza BIA restano nel segmento in corso.
 */
import { isNum } from "@/lib/format"
import type { Checkup } from "@/types/domain"

export interface Segment {
  index: number
  protocolId: string | null
  protocolName: string | null
  checkups: Checkup[]
  start: string
  end: string
}

/** true se la visita ha almeno una misura BIA numerica. */
export function hasAnyBia(c: Checkup): boolean {
  return (
    isNum(c.fat_mass_pct) ||
    isNum(c.bmr_kcal) ||
    isNum(c.lean_mass_kg) ||
    isNum(c.total_body_water_pct) ||
    isNum(c.visceral_fat) ||
    isNum(c.muscle_mass_kg) ||
    isNum(c.bone_mass_kg) ||
    isNum(c.phase_angle_deg) ||
    isNum(c.metabolic_age)
  )
}

/** true se sono disponibili massa grassa e massa magra in kg. */
export function hasComposition(c: Checkup): boolean {
  return isNum(c.fat_mass_kg) && isNum(c.ffm_kg)
}

/** @param chronological visite in ordine di data crescente */
export function segmentByProtocol(chronological: Checkup[]): Segment[] {
  const segments: Segment[] = []
  let current: Segment | null = null

  for (const c of chronological) {
    const bia = hasAnyBia(c)
    const currentHasBia = current ? current.checkups.some(hasAnyBia) : false
    const opensNew = current === null || (bia && c.protocol_id !== current.protocolId && currentHasBia)
    if (opensNew || current === null) {
      current = {
        index: segments.length,
        protocolId: bia ? c.protocol_id : null,
        protocolName: bia ? c.protocol_name : null,
        checkups: [c],
        start: c.checkup_date,
        end: c.checkup_date,
      }
      segments.push(current)
    } else {
      if (!currentHasBia && bia) {
        current.protocolId = c.protocol_id
        current.protocolName = c.protocol_name
        current.start = c.checkup_date
      }
      current.checkups.push(c)
      current.end = c.checkup_date
    }
  }
  return segments
}

export function segmentOf(segments: Segment[], checkupId: string): Segment | undefined {
  return segments.find((s) => s.checkups.some((c) => c.id === checkupId))
}

export function sameSegment(segments: Segment[], aId: string, bId: string): boolean {
  const s = segmentOf(segments, aId)
  return Boolean(s && s.checkups.some((c) => c.id === bId))
}
