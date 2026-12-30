/**
 * Range ottimali atletici / longevità affiancati ai range clinici standard.
 * Non sovrascrivono mai i flag ufficiali del laboratorio: servono solo come
 * layer informativo per atleti e prevenzione (interpretazione sempre al medico).
 */
import { isNum } from "@/lib/format"
import type { Sex } from "@/types/domain"

export interface OptimalRangeDef {
  key: string
  pattern: RegExp
  unitHint: string
  low: number | null
  high: number | null
  note: string
  sexSpecific?: (sex: Sex | null) => { low: number | null; high: number | null }
}

export type OptimalStatus = "optimal" | "suboptimal_low" | "suboptimal_high" | "unmapped"

export interface OptimalEval {
  status: OptimalStatus
  low: number | null
  high: number | null
  unitHint: string
  note: string
}

const OPTIMAL_RANGES: OptimalRangeDef[] = [
  {
    key: "vitamin_d",
    pattern: /vit.*d|25[- ]?oh|colecalciferol/i,
    unitHint: "ng/mL",
    low: 40,
    high: 65,
    note: "Target tipico per immunità, osso e funzione muscolare nell'atleta.",
  },
  {
    key: "ferritin",
    pattern: /ferritin/i,
    unitHint: "ng/mL",
    low: 50,
    high: 150,
    note: "Riserva di ferro ottimale per recupero ed energia.",
    sexSpecific: (sex) => (sex === "female" ? { low: 45, high: 120 } : { low: 60, high: 160 }),
  },
  {
    key: "b12",
    pattern: /b12|cobalamin/i,
    unitHint: "pg/mL",
    low: 450,
    high: 900,
    note: "Fascia ottimale per energia cellulare e sistema nervoso.",
  },
  {
    key: "folate",
    pattern: /folat|acido folico|b9/i,
    unitHint: "ng/mL",
    low: 8,
    high: 20,
    note: "Supporta sintesi proteica, emopoiesi e metilazione.",
  },
  {
    key: "hba1c",
    pattern: /hba1c|glicat/i,
    unitHint: "%",
    low: 4.5,
    high: 5.3,
    note: "Sensibilità insulinica e longevità metabolica.",
  },
  {
    key: "glucose",
    pattern: /glicemi|gluco/i,
    unitHint: "mg/dL",
    low: 72,
    high: 90,
    note: "Glicemia a digiuno ottimale.",
  },
  {
    key: "insulin",
    pattern: /insulin/i,
    unitHint: "µU/mL",
    low: 2,
    high: 6,
    note: "Bassa insulina a digiuno indica ottima flessibilità metabolica.",
  },
  {
    key: "hscrp",
    pattern: /crp|pcr|proteina c/i,
    unitHint: "mg/L",
    low: 0,
    high: 1.0,
    note: "Infiammazione sistemica basale molto bassa.",
  },
  {
    key: "apob",
    pattern: /apob|apolipoprotein/i,
    unitHint: "mg/dL",
    low: 0,
    high: 80,
    note: "Target preventivo longevità cardiovascolare.",
  },
  {
    key: "ldl",
    pattern: /\bldl\b/i,
    unitHint: "mg/dL",
    low: 0,
    high: 100,
    note: "Range lipidico preventivo per rischio basso.",
  },
  {
    key: "hdl",
    pattern: /\bhdl\b/i,
    unitHint: "mg/dL",
    low: 50,
    high: 90,
    note: "Fattore protettivo cardiovascolare.",
    sexSpecific: (sex) => (sex === "female" ? { low: 55, high: 95 } : { low: 50, high: 90 }),
  },
  {
    key: "triglycerides",
    pattern: /triglicerid/i,
    unitHint: "mg/dL",
    low: 35,
    high: 80,
    note: "Indicatore chiave di salute metabolica.",
  },
  {
    key: "tsh",
    pattern: /\btsh\b/i,
    unitHint: "µUI/mL",
    low: 0.8,
    high: 2.5,
    note: "Fascia funzionale tiroidea comune negli atleti.",
  },
  {
    key: "magnesium",
    pattern: /magnes/i,
    unitHint: "mg/dL",
    low: 2.0,
    high: 2.5,
    note: "Recupero neuromuscolare e qualità del sonno.",
  },
  {
    key: "zinc",
    pattern: /zinc/i,
    unitHint: "µg/dL",
    low: 80,
    high: 120,
    note: "Supporto immunitario e ormonale.",
  },
]

export function evaluateOptimalRange(input: {
  code: string
  name: string
  value: number | null
  sex?: Sex | null
}): OptimalEval | null {
  const hay = `${input.code} ${input.name}`
  const def = OPTIMAL_RANGES.find((r) => r.pattern.test(hay))
  if (!def) return null
  const bounds = def.sexSpecific ? def.sexSpecific(input.sex ?? null) : { low: def.low, high: def.high }
  if (!isNum(input.value)) {
    return { status: "unmapped", low: bounds.low, high: bounds.high, unitHint: def.unitHint, note: def.note }
  }
  let status: OptimalStatus = "optimal"
  if (isNum(bounds.low) && input.value < bounds.low) status = "suboptimal_low"
  else if (isNum(bounds.high) && input.value > bounds.high) status = "suboptimal_high"
  return { status, low: bounds.low, high: bounds.high, unitHint: def.unitHint, note: def.note }
}

export function formatOptimalRangeLabel(ev: OptimalEval): string {
  if (isNum(ev.low) && isNum(ev.high)) return `${ev.low}–${ev.high} ${ev.unitHint}`
  if (isNum(ev.high)) return `< ${ev.high} ${ev.unitHint}`
  if (isNum(ev.low)) return `> ${ev.low} ${ev.unitHint}`
  return ev.unitHint
}
