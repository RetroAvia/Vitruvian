/**
 * Evidence-based breathing, grounding, and CBT cognitive distortion catalog.
 * Pure TypeScript, zero UI dependencies.
 */

export type RegulationProtocolId =
  | "physiological_sigh"
  | "box_breathing"
  | "breathing_478"
  | "pre_workout_priming"
  | "pre_sleep_downreg"
  | "grounding_54321"
  | "worry_window"
  | "walk_reset"

export interface BreathPhase {
  label: string
  seconds: number
  scale: number
  hint: string
}

export interface RegulationProtocol {
  id: Exclude<RegulationProtocolId, "worry_window" | "walk_reset">
  name: string
  subtitle: string
  defaultCycles: number
  durationLabel: string
  whenToUse?: string
  howItWorks?: string
  accent?: "neon" | "bia" | "gain"
  phases: BreathPhase[]
}

export const REGULATION_PROTOCOLS: RegulationProtocol[] = [
  {
    id: "physiological_sigh",
    name: "Sospiro Fisiologico",
    subtitle: "Il reset più rapido del sistema nervoso (Stanford Huberman Lab).",
    defaultCycles: 8,
    durationLabel: "~80s",
    whenToUse: "Picco d'ansia, battito accelerato, blocco prima di studiare o subito dopo una notizia stressante.",
    howItWorks: "Il doppio inspiro riempie gli alveoli compressi; l'espirazione lunga attiva il nervo vago e abbassa la frequenza cardiaca in pochi cicli.",
    accent: "neon",
    phases: [
      { label: "Inspira", seconds: 2.5, scale: 1.25, hint: "Dal naso, riempi quasi tutto" },
      { label: "Doppio inspiro", seconds: 1, scale: 1.42, hint: "Breve sorso d'aria extra" },
      { label: "Espira lungo", seconds: 6.5, scale: 0.85, hint: "Dalla bocca, lento e completo" },
    ],
  },
  {
    id: "box_breathing",
    name: "Box Breathing 4-4-4-4",
    subtitle: "Stabilità attentiva e controllo prima di studio o esami.",
    defaultCycles: 8,
    durationLabel: "~128s",
    whenToUse: "Prima di un esame, una sessione di studio profondo o un compito ad alta precisione.",
    howItWorks: "Quattro fasi identiche riequilibrano ossigeno e CO₂, stabilizzano la variabilità cardiaca e silenziano il rumore mentale.",
    accent: "bia",
    phases: [
      { label: "Inspira", seconds: 4, scale: 1.35, hint: "Lento dal naso" },
      { label: "Trattieni", seconds: 4, scale: 1.35, hint: "Spalle rilassate" },
      { label: "Espira", seconds: 4, scale: 0.85, hint: "Fluido dalla bocca" },
      { label: "Pausa", seconds: 4, scale: 0.85, hint: "Polmoni vuoti, calma" },
    ],
  },
  {
    id: "breathing_478",
    name: "Respiro 4-7-8",
    subtitle: "De-attivazione serale per scaricare tensione e favorire il sonno.",
    defaultCycles: 6,
    durationLabel: "~114s",
    whenToUse: "La sera prima di dormire, dopo allenamenti intensi o quando la testa non riesce a staccare.",
    howItWorks: "L'apnea morbida seguita da un'espirazione di 8 secondi sposta il sistema nervoso autonomo verso il recupero parasimpatico.",
    accent: "gain",
    phases: [
      { label: "Inspira", seconds: 4, scale: 1.35, hint: "Silenzioso dal naso" },
      { label: "Trattieni", seconds: 7, scale: 1.35, hint: "Zero tensione alla mandibola" },
      { label: "Espira", seconds: 8, scale: 0.85, hint: "Soffio lungo e regolare" },
    ],
  },
  {
    id: "pre_workout_priming",
    name: "Pre-Workout Priming",
    subtitle: "Attivazione controllata e focus tecnico prima di serie pesanti.",
    defaultCycles: 8,
    durationLabel: "~64s",
    whenToUse: "Negli ultimi 2 minuti prima dello squat, panca o stacco pesante.",
    howItWorks: "Inspirazione decisa ed espirazione corta alzano leggermente il tono simpatico e la lucidità motoria senza bruciare energie.",
    accent: "neon",
    phases: [
      { label: "Inspira", seconds: 3, scale: 1.4, hint: "Attiva il diaframma e allinea la postura" },
      { label: "Trattieni", seconds: 2, scale: 1.4, hint: "Focus visivo sul gesto tecnico" },
      { label: "Espira", seconds: 3, scale: 0.9, hint: "Scarica tensione superflua" },
    ],
  },
  {
    id: "pre_sleep_downreg",
    name: "Pre-Sleep Down-Regulation",
    subtitle: "Rallentamento graduale serale senza apnee faticose (rapporto 1:2).",
    defaultCycles: 10,
    durationLabel: "~140s",
    whenToUse: "Nel letto a luci spente per spegnere il rimuginio post-studio o post-palestra.",
    howItWorks: "Un'espirazione doppia rispetto all'inspirazione riduce la frequenza cardiaca e prepara il sistema nervoso al sonno profondo.",
    accent: "gain",
    phases: [
      { label: "Inspira", seconds: 4, scale: 1.25, hint: "Lento dal naso, pancia morbida" },
      { label: "Espira lungo", seconds: 8, scale: 0.82, hint: "Lascia affondare spalle e mandibola" },
      { label: "Pausa", seconds: 2, scale: 0.82, hint: "Riposo naturale prima del prossimo ciclo" },
    ],
  },
]

