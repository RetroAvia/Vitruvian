/**
 * Prompt "Coach AI": l'IA esterna CREA una scheda e/o una dieta su misura a
 * partire dai dati dell'app e dalle preferenze scelte, e risponde nello stesso
 * formato JSON dell'AI Bridge (così l'import è automatico).
 */
import { MEAL_SLOT_LABELS } from "@/config/constants"
import { EXERCISES, MUSCLES, PATTERN_LABELS } from "@/features/training/engine/catalog"
import { TECHNIQUES } from "@/features/training/engine/techniques"
import { GOAL_LABELS } from "@/features/training/types"

import { isNum } from "@/lib/format"
import type { Sex } from "@/types/domain"

export type CoachTarget = "training" | "diet" | "both"
export type CoachConsultMode = "interview" | "direct"

export interface TrainingPrefs {
  goal: string
  level: "beginner" | "intermediate" | "advanced"
  days: number
  preferredDays: number[]
  minutes: number
  place: "gym" | "home" | "bodyweight" | "mixed"
  focus: string[]
  avoid: string
  cardio: "none" | "light" | "moderate" | "high"
  techniques: boolean
  variants: boolean
  notes: string
}

export interface DietPrefs {
  goal: "lose" | "maintain" | "gain" | "recomp"
  kcal: number | null
  protein: number | null
  meals: number
  style: "omnivore" | "mediterranean" | "vegetarian" | "vegan" | "pescatarian"
  intolerances: string[]
  avoid: string
  likes: string
  cooking: "quick" | "normal" | "elaborate"
  structure: "same" | "weekly" | "train_rest"
  alternatives: number
  notes: string
}

