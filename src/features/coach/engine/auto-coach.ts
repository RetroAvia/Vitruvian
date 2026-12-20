/**
 * Motore Auto-Coach puro (zero dipendenze React/Supabase).
 * Genera spinta motivazionale, consigli tattici e avvisi PR live
 * adattati a tono (Grintoso / Equilibrato / Zen) e livello (Guidata / Esperta).
 */
import type { CoachTone, ExperienceMode } from "@/stores/ui-store"

export type CoachAccent = "neon" | "gain" | "warn" | "bia"

export interface CoachActionTip {
  id: string
  area: "Allenamento" | "Dieta" | "Mente" | "Recupero"
  text: string
  cta: string
  href: string
  action?: "start-workout"
}

export interface DailyCoachInput {
  firstName?: string | null
  hour: number
  tone: CoachTone
  experienceMode: ExperienceMode
  workoutDoneToday: boolean
  workoutScheduledLabel?: string | null
  isRestDay: boolean
  hasActiveDraft: boolean
  workouts7d: number
  plannedDaysPerWeek: number
  mealsDoneToday: number
  mealsTotalToday: number
  nutritionAdherencePct?: number | null
  readinessScore?: number | null
  readinessBand?: "peak" | "steady" | "caution" | "overload" | null
  sleepHours?: number | null
  parkedThoughts: number
  sparkIndex?: number
}

export interface DailyCoachBrief {
  eyebrow: string
  headline: string
  message: string
  mantra: string
  accent: CoachAccent
  tips: CoachActionTip[]
}

export interface CoachSetLike {
  weight: string
  reps: string
  rpe?: string
  done: boolean
  type: number
}

export interface CoachExerciseLike {
  name: string
  cardio?: boolean
  sets: CoachSetLike[]
  bestInPlan?: {
    kind: string
    weight: number | null
    reps: number | null
    e1rm: number | null
    durationMin?: number | null
  } | null
}

export interface LivePrStatus {
  beaten: boolean
  proximityPct: number | null
  bestTodayE1rm: number | null
  targetHint: string | null
}

export interface WorkoutCoachInput {
  exerciseName: string
  doneInExercise: number
  totalInExercise: number
  doneInSession: number
  totalInSession: number
  sessionTonnageKg: number
  isDeload: boolean
  isCardio: boolean
  prStatus: LivePrStatus
  tone: CoachTone
  experienceMode: ExperienceMode
  sparkIndex?: number
}

export interface WorkoutCoachCue {
  badge: string
  headline: string
  subtext: string
  accent: CoachAccent
  isLivePr: boolean
}

export interface NutritionCoachInput {
  mealsDone: number
  mealsTotal: number
  mealsSkipped: number
  mealsSubstituted: number
  hour: number
  adherencePct?: number | null
  balanceKind?: "deficit" | "surplus" | "maintenance" | null
  proteinPerKg?: number | null
  proteinTargetG?: number | null
  tone: CoachTone
  experienceMode: ExperienceMode
  sparkIndex?: number
}

export interface NutritionCoachBrief {
  badge: string
  headline: string
  message: string
  accent: CoachAccent
  tips: string[]
}

const MANTRAS: Record<CoachTone, string[]> = {
  intense: [
    "La costanza batte la motivazione quando il gioco si fa duro.",
    "Non fermarti quando sei stanco: fermati quando hai finito bene.",
    "Ogni serie pulita oggi è un voto per chi vuoi diventare.",
    "Piccoli margini difesi ogni giorno creano risultati enormi.",
    "Nessuna scusa, solo esecuzione: uno step alla volta.",
  ],
  balanced: [
    "Fai il meglio possibile con l'energia di oggi, senza saltare il passo.",
    "La perfezione blocca; la continuità costruisce.",
    "Un'abitudine semplice ripetuta batte qualsiasi sprint.",
    "Ogni scelta allineata conta, anche quando sembra piccola.",
  ],
  calm: [
    "Avanza con ritmo sostenibile: non serve correre per andare lontano.",
    "Ascolta i segnali del corpo e proteggi la chiarezza mentale.",
    "Un solo gesto curato bene vale più di dieci fatti di fretta.",
    "Respira, semplifica e resta presente in ciò che fai oggi.",
  ],
}

function pick<T>(arr: readonly T[], index: number): T {
  const safe = Math.abs(Math.floor(index)) % arr.length
  return arr[safe] as T
}

