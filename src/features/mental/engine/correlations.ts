/**
 * Statistical Mind-Body Correlation Engine.
 * Discovers personal, data-backed patterns across sleep, movement, caffeine,
 * cognitive study load, regulation sessions, and mental state.
 * Minimum sample thresholds prevent spurious noise.
 */

export interface CorrelationInsight {
  id: string
  title: string
  detail: string
  direction: "positive" | "warning" | "neutral"
  sampleSize: number
  deltaLabel: string
}

export interface MentalLogLite {
  log_date: string
  mood_score: number | null
  anxiety_score: number | null
  rumination_score: number | null
  mental_clarity: number | null
  energy_score: number | null
  stress_score: number | null
  caffeine_mg: number | null
}

export interface HealthDayLite {
  day: string
  sleep_min: number | null
  steps: number | null
  hrv_ms: number | null
}

export interface RegulationSessionLite {
  anxiety_before: number | null
  anxiety_after: number | null
}

export interface CognitiveLoadLite {
  day: string
  study_minutes: number
}

function mean(nums: number[]): number | null {
  if (nums.length === 0) return null
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

export function analyzeMindBodyCorrelations(params: {
  mentalLogs: MentalLogLite[]
  healthDays: HealthDayLite[]
  workoutsDates: Set<string>
  sessions: RegulationSessionLite[]
  cognitiveLoads?: CognitiveLoadLite[]
}): CorrelationInsight[] {
  const { mentalLogs, healthDays, workoutsDates, sessions, cognitiveLoads = [] } = params
  const insights: CorrelationInsight[] = []

  const healthByDay = new Map<string, HealthDayLite>()
  for (const h of healthDays) healthByDay.set(h.day, h)
  const cogByDay = new Map<string, CognitiveLoadLite>()
  for (const c of cognitiveLoads) cogByDay.set(c.day, c)

  // 1. Sleep < 6.5h vs >= 7.0h -> Rumination / Anxiety
  const shortSleepRum: number[] = []
  const goodSleepRum: number[] = []
  for (const l of mentalLogs) {
    const h = healthByDay.get(l.log_date)
    if (h?.sleep_min == null || l.rumination_score == null) continue
    const hrs = h.sleep_min / 60
    if (hrs < 6.5) shortSleepRum.push(l.rumination_score)
    else if (hrs >= 7.0) goodSleepRum.push(l.rumination_score)
  }
  if (shortSleepRum.length >= 2 && goodSleepRum.length >= 2) {
    const a = mean(shortSleepRum)!
    const b = mean(goodSleepRum)!
    const diff = a - b
    if (Math.abs(diff) >= 0.4) {
      insights.push({
        id: "sleep-rumination",
        title: diff > 0 ? "Sonno breve amplifica il rimuginio" : "Sonno stabile non mostra picchi di rimuginio",
        detail: `Nei giorni sotto le 6,5 h di sonno il rimuginio medio è ${a.toFixed(1)}/5 contro ${b.toFixed(1)}/5 quando dormi almeno 7 h.`,
        direction: diff > 0 ? "warning" : "neutral",
        sampleSize: shortSleepRum.length + goodSleepRum.length,
        deltaLabel: `${diff > 0 ? "+" : ""}${diff.toFixed(1)} pt`,
      })
    }
  }

  // 2. Active days (workout or >= 7000 steps) -> Mood delta
  const activeMood: number[] = []
  const quietMood: number[] = []
  for (const l of mentalLogs) {
    if (l.mood_score == null) continue
    const h = healthByDay.get(l.log_date)
    const active = workoutsDates.has(l.log_date) || (h?.steps ?? 0) >= 7000
    if (active) activeMood.push(l.mood_score)
    else quietMood.push(l.mood_score)
  }
  if (activeMood.length >= 2 && quietMood.length >= 2) {
    const a = mean(activeMood)!
    const b = mean(quietMood)!
    const diff = a - b
    if (Math.abs(diff) >= 0.35) {
      insights.push({
        id: "movement-mood",
        title: diff > 0 ? "Il movimento alza il tuo umore" : "Giornate sedentarie equivalenti",
        detail: `Con allenamento o almeno 7.000 passi l'umore medio è ${a.toFixed(1)}/5 contro ${b.toFixed(1)}/5 negli altri giorni.`,
        direction: diff > 0 ? "positive" : "neutral",
        sampleSize: activeMood.length + quietMood.length,
        deltaLabel: `${diff > 0 ? "+" : ""}${diff.toFixed(1)} pt`,
      })
    }
  }

  // 3. Caffeine >= 300 mg -> Anxiety / Stress
  const hiCafAnx: number[] = []
  const loCafAnx: number[] = []
  for (const l of mentalLogs) {
    if (l.caffeine_mg == null || l.anxiety_score == null) continue
    if (l.caffeine_mg >= 300) hiCafAnx.push(l.anxiety_score)
    else loCafAnx.push(l.anxiety_score)
  }
  if (hiCafAnx.length >= 2 && loCafAnx.length >= 2) {
    const a = mean(hiCafAnx)!
    const b = mean(loCafAnx)!
    const diff = a - b
    if (diff >= 0.4) {
      insights.push({
        id: "caffeine-anxiety",
        title: "Caffeina elevata collegata a tensione",
        detail: `Con ≥300 mg di caffeina l'ansia media sale a ${a.toFixed(1)}/5 rispetto a ${b.toFixed(1)}/5 nei giorni più leggeri.`,
        direction: "warning",
        sampleSize: hiCafAnx.length + loCafAnx.length,
        deltaLabel: `+${diff.toFixed(1)} pt`,
      })
    }
  }

  // 4. Heavy study load (>= 240 min) -> Energy
  const heavyStudyEnergy: number[] = []
  const normalStudyEnergy: number[] = []
  for (const l of mentalLogs) {
    const c = cogByDay.get(l.log_date)
    if (!c || l.energy_score == null) continue
    if (c.study_minutes >= 240) heavyStudyEnergy.push(l.energy_score)
    else normalStudyEnergy.push(l.energy_score)
  }
  if (heavyStudyEnergy.length >= 2 && normalStudyEnergy.length >= 2) {
    const a = mean(heavyStudyEnergy)!
    const b = mean(normalStudyEnergy)!
    const diff = a - b
    if (diff <= -0.4) {
      insights.push({
        id: "study-energy",
        title: "Sessioni di studio oltre 4h abbassano l'energia",
        detail: `Nei giorni ≥4h di studio l'energia media è ${a.toFixed(1)}/5 contro ${b.toFixed(1)}/5 nei giorni più sostenibili.`,
        direction: "warning",
        sampleSize: heavyStudyEnergy.length + normalStudyEnergy.length,
        deltaLabel: `${diff.toFixed(1)} pt`,
      })
    }
  }

  // 5. Breathing / Regulation effectiveness
  const deltas = sessions
    .filter((s) => s.anxiety_before != null && s.anxiety_after != null)
    .map((s) => (s.anxiety_before as number) - (s.anxiety_after as number))
  if (deltas.length >= 2) {
    const avgDrop = mean(deltas)!
    if (avgDrop > 0.2) {
      insights.push({
        id: "regulation-effect",
        title: "Le pause respiratorie funzionano davvero",
        detail: `In media ${deltas.length} sessioni di respiro/grounding hanno ridotto la tensione percepita di ${avgDrop.toFixed(1)} punti su 5.`,
        direction: "positive",
        sampleSize: deltas.length,
        deltaLabel: `-${avgDrop.toFixed(1)} ansia`,
      })
    }
  }

  return insights
}