export const LEVEL_LABELS: Record<TrainingPrefs["level"], string> = { beginner: "Principiante (meno di 1 anno)", intermediate: "Intermedio (1–3 anni)", advanced: "Avanzato (oltre 3 anni)" }
export const PLACE_LABELS: Record<TrainingPrefs["place"], string> = { gym: "Palestra attrezzata", home: "Casa con manubri / elastici", bodyweight: "Solo corpo libero", mixed: "Palestra + casa" }
export const CARDIO_LABELS: Record<TrainingPrefs["cardio"], string> = { none: "Nessuno", light: "Leggero (10–15′ a fine seduta)", moderate: "Moderato (2–3 sessioni da 20–30′)", high: "Importante (obiettivo resistenza)" }
export const FOCUS_OPTIONS = ["Glutei", "Gambe", "Schiena", "Petto", "Spalle", "Braccia", "Addome", "Postura", "Mobilità"]
export const DIET_GOAL_LABELS: Record<DietPrefs["goal"], string> = { lose: "Dimagrire", maintain: "Mantenere", gain: "Aumentare la massa", recomp: "Ricomposizione" }
export const STYLE_LABELS: Record<DietPrefs["style"], string> = { omnivore: "Onnivora", mediterranean: "Mediterranea", vegetarian: "Vegetariana", vegan: "Vegana", pescatarian: "Pescetariana" }
export const INTOLERANCE_OPTIONS = ["Lattosio", "Glutine", "Frutta a guscio", "Uova", "Pesce e crostacei", "Soia", "Legumi"]
export const COOKING_LABELS: Record<DietPrefs["cooking"], string> = { quick: "Poco tempo (piatti da 10–15′)", normal: "Normale", elaborate: "Mi piace cucinare" }
export const STRUCTURE_LABELS: Record<DietPrefs["structure"], string> = { same: "Stesso menu ogni giorno", weekly: "Menu diverso per giorno della settimana", train_rest: "Giorno di allenamento / di riposo" }
const DOW = ["", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"]

export const DEFAULT_TRAINING: TrainingPrefs = { goal: "hypertrophy", level: "intermediate", days: 3, preferredDays: [], minutes: 60, place: "gym", focus: [], avoid: "", cardio: "light", techniques: true, variants: true, notes: "" }
export const DEFAULT_DIET: DietPrefs = { goal: "maintain", kcal: null, protein: null, meals: 5, style: "mediterranean", intolerances: [], avoid: "", likes: "", cooking: "normal", structure: "train_rest", alternatives: 2, notes: "" }

/** Calorie e proteine suggerite dall'app (TDEE della BIA ± obiettivo; proteine preferibilmente su FFM se disponibile). */
export function suggestedTargets(tdee: number | null, weight: number | null, goal: DietPrefs["goal"], ffm?: number | null) {
  const factor = { lose: 0.82, maintain: 1, gain: 1.08, recomp: 0.95 }[goal]
  let protein: number | null = null
  if (isNum(ffm) && ffm > 25) {
    const gPerFfm = { lose: 2.3, maintain: 2.0, gain: 2.2, recomp: 2.3 }[goal]
    protein = Math.round(ffm * gPerFfm)
  } else if (isNum(weight) && weight > 0) {
    const proteinPerKg = { lose: 2.0, maintain: 1.6, gain: 1.8, recomp: 2.0 }[goal]
    protein = Math.round(weight * proteinPerKg)
  }
  return {
    kcal: tdee ? Math.round((tdee * factor) / 10) * 10 : null,
    protein,
  }
}

function trainingSection(t: TrainingPrefs): string {
  const catalog = EXERCISES.map((e) => `- ${e.code} = ${e.name}`).join("\n")
  const list = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k} (${v})`).join(", ")
  return `### SCHEDA DI ALLENAMENTO — RICHIESTE
- Obiettivo: ${GOAL_LABELS[t.goal] ?? t.goal}
- Esperienza: ${LEVEL_LABELS[t.level]}
- Giorni a settimana: ${t.days}${t.preferredDays.length ? ` (preferibilmente ${t.preferredDays.map((d) => DOW[d]).join(", ")})` : ""}
- Durata massima di ogni seduta: ${t.minutes} minuti (riscaldamento e recuperi compresi)
- Dove: ${PLACE_LABELS[t.place]}
- Cardio: ${CARDIO_LABELS[t.cardio]}
${t.focus.length ? `- Distretti da privilegiare: ${t.focus.join(", ")}\n` : ""}${t.avoid.trim() ? `- PROBLEMI / ESERCIZI DA EVITARE (rispettalo sempre, proponi alternative sicure): ${t.avoid.trim()}\n` : ""}- Tecniche avanzate (piramide, drop set, rest-pause…): ${t.techniques ? "sì, dove hanno senso" : "no, solo serie classiche"}
${t.variants ? "- Per ogni esercizio compila \"alternatives\" con 1–2 varianti specifiche (soprattutto per i distretti carenti o se l'attrezzo è occupato).\n" : ""}${t.notes.trim() ? `- Note: ${t.notes.trim()}\n` : ""}
### SCHEDA — FORMATO JSON (blocco \`\`\`json)
{
  "schema": "vitruvian.training.v1",
  "activate": true,
  "plan": {
    "name": "Nome della scheda",
    "coach": "AI Coach",
    "goal": "${t.goal}",
    "split": "es. Full body / Upper-Lower / PPL",
    "days_per_week": ${t.days},
    "valid_from": null, "valid_to": null,
    "notes": "Indicazioni generali: progressione, riscaldamento, quando aumentare i carichi",
    "days": [
      { "label": "Giorno A", "day_of_week": 1, "focus": "Gambe e glutei",
        "exercises": [
          { "code": "back_squat", "name": "Squat con bilanciere", "muscle_primary": "quads", "muscles_secondary": ["glutes"], "pattern": "squat",
            "sets": 4, "reps_min": 6, "reps_max": 10, "target_rir": 2, "rest_seconds": 120, "tempo": null, "load_kg": null, "duration_min": null,
            "superset_group": null, "notes": null, "technique": "straight", "set_scheme": null,
            "alternatives": [
              { "code": "leg_press", "name": "Leg press", "muscle_focus": "Quadricipiti / stabilità schiena", "reason": "Se il rack è occupato o affaticamento lombare" }
            ] }
        ] }
    ]
  },
  "history": []
}
VALORI AMMESSI
- goal: ${list(GOAL_LABELS)}
- muscle_primary / muscles_secondary: ${list(MUSCLES)}
- pattern: ${list(PATTERN_LABELS)}
- technique: ${Object.entries(TECHNIQUES).map(([k, v]) => `${k} (${v.label})`).join(", ")}
- day_of_week: 1 = lunedì … 7 = domenica (null se la scheda è a rotazione)
- rest_seconds in secondi; target_rir = ripetizioni lasciate in riserva (0–4); load_kg null (l'app lo propone dai carichi registrati)
- set_scheme (opzionale, per piramidi con ripetizioni diverse): [{ "reps": 12, "load_pct": 80 }, …]
CATALOGO ESERCIZI (usa questi code; per esercizi non presenti crea un code snake_case in inglese e compila muscle_primary, muscles_secondary e pattern)
${catalog}`
}

function dietSection(d: DietPrefs): string {
  const slots = Object.entries(MEAL_SLOT_LABELS).map(([k, v]) => `${k} (${v})`).join(", ")
  return `### DIETA — RICHIESTE
- Obiettivo: ${DIET_GOAL_LABELS[d.goal]}
- Calorie giornaliere: ${d.kcal ? `circa ${d.kcal} kcal` : "calcolale tu dai dati"}${d.protein ? ` · proteine circa ${d.protein} g` : ""}
- Pasti al giorno: ${d.meals}
- Stile alimentare: ${STYLE_LABELS[d.style]}
${d.intolerances.length ? `- INTOLLERANZE / ALLERGIE (escludi del tutto): ${d.intolerances.join(", ")}\n` : ""}${d.avoid.trim() ? `- Alimenti da NON usare: ${d.avoid.trim()}\n` : ""}${d.likes.trim() ? `- Alimenti graditi da includere: ${d.likes.trim()}\n` : ""}- Tempo per cucinare: ${COOKING_LABELS[d.cooking]}
- Struttura: ${STRUCTURE_LABELS[d.structure]}
- VARIANTI E RICETTE: per ogni pasto prevedi ${d.alternatives > 1 ? `${d.alternatives} alternative intercambiabili per l'alimento principale (stesso "alternative_group") e almeno 1 variante completa in "alternatives" a pari calorie/proteine` : "una sola opzione"} + in "recipes" aggiungi 3 ricette "quick" (≤15 min) e 2 "elaborate" in linea coi macro.
${d.notes.trim() ? `- Note: ${d.notes.trim()}\n` : ""}
### DIETA — FORMATO JSON (blocco \`\`\`json)
{
  "schema": "vitruvian.diet.v1",
  "name": "Nome del piano",
  "professional": "AI Coach",
  "valid_from": null, "valid_to": null,
  "notes": "Indicazioni generali (idratazione, condimenti, sgarri) — valori nutrizionali stimati",
  "targets": { "kcal": ${d.kcal ?? 2000}, "protein_g": ${d.protein ?? 120}, "carbs_g": 220, "fat_g": 65, "fiber_g": 30 },
  "days": [
    { "day_of_week": null, "label": "Giorno di allenamento",
      "meals": [
        { "slot": "breakfast", "label": "Colazione", "time": "07:30", "notes": null,
          "alternatives": [
            { "title": "Alternativa salata toast e uova", "kcal": 370, "notes": "Pronta in 8 min",
              "items": [{ "food": "Pane integrale", "quantity": 60, "unit": "g", "kcal": 145, "protein_g": 5.5, "carbs_g": 25, "fat_g": 1.7 }] }
          ],
          "items": [
            { "food": "Yogurt greco 0%", "quantity": 170, "unit": "g", "kcal": 99, "protein_g": 17, "carbs_g": 6, "fat_g": 0.7, "fiber_g": 0, "alternative_group": null, "notes": null },
            { "food": "Fiocchi d'avena", "quantity": 40, "unit": "g", "kcal": 150, "protein_g": 5.4, "carbs_g": 24.4, "fat_g": 2.8, "fiber_g": 4, "alternative_group": 1, "notes": null },
            { "food": "Pane integrale", "quantity": 50, "unit": "g", "kcal": 121, "protein_g": 4.6, "carbs_g": 21, "fat_g": 1.4, "fiber_g": 3.4, "alternative_group": 1, "notes": null }
          ] }
      ] }
  ],
  "recipes": [
    {
      "title": "Bowl veloce yogurt e avena",
      "difficulty": "quick", "prep_minutes": 5, "meal_slot": "breakfast",
      "kcal": 370, "protein_g": 24, "carbs_g": 45, "fat_g": 6,
      "ingredients": [{ "food": "Yogurt greco 0%", "quantity": 170, "unit": "g" }],
      "steps": ["Mescola tutti gli ingredienti in una ciotola."],
      "tags": ["veloce"], "notes": null
    }
  ]
}
REGOLE DIETA
- slot: uno tra ${slots}.
- Struttura: "same" → un giorno "Giorno tipo" (day_of_week null); "weekly" → 7 giorni con day_of_week 1–7; "train_rest" → due giorni "Giorno di allenamento" e "Giorno di riposo" (day_of_week null).
- Alternative dello stesso pasto: STESSO numero in alternative_group (1, 2, 3…), la prima è l'opzione principale; alimenti fissi null.
- Grammature a crudo, valori da tabelle CREA/USDA; kcal ≈ proteine×4 + carboidrati×4 + grassi×9.
- I totali di ogni giorno devono rispettare calorie e proteine richieste (±5%).`
}

/** FASE 1 (Consulenza attiva): intervista approfondita, VIETATO generare JSON finché l'utente non risponde. */
export function buildCoachInterviewPrompt(opts: {
  target: CoachTarget
  training: TrainingPrefs
  diet: DietPrefs
  snapshot: string
  name: string | null
  sex: Sex | null
}): string {
  const wantT = opts.target !== "diet"
  const wantD = opts.target !== "training"
  const what = opts.target === "both" ? "un piano completo (scheda di allenamento + dieta)" : wantT ? "una scheda di allenamento" : "un piano alimentare"
  const femaleNote =
    opts.sex === "female"
      ? "\n- Essendo un profilo femminile, includi domande mirate su: regolarità del ciclo/sintomi e fame premestruale (se rilevante), eventuali stanchezza/carenza di ferro-ferritina, comfort con pesi liberi vs macchine/cavi, gestione progressioni con micro-carichi (<20 kg), focus su glutei/catena posteriore o postura."
      : ""

  return `Sei un preparatore atletico e nutrizionista sportivo d'élite. Devi progettare ${what} su misura per ${opts.name ? opts.name : "me"} con ZERO margine di errore, partendo dal dossier reale qui sotto e dalle preferenze iniziali.

REGOLA ASSOLUTA DI QUESTA FASE 1
- **NON generare ancora la dieta, NON generare ancora la scheda e NON scrivere alcun blocco JSON.**
- Prima di proporre qualunque piano, agisci come un consulente in studio: individua TUTTE le informazioni mancanti, ambiguità, rischi di non-aderenza o dettagli pratici che farebbero la differenza tra un piano generico e uno perfetto.
- Fammi un elenco chiaro e numerato di **10–15 domande mirate e facili da rispondere** (raggruppate per area), spiegando in 1 riga cosa hai già notato dai miei dati.${femaleNote}

AREE DA APPROFONDIRE OBBLIGATORIAMENTE
${wantT ? `- Allenamento richiesto (${GOAL_LABELS[opts.training.goal] ?? opts.training.goal}, ${opts.training.days} gg/sett, ${opts.training.minutes} min, ${PLACE_LABELS[opts.training.place]}): attrezzatura esatta disponibile, eventuali fastidi articolari/lombari/spalle, esercizi preferiti o odiati, esperienza tecnica sui fondamentali, orario tipico di allenamento.` : ""}
${wantD ? `- Nutrizione richiesta (${DIET_GOAL_LABELS[opts.diet.goal]}, ${opts.diet.meals} pasti, stile ${STYLE_LABELS[opts.diet.style]}): orari reali di sveglia/lavoro/studio/sonno, pranzi fuori casa o mensa, budget/tempo spesa, alimenti immancabili e sgraditi, digestione/gonfiore, fame emotiva o serale, quanto spesso preferisce cucinare piatti lampo vs elaborati.` : ""}
- Stile di vita e recupero: qualità reale del sonno, livello di stress attuale (esami, lavoro, impegni), acqua bevuta, eventuali dubbi su analisi del sangue o visite precedenti.

Chiudi dicendo: "Rispondi pure punto per punto (anche brevemente) e poi incolla il prompt di Fase 2 per generare il piano definitivo."

## PREFERENZE INIZIALI E DOSSIER (Vitruvian)
${opts.snapshot}`
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

export function buildCoachPrompt(opts: { target: CoachTarget; training: TrainingPrefs; diet: DietPrefs; snapshot: string; name: string | null; afterInterview?: boolean }): string {
  const { target } = opts
  const wantT = target !== "diet"
  const wantD = target !== "training"
  const what = target === "both" ? "una SCHEDA DI ALLENAMENTO e una DIETA coordinate tra loro" : wantT ? "una SCHEDA DI ALLENAMENTO" : "una DIETA"

  const intro = opts.afterInterview
    ? `Perfetto, ora che hai tutte le mie risposte dall'intervista di Fase 1 E il mio dossier aggiornato, crea in via definitiva ${what} su misura per ${opts.name ? opts.name : "me"}.`
    : `Sei un preparatore atletico e nutrizionista sportivo esperto. Crea ${what} su misura per ${opts.name ? opts.name : "me"}, basandoti sui miei dati reali qui sotto.`

  return `${intro}

COME LAVORARE
1. Leggi con attenzione i dati: composizione corporea, confronto visita-su-visita, analisi del sangue, referti e allenamento attuale. Tienine conto (es. valori fuori range → scelte alimentari adatte; distretti carenti → più volume + varianti focus; problemi indicati → esercizi alternativi sicuri).
2. Usa principi aggiornati e prudenti: volume 10–20 serie/settimana per gruppo muscolare, progressione graduale con carichi accessibili anche a micro-incrementi, recuperi adeguati; deficit/surplus calorici sostenibili, proteine adeguate, cibi veri, varianti e ricette realistiche.
3. Non dare diagnosi mediche: se un dato richiede il medico, scrivilo nelle "notes".
4. ${target === "both" ? "Coordina le due cose: nella dieta i giorni di allenamento hanno più carboidrati attorno alla seduta." : "Resta nei limiti richiesti."}

FORMATO DI USCITA — OBBLIGATORIO
- Puoi aggiungere un breve riepilogo iniziale di 4–6 righe con le scelte chiave, poi emetti ${target === "both" ? "DUE blocchi ```json distinti: prima la scheda (schema vitruvian.training.v1), poi la dieta (schema vitruvian.diet.v1)" : "UN blocco ```json"} perfettamente validi.
- Numeri con il PUNTO decimale. JSON valido (nessuna virgola finale).

${wantT ? trainingSection(opts.training) : ""}

${wantD ? dietSection(opts.diet) : ""}

## I MIEI DATI (dall'app Vitruvian)
${opts.snapshot}`
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}