function parseItNumber(raw: string): number {
  const normalized = raw.trim().replace(",", ".")
  const n = Number.parseFloat(normalized)
  return Number.isFinite(n) ? n : 0
}

function estimateE1rm(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0
  if (reps === 1) return weightKg
  return weightKg * (1 + Math.min(reps, 15) / 30)
}

function greeting(hour: number, firstName?: string | null): string {
  const base = hour < 12 ? "Buongiorno" : hour < 18 ? "Buon pomeriggio" : "Buonasera"
  const clean = firstName?.trim()
  return clean ? `${base}, ${clean}` : base
}

/** Calcola tonnellaggio totale (kg) e serie allenanti completate nella sessione live. */
export function computeSessionTonnage(exercises: CoachExerciseLike[]): {
  tonnageKg: number
  workingSetsDone: number
} {
  let tonnageKg = 0
  let workingSetsDone = 0
  for (const ex of exercises) {
    if (ex.cardio) continue
    for (const s of ex.sets) {
      if (!s.done || s.type === 1) continue
      const w = parseItNumber(s.weight)
      const r = parseItNumber(s.reps)
      if (r > 0) {
        workingSetsDone += 1
        if (w > 0) tonnageKg += w * r
      }
    }
  }
  return { tonnageKg: Math.round(tonnageKg), workingSetsDone }
}

/** Rileva in tempo reale se hai battuto o sfiorato il record della scheda sull'esercizio attivo. */
export function detectLivePr(ex: CoachExerciseLike): LivePrStatus {
  const best = ex.bestInPlan
  if (ex.cardio || !best) {
    return { beaten: false, proximityPct: null, bestTodayE1rm: null, targetHint: null }
  }

  let bestTodayE1rm = 0
  let bestTodayReps = 0

  for (const s of ex.sets) {
    if (!s.done || s.type === 1) continue
    const w = parseItNumber(s.weight)
    const r = parseItNumber(s.reps)
    if (r > bestTodayReps) bestTodayReps = r
    if (w > 0 && r > 0) {
      const e = estimateE1rm(w, r)
      if (e > bestTodayE1rm) bestTodayE1rm = e
    }
  }

  if (best.kind === "load" && typeof best.e1rm === "number" && best.e1rm > 0) {
    const pct = bestTodayE1rm > 0 ? Math.round((bestTodayE1rm / best.e1rm) * 100) : null
    const beaten = bestTodayE1rm > best.e1rm + 0.05
    const targetHint =
      typeof best.weight === "number" && typeof best.reps === "number"
        ? `Record: ${best.weight} kg × ${best.reps} rip.`
        : null
    return { beaten, proximityPct: pct, bestTodayE1rm: bestTodayE1rm > 0 ? bestTodayE1rm : null, targetHint }
  }

  if (best.kind === "reps" && typeof best.reps === "number" && best.reps > 0) {
    const pct = bestTodayReps > 0 ? Math.round((bestTodayReps / best.reps) * 100) : null
    const beaten = bestTodayReps > best.reps
    return { beaten, proximityPct: pct, bestTodayE1rm: null, targetHint: `Record: ${best.reps} rip.` }
  }

  return { beaten: false, proximityPct: null, bestTodayE1rm: bestTodayE1rm > 0 ? bestTodayE1rm : null, targetHint: null }
}