export const GROUNDING_STEPS = [
  { count: 5, label: "Cose che vedi", hint: "Nomina 5 oggetti neutri davanti a te (es. lampada, bordo del tavolo, penna)." },
  { count: 4, label: "Cose che tocchi", hint: "Nota 4 sensazioni tattili (piedi a terra, tessuto, temperatura della mano)." },
  { count: 3, label: "Suoni che senti", hint: "Isola 3 suoni lontani o vicini senza giudicarli." },
  { count: 2, label: "Odori che percepisci", hint: "Fai un respiro lento e identifica 2 odori nell'ambiente." },
  { count: 1, label: "Azione minuscola", hint: "Qual è il singolo passo di 2 minuti che ti riporta nel presente?" },
] as const

export interface CognitiveDistortion {
  id: string
  label: string
  description: string
  prompt: string
}

export const COGNITIVE_DISTORTIONS: CognitiveDistortion[] = [
  {
    id: "catastrofismo",
    label: "Catastrofismo",
    description: "Immaginare subito lo scenario peggiore come inevitabile.",
    prompt: "Qual è lo scenario più realistico (non il peggiore né il perfetto)?",
  },
  {
    id: "tutto_o_nulla",
    label: "Tutto o nulla",
    description: "Se non è perfetto, sembra completamente fallito.",
    prompt: "Che versione 'abbastanza buona al 70%' conta comunque come progresso oggi?",
  },
  {
    id: "perfezionismo",
    label: "Perfezionismo paralizzante",
    description: "Rimandare l'azione finché non ci si sente pronti al 100%.",
    prompt: "Qual è la bozza da 5 minuti che posso iniziare adesso?",
  },
  {
    id: "urgenza_falsa",
    label: "Urgenza falsa",
    description: "Trattare ogni pensiero o notifica come un'emergenza immediata.",
    prompt: "Se aspetto domani mattina o stasera alle 19:00, succede davvero qualcosa?",
  },
  {
    id: "lettura_mente",
    label: "Lettura della mente",
    description: "Dare per certo che gli altri ti giudichino negativamente.",
    prompt: "Quali prove oggettive (non ipotesi) ho davvero su cosa pensano gli altri?",
  },
  {
    id: "confronto",
    label: "Confronto tossico",
    description: "Misurare il proprio percorso con l'highlight reel altrui.",
    prompt: "Che passo concreto ho fatto rispetto a me stesso 30 giorni fa?",
  },
]

export const DOMINANT_STATES = [
  { id: "flow", label: "Lucido / Flow", tone: "emerald" },
  { id: "calm", label: "Calmo", tone: "cyan" },
  { id: "tense", label: "Teso", tone: "gold" },
  { id: "overthinking", label: "Rimuginio", tone: "amber" },
  { id: "anxious", label: "Ansioso", tone: "crimson" },
  { id: "drained", label: "Scarico", tone: "muted" },
] as const

export const TRIGGER_TAGS = [
  "Sonno scarso",
  "Esame vicino",
  "Carico studio",
  "Troppa caffeina",
  "Lavoro/RetroAvia",
  "Allenamento intenso",
  "Social / Smartphone",
  "Incertezza",
] as const

export const THOUGHT_CATEGORIES = [
  { id: "esame", label: "Esame" },
  { id: "progetto", label: "Progetto" },
  { id: "personale", label: "Personale" },
  { id: "urgenza_falsa", label: "Urgenza falsa" },
  { id: "generale", label: "Generale" },
] as const
