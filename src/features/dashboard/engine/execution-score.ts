/**
 * Execution Score (0-100) + Azione #1 della Settimana:
 * valuta l'esecuzione settimanale pesando DINAMICAMENTE solo i moduli realmente
 * attivi per l'utente (Allenamento, Nutrizione, Sonno, Skincare/Integratori, Check-in).
 * Chi non usa un modulo (es. niente Apple Salute o niente skincare) non viene penalizzato.
 */
import { daysBetween, shiftISO } from "@/lib/format"
import type { HealthDay } from "@/features/health/engine/health"
import type {
  SkincareLog,
  SkincareProduct,
  SkincareRoutine,
  Supplement,
  SupplementLog,
  WellbeingCheckin,
} from "@/types/domain"

export type PillarId = "training" | "nutrition" | "sleep" | "care" | "checkin"

export interface ExecutionPillar {
  id: PillarId
  label: string
  score: number // 0-100
  weight: number
  detail: string
  href: string
}

export interface ExecutionAction {
  title: string
  detail: string
  href: string
  cta: string
}

export interface ExecutionScoreResult {
  score: number | null
  activePillars: ExecutionPillar[]
  topAction: ExecutionAction
}

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(n)))

export interface ExecutionScoreInput {
  today: string
  /** Allenamento ultimi 7 giorni + giorni programmati in scheda */
  workouts7d: number
  hasTrainingPlan: boolean
  plannedDaysPerWeek: number
  workouts14d: number
  isDeloadWeek?: boolean
  isTrainingPaused?: boolean
  pausedPeriodLabel?: string | null
  /** Nutrizione */
  hasDietPlan: boolean
  nutritionAdherence7dPct: number | null // 0-100 o null se non tracciata
  /** Sonno/Recupero */
  healthDays: HealthDay[]
  /** Skincare & Integratori */
  skincareProducts: SkincareProduct[]
  skincareRoutines: SkincareRoutine[]
  skincareLogs: SkincareLog[]
  supplements: Supplement[]
  supplementLogs: SupplementLog[]
  /** Check-in */
  checkins: WellbeingCheckin[]
  checkinCadenceDays: number
  hasAnyCheckup: boolean
}