/** Genera il briefing quotidiano motivazionale e tattico per la Dashboard. */
export function buildDailyCoachBrief(input: DailyCoachInput): DailyCoachBrief {
  const spark = input.sparkIndex ?? 0
  const greet = greeting(input.hour, input.firstName)
  const isGuided = input.experienceMode === "guided"
  const tone = input.tone
  const mantra = pick(MANTRAS[tone], spark)

  let accent: CoachAccent = "neon"
  let eyebrow = `Auto-Coach · ${greet}`
  let headline = ""
  let message = ""

  if (input.readinessBand === "overload") {
    accent = "warn"
    eyebrow = "Auto-Coach · Disciplina di recupero"
    if (tone === "intense") {
      headline = "Oggi vince chi sa dosare: scarico intelligente."
      message = isGuided
        ? "I segnali dicono che il corpo è stanco. Oggi riduci i ritmi, cura sonno e pasti semplici: così domani riparti più forte."
        : "Sovraccarico rilevato. Gli atleti forti non si bruciano: taglia volume, priorità al recupero e reset vagale."
    } else if (tone === "balanced") {
      headline = "Giornata da recupero protettivo."
      message = "Energia bassa: scegli una seduta leggera o mobilità, pasti regolari e 90 secondi di respiro."
    } else {
      headline = "Rallenta oggi per restare stabile domani."
      message = "Nessuna pressione: il corpo chiede tregua. Proteggi sonno, idratazione e un solo compito essenziale."
    }
  } else if (input.hasActiveDraft) {
    accent = "neon"
    headline =
      tone === "intense"
        ? "Hai una sessione aperta: vai a chiuderla!"
        : tone === "balanced"
          ? "Allenamento in pausa: pronto a ripartire?"
          : "Riprendi la sessione quando te la senti."
    message = isGuided
      ? "Hai già iniziato ad allenarti oggi. Tocca qui sotto per tornare esattamente alla serie in cui eri rimasto."
      : "Bozza attiva rilevata. Rientra nel registro e completa le serie mancanti con esecuzione pulita."
  } else if (input.workoutDoneToday && input.mealsTotalToday > 0 && input.mealsDoneToday >= input.mealsTotalToday) {
    accent = "gain"
    headline =
      tone === "intense"
        ? "Giornata dominata: allenamento e dieta al 100%!"
        : tone === "balanced"
          ? "Tutto completato oggi: ottimo lavoro."
          : "Equilibrio centrato: puoi chiudere la giornata sereno."
    message = "Hai onorato il piano su tutti i fronti. Ora sonno, acqua e testa leggera."
  } else if (input.readinessBand === "peak" && !input.workoutDoneToday && !input.isRestDay) {
    accent = "gain"
    headline =
      tone === "intense"
        ? "Condizione al top: oggi si spinge forte!"
        : tone === "balanced"
          ? "Ottimo recupero: giornata ideale per progredire."
          : "Energia limpida: sfrutta il momento con presenza."
    message = isGuided
      ? `Hai recuperato bene${input.readinessScore ? ` (${input.readinessScore}/100)` : ""}. Allenati con calma ma prova a fare una ripetizione pulita in più rispetto all'ultima volta.`
      : `Readiness ${input.readinessScore ?? "alta"}/100. Via libera a sovraccarico progressivo controllato e aderenza piena ai macro.`
  } else if (!input.workoutDoneToday && !input.isRestDay) {
    accent = "neon"
    const label = input.workoutScheduledLabel ? ` (${input.workoutScheduledLabel})` : ""
    headline =
      tone === "intense"
        ? pick(
            [
              `Non rimandare: oggi tocca muoversi${label}.`,
              "Smetti di pensarci e fai la prima serie: la carica arriva dopo.",
              "Uno step oggi batte dieci piani rimandati a lunedì.",
            ],
            spark,
          )
        : tone === "balanced"
          ? `Allenamento in programma oggi${label}.`
          : `Un buon momento per dedicarti al corpo${label}.`
    message = isGuided
      ? "Anche se oggi non hai voglia al 100%, inizia dal riscaldamento. Basta aprire il registro e seguire le serie una alla volta."
      : `Settimana a ${input.workouts7d}/${Math.max(1, input.plannedDaysPerWeek)} sedute. Mantieni standard tecnico e proteggi il momentum.`
  } else if (input.workoutDoneToday) {
    accent = "gain"
    headline =
      tone === "intense"
        ? "Allenamento messo in cassaforte. Ora difendi il risultato a tavola!"
        : "Allenamento completato: adesso cura il recupero."
    message =
      input.mealsTotalToday > 0 && input.mealsDoneToday < input.mealsTotalToday
        ? `Hai ancora ${input.mealsTotalToday - input.mealsDoneToday} pasti da spuntare: proteine e idratazione trasformano lo sforzo in progresso.`
        : "Ottimo passo oggi. Resta costante con idratazione e un buon sonno."
  } else {
    accent = "bia"
    headline =
      tone === "intense"
        ? "Giorno di riposo attivo: costruisci il terreno per domani."
        : "Giorno di riposo: recupera con qualità."
    message = isGuided
      ? "Il corpo migliora quando riposa. Una camminata leggera, i pasti spuntati e 7+ ore di sonno fanno metà del lavoro."
      : "Nessuna seduta prevista oggi. Focus su passi, aderenza nutrizionale e scarico nervoso."
  }

  // Consigli tattici mirati (max 3)
  const tips: CoachActionTip[] = []

  if (!input.workoutDoneToday && !input.isRestDay) {
    tips.push({
      id: "tip-workout",
      area: "Allenamento",
      text: input.hasActiveDraft
        ? "Torna al registro: ti basta chiudere le serie rimaste."
        : isGuided
          ? "Avvia la seduta guidata: peso, ripetizioni e timer sono già pronti."
          : `Target settimana: ${input.workouts7d}/${Math.max(1, input.plannedDaysPerWeek)}. Cura tecnica e progressione.`,
      cta: input.hasActiveDraft ? "Riprendi" : "Allenati ora",
      href: "/training",
      action: "start-workout",
    })
  } else if (input.isRestDay && !input.workoutDoneToday) {
    tips.push({
      id: "tip-recovery",
      area: "Recupero",
      text: "Oggi ricarica: una camminata di 20–30 minuti e un buon sonno valgono quanto una seduta.",
      cta: "Vedi scheda",
      href: "/training",
    })
  }

  if (input.mealsTotalToday > 0) {
    const remaining = Math.max(0, input.mealsTotalToday - input.mealsDoneToday)
    tips.push({
      id: "tip-diet",
      area: "Dieta",
      text:
        remaining === 0
          ? "Tutti i pasti di oggi registrati: continua a bere acqua regolarmente."
          : isGuided
            ? `Hai registrato ${input.mealsDoneToday} pasti su ${input.mealsTotalToday}. Spunta i prossimi man mano che mangi.`
            : `Aderenza oggi ${input.mealsDoneToday}/${input.mealsTotalToday}${input.nutritionAdherencePct != null ? ` · 14gg ${input.nutritionAdherencePct}%` : ""}. Proteggi la quota proteica.`,
      cta: remaining === 0 ? "Apri dieta" : "Spunta pasti",
      href: "/nutrition",
    })
  } else {
    tips.push({
      id: "tip-diet-setup",
      area: "Dieta",
      text: isGuided
        ? "Importa il tuo piano alimentare per ricevere la checklist giornaliera dei pasti."
        : "Nessun piano attivo: importa o genera un protocollo nutrizionale con il Coach AI.",
      cta: "Configura dieta",
      href: "/nutrition",
    })
  }

  if (input.parkedThoughts > 0 || input.readinessBand === "caution" || input.readinessBand === "overload" || (input.sleepHours != null && input.sleepHours < 6.5)) {
    tips.push({
      id: "tip-mind",
      area: "Mente",
      text:
        input.parkedThoughts > 0
          ? `${input.parkedThoughts} pensier${input.parkedThoughts === 1 ? "o" : "i"} parcheggiat${input.parkedThoughts === 1 ? "o" : "i"}: libera la testa in 60s con la guida CBT.`
          : "Tensione o sonno corto: 90s di Sospiro Fisiologico riaccendono subito lucidità e calma.",
      cta: "Reset 90s",
      href: "/mind?tab=reset",
    })
  }

  return {
    eyebrow,
    headline,
    message,
    mantra,
    accent,
    tips: tips.slice(0, 3),
  }
}

