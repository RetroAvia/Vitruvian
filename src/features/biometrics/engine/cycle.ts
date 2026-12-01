/**
 * Analisi opzionale del ciclo mestruale per i profili femminili:
 * stima la fase corrente e segnala la finestra fisiologica di ritenzione idrica
 * (fase luteale tardiva e mestruale) così il motore biometrico e il Coach AI
 * non interpretano +0,5–2 kg temporanei come stallo o aumento di grasso.
 */
import { daysBetween } from "@/lib/format"

export type CyclePhaseKind = "menstrual" | "follicular" | "ovulatory" | "luteal"

export interface CyclePhaseInfo {
  dayOfCycle: number
  cycleLength: number
  phase: CyclePhaseKind
  label: string
  retentionExpected: boolean
  guidance: string
}

export function analyzeCyclePhase(opts: {
  enabled?: boolean | null
  lastStart?: string | null
  lengthDays?: number | null
  today: string
}): CyclePhaseInfo | null {
  if (!opts.enabled || !opts.lastStart) return null
  const diff = daysBetween(opts.lastStart, opts.today)
  if (!Number.isFinite(diff) || diff < 0) return null

  const cycleLength = Math.max(21, Math.min(45, Math.round(opts.lengthDays || 28)))
  const dayOfCycle = (diff % cycleLength) + 1
  const ovulationDay = Math.max(10, cycleLength - 14)

  if (dayOfCycle <= 5) {
    return {
      dayOfCycle,
      cycleLength,
      phase: "menstrual",
      label: `Fase mestruale (giorno ${dayOfCycle}/${cycleLength})`,
      retentionExpected: true,
      guidance: "Possibile ritenzione idrica fisiologica (+0,5–1,5 kg) ed energia leggermente ridotta: privilegia tecnica, recupero e idratazione.",
    }
  }

  if (dayOfCycle < ovulationDay - 1) {
    return {
      dayOfCycle,
      cycleLength,
      phase: "follicular",
      label: `Fase follicolare (giorno ${dayOfCycle}/${cycleLength})`,
      retentionExpected: false,
      guidance: "Finestra favorevole per forza, sensibilità insulinica e progressioni di carico.",
    }
  }

  if (dayOfCycle <= ovulationDay + 1) {
    return {
      dayOfCycle,
      cycleLength,
      phase: "ovulatory",
      label: `Finestra ovulatoria (giorno ${dayOfCycle}/${cycleLength})`,
      retentionExpected: false,
      guidance: "Picco di spinta e performance: cura il riscaldamento articolare e mantieni i carichi target.",
    }
  }

  const retentionExpected = dayOfCycle >= cycleLength - 6
  return {
    dayOfCycle,
    cycleLength,
    phase: "luteal",
    label: `Fase luteale (giorno ${dayOfCycle}/${cycleLength})`,
    retentionExpected,
    guidance: retentionExpected
      ? "Fase premestruale: il peso sulla bilancia può salire di 0,5–2 kg per ritenzione naturale e la fatica percepita (RPE) può sembrare più alta. Non è aumento di grasso."
      : "Seconda metà del ciclo: gestisci la fatica con recuperi regolari senza forzare oltre il programma.",
  }
}