export function computeExecutionScore(input: ExecutionScoreInput): ExecutionScoreResult {
  const from7 = shiftISO(input.today, -6)
  const pillars: ExecutionPillar[] = []

  // 1. Allenamento (attivo se scheda attiva o >=1 sessione negli ultimi 14g)
  if (input.hasTrainingPlan || input.workouts14d > 0) {
    const baseTarget = Math.max(2, Math.min(6, input.plannedDaysPerWeek || 3))
    const target = input.isDeloadWeek ? Math.max(1, Math.ceil(baseTarget * 0.5)) : baseTarget
    const rawPct = clamp((input.workouts7d / target) * 100)
    const pct = input.isDeloadWeek
      ? (input.workouts7d >= 1 ? Math.max(85, rawPct) : 85)
      : input.isTrainingPaused
        ? (input.workouts7d >= 1 ? 100 : 85)
        : rawPct
    pillars.push({
      id: "training",
      label: "Allenamento",
      score: pct,
      weight: 30,
      detail: input.isDeloadWeek
        ? `Settimana di scarico · ${input.workouts7d} sessioni (progressi protetti)`
        : input.isTrainingPaused
          ? `${input.pausedPeriodLabel ?? "Pausa attiva"} · streak protetta`
          : `${input.workouts7d}/${target} sessioni questa settimana`,
      href: "/training",
    })
  }

  // 2. Nutrizione (attiva se piano alimentare attivo o tracciamento pasti negli ultimi 7g)
  if (input.hasDietPlan || input.nutritionAdherence7dPct !== null) {
    const pct = clamp(input.nutritionAdherence7dPct ?? 0)
    pillars.push({
      id: "nutrition",
      label: "Nutrizione",
      score: pct,
      weight: 28,
      detail:
        input.nutritionAdherence7dPct !== null
          ? `Aderenza ${pct}% negli ultimi 7 giorni`
          : "Segna i pasti di oggi per tracciare l'aderenza",
      href: "/nutrition",
    })
  }

  // 3. Sonno & Recupero (attivo se ci sono dati sleep_min negli ultimi 14g)
  const sleepDays7 = input.healthDays.filter(
    (d) => d.day >= from7 && d.day <= input.today && typeof d.sleep_min === "number" && d.sleep_min > 0,
  )
  const sleepDays14 = input.healthDays.filter(
    (d) => typeof d.sleep_min === "number" && d.sleep_min > 0 && daysBetween(d.day, input.today) <= 13,
  )
  if (sleepDays14.length > 0) {
    const sample = sleepDays7.length > 0 ? sleepDays7 : sleepDays14
    const avgMin = sample.reduce((s, d) => s + (d.sleep_min ?? 0), 0) / sample.length
    const avgH = avgMin / 60
    // 7.5h = 100%, 6.5h = 75%, <=5h = 25%
    const pct = clamp(avgH >= 7.5 ? 100 : avgH >= 6.5 ? 75 + (avgH - 6.5) * 25 : Math.max(20, (avgH / 6.5) * 75))
    pillars.push({
      id: "sleep",
      label: "Sonno & Recupero",
      score: pct,
      weight: 20,
      detail: `Media ${avgH.toFixed(1)} h/notte`,
      href: "/advice",
    })
  }

  // 4. Skincare & Integratori (attivo se routine/prodotti skincare attivi o integratori attivi)
  const hasSkin = input.skincareProducts.some((p) => p.is_active) || input.skincareRoutines.some((r) => r.is_active)
  const activeScheduledSups = input.supplements.filter((s) => s.is_active && (s.frequency === "daily" || s.frequency === "cycle"))
  const activePeriodicSups = input.supplements.filter((s) => s.is_active && (s.frequency === "training_days" || s.frequency === "weekly"))
  if (hasSkin || activeScheduledSups.length > 0 || activePeriodicSups.length > 0) {
    const parts: number[] = []
    if (hasSkin) {
      const logs7 = input.skincareLogs.filter((l) => l.log_date >= from7 && l.log_date <= input.today)
      const skinScore =
        logs7.length === 0
          ? 0
          : (logs7.reduce((s, l) => s + (l.am_done ? 0.5 : 0) + (l.pm_done ? 0.5 : 0), 0) / 7) * 100
      parts.push(skinScore)
    }
    if (activeScheduledSups.length > 0) {
      const schedIds = new Set(activeScheduledSups.map((s) => s.id))
      const logs7 = input.supplementLogs.filter(
        (l) => l.log_date >= from7 && l.log_date <= input.today && l.taken && schedIds.has(l.supplement_id),
      )
      const target = activeScheduledSups.length * 7
      parts.push(Math.min(100, (logs7.length / Math.max(1, target)) * 100))
    } else if (activePeriodicSups.length > 0) {
      const periodicIds = new Set(activePeriodicSups.map((s) => s.id))
      const logs7 = input.supplementLogs.filter(
        (l) => l.log_date >= from7 && l.log_date <= input.today && l.taken && periodicIds.has(l.supplement_id),
      )
      const target = activePeriodicSups.reduce((sum, s) => sum + (s.days_per_week ?? (s.frequency === "weekly" ? 1 : 3)), 0)
      parts.push(Math.min(100, (logs7.length / Math.max(1, target)) * 100))
    }
    const pct = clamp(parts.reduce((a, b) => a + b, 0) / parts.length)
    const hasSups = activeScheduledSups.length > 0 || activePeriodicSups.length > 0
    pillars.push({
      id: "care",
      label: hasSkin && hasSups ? "Cura & Integratori" : hasSkin ? "Skincare" : "Integratori",
      score: pct,
      weight: 12,
      detail: `${pct}% aderenza ultimi 7 giorni`,
      href: hasSkin ? "/skincare" : "/supplements",
    })
  }

  // 5. Check-in (attivo se ha già fatto almeno un check-in o almeno una visita)
  const latestCheckin = input.checkins[0] ?? null
  if (latestCheckin || input.hasAnyCheckup) {
    const cadence = Math.max(7, input.checkinCadenceDays || 14)
    const daysSince = latestCheckin ? Math.max(0, daysBetween(latestCheckin.checkin_date, input.today)) : cadence + 7
    const pct =
      daysSince <= cadence
        ? 100
        : clamp(100 - ((daysSince - cadence) / cadence) * 70, 20, 100)
    pillars.push({
      id: "checkin",
      label: "Check-in",
      score: pct,
      weight: 10,
      detail: latestCheckin ? `Ultimo ${daysSince} giorni fa` : "Primo check-in rapido da fare",
      href: "/checkin",
    })
  }

  if (pillars.length === 0) {
    return {
      score: null,
      activePillars: [],
      topAction: {
        title: "Imposta il tuo punto di partenza",
        detail: "Genera una dieta o scheda con il Coach AI oppure registra la tua prima visita o peso.",
        href: "/coach",
        cta: "Apri Coach AI",
      },
    }
  }

  const totalW = pillars.reduce((s, p) => s + p.weight, 0)
  const score = Math.round(pillars.reduce((s, p) => s + p.score * p.weight, 0) / totalW)

  // Sceglie l'azione #1 della settimana dal pilastro più debole (o mancante più critico)
  const weakest = [...pillars].sort((a, b) => a.score - b.score)[0]!
  let topAction: ExecutionAction
  if (!input.hasTrainingPlan && input.workouts14d === 0) {
    topAction = {
      title: "Carica o crea la tua scheda",
      detail: "Importa la scheda o usa il Coach AI per avere progressioni e carichi pronti in palestra.",
      href: "/training",
      cta: "Vai ad Allenamento",
    }
  } else if (weakest.score >= 85) {
    topAction = {
      title: "Settimana eccellente: mantieni il passo",
      detail: "Tutti i pilastri attivi sono oltre l'85%. Registra con costanza e preparati al prossimo check.",
      href: "/checkin",
      cta: "Fai un check-in",
    }
  } else {
    const copy: Record<PillarId, ExecutionAction> = {
      training: {
        title: "Completa le sessioni settimanali",
        detail: weakest.detail,
        href: "/training",
        cta: "Apri Allenamento",
      },
      nutrition: {
        title: "Rafforza la costanza nutrizionale",
        detail: weakest.detail,
        href: "/nutrition",
        cta: "Segna i pasti",
      },
      sleep: {
        title: "Recupera ore di sonno",
        detail: `${weakest.detail}: puntare a 7,5–8 h accelera forza e ricomposizione.`,
        href: "/advice",
        cta: "Vedi consigli",
      },
      care: {
        title: "Completa routine e integratori",
        detail: weakest.detail,
        href: weakest.href,
        cta: "Apri checklist",
      },
      checkin: {
        title: "Fai il tuo check-in periodico",
        detail: `${weakest.detail}: 30 secondi per ricalibrare piano ed energia.`,
        href: "/checkin",
        cta: "Apri Check-in",
      },
    }
    topAction = copy[weakest.id]
  }

  return { score, activePillars: pillars, topAction }
}