/** Genera la spinta live serie per serie dentro al Workout Player. */
export function buildWorkoutCoachCue(input: WorkoutCoachInput): WorkoutCoachCue {
  const spark = input.sparkIndex ?? 0
  const tone = input.tone
  const isGuided = input.experienceMode === "guided"
  const sessionPct = input.totalInSession > 0 ? input.doneInSession / input.totalInSession : 0

  if (input.isDeload) {
    return {
      badge: "Coach · Scarico",
      headline: "Disciplina intelligente: qualità sopra l'ego.",
      subtext: isGuided
        ? "Oggi usa pesi più leggeri del solito per far recuperare muscoli e articolazioni."
        : "Mantieni velocità concentrica pulita e buffer ampio: lo scarico prepara il prossimo picco.",
      accent: "bia",
      isLivePr: false,
    }
  }

  if (input.prStatus.beaten) {
    return {
      badge: "Nuovo Record Live",
      headline:
        tone === "intense"
          ? `BOOM! Hai superato il record su ${input.exerciseName}!`
          : `Nuovo record personale su ${input.exerciseName}!`,
      subtext: input.prStatus.bestTodayE1rm
        ? `1RM stimato di oggi: ${Math.round(input.prStatus.bestTodayE1rm * 10) / 10} kg. Difendi la tecnica anche nelle serie successive!`
        : "Ogni progresso pulito costruisce fiducia reale. Grande lavoro!",
      accent: "gain",
      isLivePr: true,
    }
  }

  if (input.isCardio) {
    return {
      badge: "Coach · Cardio",
      headline: tone === "intense" ? "Ritmo costante, zero cali!" : "Trova un passo sostenibile e respira fluido.",
      subtext: "Inserisci i minuti a fine lavoro per tracciare il volume cardiovascolare.",
      accent: "neon",
      isLivePr: false,
    }
  }

  if (input.prStatus.proximityPct != null && input.prStatus.proximityPct >= 94 && input.doneInExercise < input.totalInExercise) {
    return {
      badge: "Coach · Record vicino",
      headline:
        tone === "intense"
          ? `Sei al ${input.prStatus.proximityPct}% del record: vai a prendertelo!`
          : `Sei vicinissimo al tuo record (${input.prStatus.proximityPct}%).`,
      subtext: input.prStatus.targetHint
        ? `${input.prStatus.targetHint}. Respira a fondo, stabilizza il core e spingi con controllo.`
        : "Una ripetizione pulita in più può fissare un nuovo primato.",
      accent: "warn",
      isLivePr: false,
    }
  }

  if (input.totalInExercise > 0 && input.doneInExercise === input.totalInExercise) {
    return {
      badge: "Esercizio completato",
      headline:
        tone === "intense"
          ? "Chiuso! Passa al prossimo senza perdere fuoco."
          : "Ottima esecuzione su questo esercizio.",
      subtext:
        input.sessionTonnageKg > 0
          ? `Volume accumulato finora: ${input.sessionTonnageKg.toLocaleString("it-IT")} kg. Bevi un sorso d'acqua e riparti.`
          : "Recupera il fiato e preparati per il blocco successivo.",
      accent: "gain",
      isLivePr: false,
    }
  }

  if (input.totalInExercise > 0 && input.doneInExercise === input.totalInExercise - 1 && input.doneInExercise > 0) {
    return {
      badge: "Coach · Ultima serie",
      headline:
        tone === "intense"
          ? pick(["Ultima serie: svuota il serbatoio con tecnica pulita!", "Chiudi forte: è questa serie che fa la differenza!"], spark)
          : tone === "balanced"
            ? "Ultima serie: resta concentrato fino all'ultima ripetizione."
            : "Ultima serie: movimento fluido, pieno controllo.",
      subtext: isGuided
        ? "Completa con calma la postura corretta, poi spunta il segno di conferma."
        : "Controlla la fase eccentrica e mantieni tensione fino al termine.",
      accent: "warn",
      isLivePr: false,
    }
  }

  if (input.doneInExercise === 0) {
    return {
      badge: "Coach · Prima serie",
      headline:
        tone === "intense"
          ? pick(["Prima serie: imposta lo standard della giornata!", "Concentrazione totale: apri forte ma pulito."], spark)
          : tone === "balanced"
            ? "Parti bene: usa la prima serie per sentire bene il muscolo."
            : "Inizia con un respiro profondo e ascolta il movimento.",
      subtext: isGuided
        ? "Inserisci peso e ripetizioni, poi tocca la spunta: il timer di recupero parte in automatico."
        : input.prStatus.targetHint ?? "Stabilizza scapole/core e imposta un tempo sotto tensione pulito.",
      accent: "neon",
      isLivePr: false,
    }
  }

  if (sessionPct >= 0.4 && sessionPct <= 0.78) {
    return {
      badge: "Coach · Metà sessione",
      headline:
        tone === "intense"
          ? pick(["Non mollare adesso: qui si fa la vera differenza!", "Sei nel cuore della battaglia: tieni duro!"], spark)
          : "Sei oltre metà allenamento: mantieni il ritmo.",
      subtext:
        input.sessionTonnageKg > 0
          ? `Già ${input.sessionTonnageKg.toLocaleString("it-IT")} kg spostati oggi. Non regalare ripetizioni alla fretta!`
          : "Recupera il giusto tra una serie e l'altra e resta preciso.",
      accent: "neon",
      isLivePr: false,
    }
  }

  return {
    badge: "Coach · Live",
    headline:
      tone === "intense"
        ? "Spinta pulita, zero fretta: sali di livello!"
        : tone === "balanced"
          ? "Buon ritmo: una serie alla volta."
          : "Continua con calma e continuità.",
    subtext: isGuided
      ? "Quando completi la serie tocca la spunta verde per avviare il recupero."
      : `Serie completate: ${input.doneInSession}/${Math.max(1, input.totalInSession)}.`,
    accent: "neon",
    isLivePr: false,
  }
}

/** Genera la spinta e i consigli pratici live per la pagina Nutrizione. */
export function buildNutritionCoachBrief(input: NutritionCoachInput): NutritionCoachBrief {
  const spark = input.sparkIndex ?? 0
  const tone = input.tone
  const isGuided = input.experienceMode === "guided"
  const remaining = Math.max(0, input.mealsTotal - input.mealsDone - input.mealsSkipped - input.mealsSubstituted)
  const tracked = input.mealsDone + input.mealsSubstituted

  if (input.mealsTotal > 0 && input.mealsDone >= input.mealsTotal) {
    return {
      badge: "Coach Dieta · 100%",
      headline:
        tone === "intense"
          ? "Giornata perfetta a tavola! È così che si costruisce il fisico."
          : "Tutti i pasti registrati: ottima continuità!",
      message: "Hai rispettato la strategia dall'inizio alla fine. Completa con idratazione e sonno regolare.",
      accent: "gain",
      tips: isGuided
        ? ["Prepara già acqua o colazione di domani: ti fa risparmiare energie mentali."]
        : ["Ottima aderenza oggi: consolida il trend settimanale e mantieni la regolarità di sonno."],
    }
  }

  if (input.mealsSkipped > 0) {
    return {
      badge: "Coach Dieta · Zero sensi di colpa",
      headline:
        tone === "intense"
          ? "Un pasto saltato non ti ferma: rientra subito in rotta col prossimo!"
          : "Nessun dramma per il pasto saltato: riparti dal prossimo.",
      message:
        "Non servono restrizioni punitive né recuperi estremi. La costanza vince sempre sulla perfezione.",
      accent: "warn",
      tips: [
        isGuided
          ? "Segui il prossimo pasto previsto in lista con serenità."
          : "Evita tagli calorici compensativi: mantieni i macro target e l'idratazione.",
      ],
    }
  }

  if (input.mealsSubstituted > 0 && remaining === 0) {
    return {
      badge: "Coach Dieta · Flessibilità",
      headline: "Giornata chiusa con adattamento intelligente.",
      message: "Sostituire un pasto quando serve è sostenibilità reale, non un errore.",
      accent: "bia",
      tips: ["Domani torna alla routine standard mantenendo la stessa semplicità."],
    }
  }

  const tips: string[] = []
  if (isGuided) {
    tips.push("Bevi un bicchiere d'acqua prima dei pasti principali per restare idratato.")
    if (remaining > 0) tips.push(`Ti mancano ${remaining} past${remaining === 1 ? "o" : "i"}: spuntali uno alla volta appena li finisci.`)
  } else {
    if (input.proteinPerKg != null) {
      tips.push(
        input.proteinPerKg < 1.5
          ? `Quota proteica stimata ${input.proteinPerKg.toFixed(1)} g/kg: valuta un piccolo rinforzo se fai forza.`
          : `Quota proteica solida (${input.proteinPerKg.toFixed(1)} g/kg): ideale per recupero e massa magra.`,
      )
    }
    if (input.balanceKind === "deficit") {
      tips.push("In deficit: fibre e idratazione alti proteggono sazietà e lucidità.")
    } else if (input.balanceKind === "surplus") {
      tips.push("In surplus: distribuisci bene i carboidrati attorno all'allenamento.")
    }
    if (input.adherencePct != null) {
      tips.push(`Aderenza ultimi 14 giorni: ${input.adherencePct}% — punta a difendere la media settimanale.`)
    }
  }

  const headline =
    tracked === 0
      ? tone === "intense"
        ? pick(["Inizia forte: il primo pasto dà il ritmo a tutta la giornata!", "Costruisci slancio sin dalla colazione."], spark)
        : "Pronto per la checklist di oggi."
      : input.hour >= 19 && remaining > 0
        ? "Ultimo sforzo della giornata: chiudi bene con la cena."
        : tone === "intense"
          ? `Ottimo ritmo (${tracked}/${input.mealsTotal}): tieni dritta la barra!`
          : `Avanti così (${tracked}/${input.mealsTotal} completati).`

  return {
    badge: "Coach Dieta · Live",
    headline,
    message: isGuided
      ? "Tocca ogni pasto quando lo completi: se cambi menu puoi segnarlo come sostituito senza perdere la traccia."
      : "I risultati arrivano dal rispetto costante del bilancio calorico e proteico settimana dopo settimana.",
    accent: tracked > 0 ? "neon" : "bia",
    tips: tips.slice(0, 2),
  }
}
