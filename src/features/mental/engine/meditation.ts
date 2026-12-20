/**
 * Motore Meditazione puro (Principiante · Intermedio · Esperto).
 * Zero dipendenze React/DOM/Supabase: 100% testabile in isolamento.
 */

export type MeditationLevel = "beginner" | "intermediate" | "advanced"

export type MeditationSoundscapeId =
  | "silence"
  | "warm_rain"
  | "ocean_waves"
  | "om_drone"
  | "binaural_theta"

export type MeditationIntervalBell = "none" | "halfway" | "every_5m" | "every_10m"

export interface MeditationPhaseCue {
  /** Posizione relativa nella sessione (0..0.99) */
  atPct: number
  title: string
  guidance: string
  breathHint?: string
}

export interface MeditationProgram {
  id: string
  level: MeditationLevel
  category: string
  title: string
  subtitle: string
  durationsMin: number[]
  defaultDurationMin: number
  postureTip: string
  scienceNote: string
  whenToUse: string
  defaultSoundscape: MeditationSoundscapeId
  accent: "neon" | "gain" | "warn" | "bia"
  isSilentTimer?: boolean
  cues: MeditationPhaseCue[]
}

export const MEDITATION_LEVELS: Record<
  MeditationLevel,
  {
    id: MeditationLevel
    label: string
    badge: string
    durationRange: string
    guidanceDensity: string
    description: string
  }
> = {
  beginner: {
    id: "beginner",
    label: "Principiante",
    badge: "Fondamenta",
    durationRange: "3–12 min",
    guidanceDensity: "Guida frequente",
    description:
      "Istruzioni chiare passo-passo per imparare postura, ritorno al respiro e rilascio delle tensioni senza frustrazione.",
  },
  intermediate: {
    id: "intermediate",
    label: "Intermedio",
    badge: "Consolidamento",
    durationRange: "8–20 min",
    guidanceDensity: "Guida essenziale",
    description:
      "Stabilità attentiva (Samatha), recupero neurale (NSDR), protocollo RAIN per ansia e visualizzazione prestativa.",
  },
  advanced: {
    id: "advanced",
    label: "Esperto",
    badge: "Padronanza",
    durationRange: "10–60 min",
    guidanceDensity: "Spazio e silenzio",
    description:
      "Consapevolezza aperta (Open Monitoring), scansione sottile Vipassana, Metta strutturato e Timer Zen silenzioso.",
  },
}

export const MEDITATION_SOUNDSCAPES: Array<{
  id: MeditationSoundscapeId
  label: string
  description: string
  headphonesRecommended?: boolean
}> = [
  { id: "silence", label: "Silenzio", description: "Solo campane tibetane e respiro naturale." },
  { id: "warm_rain", label: "Pioggia morbida", description: "Rumore rosa filtrato a bassa fatica acustica." },
  { id: "ocean_waves", label: "Onde lente", description: "Ciclo ~9s sincronizzato con espirazione rilassata." },
  { id: "om_drone", label: "Bordone 136 Hz", description: "Risonanza armonica calda e stabile (tono Om)." },
  {
    id: "binaural_theta",
    label: "Theta 6 Hz",
    description: "Battimento binaurale 200/206 Hz per stato profondo.",
    headphonesRecommended: true,
  },
]

export const MEDITATION_INTERVAL_OPTIONS: Array<{ id: MeditationIntervalBell; label: string }> = [
  { id: "none", label: "Nessuna" },
  { id: "halfway", label: "A metà" },
  { id: "every_5m", label: "Ogni 5 min" },
  { id: "every_10m", label: "Ogni 10 min" },
]

export const MEDITATION_PROGRAMS: MeditationProgram[] = [
  // ── PRINCIPIANTE (4) ────────────────────────────────────────────────────────
  {
    id: "breath_anchor",
    level: "beginner",
    category: "Attenzione base",
    title: "Ancora del Respiro",
    subtitle: "Il primo pilastro: contare i respiri da 1 a 10 e ricominciare con calma quando la mente vaga.",
    durationsMin: [3, 5, 8],
    defaultDurationMin: 5,
    postureTip: "Seduto con schiena diritta ma morbida, piedi appoggiati a terra, mani sulle cosce, sguardo basso o occhi chiusi.",
    scienceNote: "Allenare il ritorno dell'attenzione rinforza la corteccia prefrontale e riduce il pilota automatico ruminativo.",
    whenToUse: "Ogni mattina o prima di iniziare a studiare/lavorare per fare pulizia mentale.",
    defaultSoundscape: "warm_rain",
    accent: "neon",
    cues: [
      { atPct: 0, title: "Arrivo e postura", guidance: "Senti il peso del corpo sulla sedia o sul cuscino. Lascia cadere le spalle e ammorbidisci la mandibola.", breathHint: "Due espirazioni lunghe" },
      { atPct: 0.16, title: "Individua l'ancora", guidance: "Porta l'attenzione al punto in cui senti il respiro più chiaro: narici, petto o addome. Non forzarlo.", breathHint: "Respiro naturale" },
      { atPct: 0.34, title: "Conteggio 1–10", guidance: "Conta mentalmente 'uno' alla fine dell'espirazione, 'due' alla successiva. Se perdi il conto, torna gentilmente a uno." },
      { atPct: 0.58, title: "Nota la distrazione senza giudizio", guidance: "Quando compare un pensiero, sorridi interiormente: hai appena allenato il muscolo della presenza. Torna al respiro." },
      { atPct: 0.82, title: "Chiusura e apertura", guidance: "Lascia andare il conteggio. Percepisci l'intera stanza intorno a te prima di riaprire lentamente gli occhi.", breathHint: "Un respiro profondo" },
    ],
  },
  {
    id: "body_scan_basic",
    level: "beginner",
    category: "Rilascio fisico",
    title: "Body Scan Rilascio Tensioni",
    subtitle: "Scansione guidata dalla testa ai piedi per sciogliere contratture invisibili da stress.",
    durationsMin: [5, 8, 10],
    defaultDurationMin: 8,
    postureTip: "Sdraiato supino con braccia aperte o seduto comodo con supporto lombare. Meglio evitare cinture strette.",
    scienceNote: "Abbinare scansione somatica ed espirazione lenta disattiva il tono simpatico residuo in collo, spalle e diaframma.",
    whenToUse: "Dopo ore al PC, in pausa studio o quando senti rigidità fisica diffusa.",
    defaultSoundscape: "ocean_waves",
    accent: "gain",
    cues: [
      { atPct: 0, title: "Contatto e sostegno", guidance: "Lascia che il pavimento o la sedia sostengano tutto il peso. Non devi reggere nulla adesso." },
      { atPct: 0.14, title: "Fronte, occhi e mandibola", guidance: "Spiana lo spazio tra le sopracciglia, rilassa le palpebre e stacca leggermente i denti lasciando scendere la lingua." },
      { atPct: 0.32, title: "Collo e spalle", guidance: "Nota se le spalle sono alte. Ad ogni espirazione lasciale scivolare un centimetro più in basso.", breathHint: "Espira morbido" },
      { atPct: 0.52, title: "Torace, mani e addome", guidance: "Allarga il respiro fino alla pancia. Senti il palmo delle mani caldo e pesante." },
      { atPct: 0.72, title: "Bacino, gambe e piedi", guidance: "Rilassa cosce, polpacci e piante dei piedi. Ogni muscolo può spegnere la guardia per qualche minuto." },
      { atPct: 0.88, title: "Corpo intero", guidance: "Percepisci il corpo come un unico campo calmo che respira. Muovi lentamente dita di mani e piedi." },
    ],
  },
  {
    id: "stress_labeling",
    level: "beginner",
    category: "Regolazione rapida",
    title: "Reset Anti-Stress & Etichettatura",
    subtitle: "Impara a nominare mentalmente pensieri ed emozioni per togliergli forza immediata.",
    durationsMin: [4, 6, 10],
    defaultDurationMin: 6,
    postureTip: "Seduto eretto con mani rilassate in grembo. Funziona anche su una semplice sedia da scrivania.",
    scienceNote: "Il 'labelling' affettivo (Lieberman et al.) riduce la reattività dell'amigdala attivando la corteccia ventrolaterale.",
    whenToUse: "Quando la mente corre tra mille urgenze o dopo una conversazione tesa.",
    defaultSoundscape: "warm_rain",
    accent: "warn",
    cues: [
      { atPct: 0, title: "Fermata intenzionale", guidance: "Concediti questa breve tregua. Per i prossimi minuti non esiste nessun compito da risolvere.", breathHint: "Espira lungo" },
      { atPct: 0.18, title: "Ascolto esterno", guidance: "Nota i suoni presenti senza analizzarli. Quando ne riconosci uno, etichettalo piano: 'suono'." },
      { atPct: 0.4, title: "Etichetta il pensiero", guidance: "Quando emerge una preoccupazione o un elenco di cose da fare, nomina semplicemente: 'pensiero', 'pianificazione' o 'tensione'." },
      { atPct: 0.65, title: "Ritorno alla base", guidance: "Dopo l'etichetta, riporta subito l'attenzione al contatto dei piedi a terra e all'aria che esce dal naso." },
      { atPct: 0.85, title: "Scegli il prossimo passo", guidance: "Chiediti: qual è l'unica cosa utile che voglio fare subito dopo? Lascia andare il resto." },
    ],
  },
  {
    id: "sleep_winddown",
    level: "beginner",
    category: "Sonno",
    title: "De-attivazione Serale Pre-Sonno",
    subtitle: "Rallenta il ritmo cardiaco e accompagna il sistema nervoso fuori dalla modalità veglia.",
    durationsMin: [6, 10, 12],
    defaultDurationMin: 10,
    postureTip: "Sdraiato a letto al buio o con luce calda soffusa. Telefono rivolto verso il basso.",
    scienceNote: "Prolungare l'espirazione rispetto all'inspirazione stimola l'aritmia sinusale respiratoria favorendo l'addormentamento.",
    whenToUse: "Negli ultimi 10 minuti prima di dormire o se ti svegli la notte con la testa attiva.",
    defaultSoundscape: "ocean_waves",
    accent: "bia",
    cues: [
      { atPct: 0, title: "Chiusura della giornata", guidance: "Ciò che doveva essere fatto oggi è ormai concluso. Ciò che resta può aspettare serenamente domani mattina." },
      { atPct: 0.2, title: "Espirazione allungata", guidance: "Inspira morbido per 4 tempi ed espira lento per 6. Lascia che la bocca si ammorbidisca.", breathHint: "4 in · 6 out" },
      { atPct: 0.46, title: "Pesantezza calda", guidance: "Immagina un'onda tiepida che rende pesanti palpebre, spalle, bacino e talloni, uno dopo l'altro." },
      { atPct: 0.72, title: "Conto alla rovescia", guidance: "Scendi mentalmente da 10 a 1 seguendo ogni espirazione. Se ti perdi o ti assopisci, va benissimo così." },
      { atPct: 0.9, title: "Riposo profondo", guidance: "Lascia andare ogni tecnica. Affida il corpo alla quiete della notte." },
    ],
  },

  // ── INTERMEDIO (4) ──────────────────────────────────────────────────────────
  {
    id: "samatha_focus",
    level: "intermediate",
    category: "Concentrazione",
    title: "Samatha · Attenzione Sostenuta",
    subtitle: "Affina la nitidezza mentale osservando le sfumature sottili del respiro senza interruzioni.",
    durationsMin: [10, 15, 20],
    defaultDurationMin: 12,
    postureTip: "Colonna allineata in asse verticale, mento leggermente rientrato, mani in grembo con pollici che si sfiorano.",
    scienceNote: "La pratica focalizzata continuativa aumenta la connettività del Default Mode Network e riduce i micro-cali di attenzione.",
    whenToUse: "Prima di una sessione di studio profondo, progettazione o preparazione esami.",
    defaultSoundscape: "om_drone",
    accent: "neon",
    cues: [
      { atPct: 0, title: "Stabilizzazione iniziale", guidance: "Allinea la postura e fai tre respiri pieni. Rilascia ogni fretta di arrivare a un risultato." },
      { atPct: 0.14, title: "Risoluzione sensoriale", guidance: "Restringi il fuoco all'ingresso delle narici. Nota temperatura, attrito e pausa tra inspirazione ed espirazione." },
      { atPct: 0.36, title: "Vigilanza periferica", guidance: "Mantieni il respiro nitido al centro mentre lasci sullo sfondo la consapevolezza dell'ambiente (anti-torpore)." },
      { atPct: 0.62, title: "Sottigliezza e calma", guidance: "Cogli l'esatto istante in cui l'attenzione inizia a deviare e riportala prima che diventi una storia mentale." },
      { atPct: 0.86, title: "Integrazione", guidance: "Espandi gradualmente lo sguardo interiore a tutto il corpo, mantenendo questa limpidezza stabile." },
    ],
  },
  {
    id: "nsdr_recovery",
    level: "intermediate",
    category: "Recupero neurale",
    title: "NSDR / Yoga Nidra · Recupero",
    subtitle: "Riposo profondo da sveglio per rigenerare attenzione, memoria di lavoro e tono muscolare.",
    durationsMin: [10, 15, 20],
    defaultDurationMin: 15,
    postureTip: "Sdraiato supino in posizione comoda (Savasana), palmi verso l'alto, occhi chiusi, cuscino sotto le ginocchia se utile.",
    scienceNote: "Protocolli NSDR (Non-Sleep Deep Rest) riducono cortisolo percepito e aiutano a ripristinare i livelli di dopamina striatale post-sforzo.",
    whenToUse: "Nel pomeriggio dopo blocchi intensi di studio, dopo una notte corta o post-allenamento.",
    defaultSoundscape: "binaural_theta",
    accent: "bia",
    cues: [
      { atPct: 0, title: "Soglia di quiete", guidance: "Chiudi gli occhi e fissa un'intenzione semplice: 'Questo tempo serve esclusivamente a ricaricare il mio sistema nervoso'." },
      { atPct: 0.12, title: "Doppio sospiro di scarico", guidance: "Esegui tre sospiri fisiologici: doppio inspiro nasale seguito da lunga espirazione dalla bocca.", breathHint: "Doppio in · lungo out" },
      { atPct: 0.28, title: "Rotazione rapida lato destro", guidance: "Sfiora rapidamente con l'attenzione pollice destro, dita, polso, avambraccio, spalla, fianco, gamba e piede destro." },
      { atPct: 0.48, title: "Rotazione rapida lato sinistro", guidance: "Ora lato sinistro: mano, braccio, spalla, fianco, coscia, ginocchio, polpaccio e dita del piede sinistro." },
      { atPct: 0.68, title: "Respiro e peso", guidance: "Senti insieme entrambi gli emisferi del corpo sprofondare. Osserva il silenzio tra la fine dell'espiro e il nuovo inspiro." },
      { atPct: 0.88, title: "Emersione lucida", guidance: "Riporta energia nelle dita, fai un respiro vitale e riapri gli occhi pronto a ripartire con calma." },
    ],
  },
  {
    id: "rain_emotions",
    level: "intermediate",
    category: "Intelligenza emotiva",
    title: "Protocollo RAIN · Ansia & Pressione",
    subtitle: "Strumento clinico-contemplativo per attraversare ansia, insicurezza o blocco senza subirli.",
    durationsMin: [8, 12, 15],
    defaultDurationMin: 10,
    postureTip: "Seduto stabile con una mano sul petto o sull'addome solo se ti aiuta a restare ancorato.",
    scienceNote: "RAIN trasforma l'evitamento esperienziale in osservazione somatica, interrompendo il loop di amplificazione dell'ansia.",
    whenToUse: "Prima di un esame importante, nei giorni di rimuginio alto o di forte pressione personale.",
    defaultSoundscape: "warm_rain",
    accent: "warn",
    cues: [
      { atPct: 0, title: "Preparazione", guidance: "Rallenta il respiro. Porta alla mente una tensione leggera o moderata che senti oggi, senza esagerarla." },
      { atPct: 0.16, title: "R · Riconosci", guidance: "Dai un nome onesto a ciò che c'è adesso: 'Questa è pressione', 'C'è inquietudine', 'C'è stanchezza'." },
      { atPct: 0.36, title: "A · Accetta che esista", guidance: "Smetti per un minuto di lottare contro questa sensazione. Dille mentalmente: 'Posso stare con questo per qualche respiro'." },
      { atPct: 0.56, title: "I · Indaga nel corpo", guidance: "Dove la senti fisicamente? Gola, petto, stomaco? È calda, stretta, pulsante, pesante? Osservala da scienziato curioso." },
      { atPct: 0.78, title: "N · Non-identificazione", guidance: "Nota che la sensazione è un evento che passa dentro la tua consapevolezza — non è chi sei. Lasciala respirare e dissolversi." },
    ],
  },
  {
    id: "athlete_visualization",
    level: "intermediate",
    category: "Performance",
    title: "Visualizzazione Performance & Focus",
    subtitle: "Prova mentale multi-sensoriale per eseguire allenamenti, esami e sfide con calma e lucidità.",
    durationsMin: [8, 12, 15],
    defaultDurationMin: 10,
    postureTip: "Seduto eretto, sguardo chiuso ma mente vigile e sveglia (non assopita).",
    scienceNote: "La visualizzazione vivida in prima persona attiva parzialmente gli stessi circuiti premotori dell'esecuzione reale.",
    whenToUse: "La mattina di una sessione chiave, di una gara o di un esame orale/scritto.",
    defaultSoundscape: "om_drone",
    accent: "gain",
    cues: [
      { atPct: 0, title: "Calibrazione fisiologica", guidance: "Tre respiri regolari 4-4-4-4 per abbassare l'eccesso di adrenalina e accendere nitidezza.", breathHint: "Box 4-4-4-4" },
      { atPct: 0.2, title: "Scena in prima persona", guidance: "Visualizza l'ambiente della prova attraverso i tuoi occhi: luce, suoni, appoggio dei piedi, postura pronta." },
      { atPct: 0.44, title: "Esecuzione impeccabile", guidance: "Vedi te stesso compiere ogni passo chiave con ritmo fluido, tecnica precisa e mandibola rilassata." },
      { atPct: 0.68, title: "Gestione dell'imprevisto", guidance: "Immagina un piccolo ostacolo o dubbio. Nota come resti calmo, respiri una volta e riprendi subito il controllo." },
      { atPct: 0.86, title: "Ancoraggio", guidance: "Senti la sicurezza tranquilla nel petto. Porta questa stessa presenza nella realtà appena apri gli occhi." },
    ],
  },

  // ── ESPERTO (4) ─────────────────────────────────────────────────────────────
  {
    id: "open_monitoring",
    level: "advanced",
    category: "Consapevolezza aperta",
    title: "Open Monitoring · Presenza Panoramica",
    subtitle: "Nessun singolo oggetto: osserva l'intero flusso di suoni, sensazioni e pensieri come nuvole nel cielo.",
    durationsMin: [15, 20, 30],
    defaultDurationMin: 20,
    postureTip: "Seduta stabile e radicata (loto, mezzo-loto, seiza o sedia senza appoggiare lo schienale se comodo).",
    scienceNote: "L'Open Monitoring riduce la rigidità attentiva favorendo pensiero divergente, regolazione emotiva e bassa reattività.",
    whenToUse: "Pratica quotidiana strutturata quando padroneggi già il ritorno stabile al respiro.",
    defaultSoundscape: "silence",
    accent: "bia",
    cues: [
      { atPct: 0, title: "Base stabile", guidance: "Radica il bacino e allunga la corona della testa. Inizia con pochi minuti di respiro chiaro per raccogliere la mente." },
      { atPct: 0.16, title: "Apertura del campo", guidance: "Sciogli il fuoco ristretto sul respiro. Lascia che l'attenzione diventi vasta come la stanza." },
      { atPct: 0.42, title: "Osservazione senza scelta", guidance: "Un suono, un formicolio, un pensiero: ognuno appare, dura un istante e svanisce da solo. Non trattenere nulla, non spingere via nulla." },
      { atPct: 0.72, title: "Nota chi osserva", guidance: "Quando noti che ti sei perso in una storia, nota anche il silenzio limpido che ha reso possibile accorgersene." },
      { atPct: 0.9, title: "Rientro graduale", guidance: "Torna per tre respiri pieni alle sensazioni fisiche di mani e piedi prima della campana finale." },
    ],
  },
  {
    id: "vipassana_equanimity",
    level: "advanced",
    category: "Introspezione sottile",
    title: "Vipassana · Scansione & Equanimità",
    subtitle: "Indagine precisa delle micro-sensazioni corporee osservandone l'impermanenza senza reagire.",
    durationsMin: [20, 30, 45],
    defaultDurationMin: 25,
    postureTip: "Postura ferma ma sostenibile per l'intera durata. Riduci al minimo i micro-movimenti non necessari.",
    scienceNote: "Allenare equanimità di fronte al disagio lieve scollega la percezione sensoriale dalla risposta automatica di avversione.",
    whenToUse: "Sessioni profonde del mattino o del weekend per consolidare disciplina e stabilità.",
    defaultSoundscape: "silence",
    accent: "warn",
    cues: [
      { atPct: 0, title: "Anapana preparatoria", guidance: "Affila l'attenzione nella zona del labbro superiore e delle narici. Osserva solo il contatto dell'aria pura." },
      { atPct: 0.18, title: "Scansione sottile discendente", guidance: "Scendi millimetro per millimetro dalla sommità del capo, viso, spalle, braccia, tronco, gambe. Nota vibrazione, calore, densità o assenza di sensazione." },
      { atPct: 0.46, title: "Scansione ascendente", guidance: "Risali dai piedi verso la testa con lo stesso passo equanime: né attrazione per ciò che piace, né avversione per il fastidio." },
      { atPct: 0.72, title: "Impermanenza (Anicca)", guidance: "Osserva una sensazione intensa senza etichettarla come 'dolore' o 'fastidio': cogline il mutamento continuo istante per istante." },
      { atPct: 0.9, title: "Equanimità conclusiva", guidance: "Riposa nella percezione aperta e immobile del corpo intero fino ai tre rintocchi finali." },
    ],
  },
  {
    id: "metta_advanced",
    level: "advanced",
    category: "Stabilità relazionale",
    title: "Metta · Benevolenza & De-corazzamento",
    subtitle: "Pratica classica per sciogliere cinismo, rabbia residua e durezza autocritica mantenendo forza interiore.",
    durationsMin: [15, 20, 30],
    defaultDurationMin: 20,
    postureTip: "Seduta eretta e aperta, sterno libero, spalle larghe e morbide.",
    scienceNote: "Studi longitudinali mostrano che la meditazione Metta aumenta tono vagale, resilienza emotiva e affetto positivo sostenuto.",
    whenToUse: "Nei periodi di conflitto, stanchezza relazionale o eccessivo perfezionismo verso te stesso.",
    defaultSoundscape: "om_drone",
    accent: "gain",
    cues: [
      { atPct: 0, title: "Presenza nel petto", guidance: "Rallenta il respiro e porta attenzione allo spazio attorno allo sterno. Non forzare emozioni artificiali: coltiva solo l'intenzione." },
      { atPct: 0.18, title: "Verso te stesso", guidance: "Ripeti mentalmente con sincerità: 'Possa io stare al sicuro. Possa io avere lucidità e pace. Possa io vivere con forza gentile'." },
      { atPct: 0.38, title: "Persona cara o neutra", guidance: "Richiama una persona cara e poi una persona neutra incontrata oggi. Estendi la stessa augurante stabilità senza aspettative." },
      { atPct: 0.62, title: "Sfida o attrito", guidance: "Se ti senti saldo, richiama una situazione difficile recente. Riconosci la comune vulnerabilità umana e sciogli la contrazione." },
      { atPct: 0.84, title: "Irradiazione ampia", guidance: "Lascia che il senso di apertura includa tutti gli esseri presenti nello spazio intorno a te e oltre." },
    ],
  },
  {
    id: "zen_silent_timer",
    level: "advanced",
    category: "Pratica autonoma",
    title: "Silenzio Puro · Timer Zen Pro",
    subtitle: "Spazio silenzioso puro con campane tibetane personalizzabili per la tua pratica Zazen o autonoma.",
    durationsMin: [10, 15, 20, 30, 45, 60],
    defaultDurationMin: 20,
    postureTip: "Zazen: bacino lievemente sollevato su cuscino/zafu, ginocchia stabili, colonna dritta, occhi socchiusi a 45° sul pavimento.",
    scienceNote: "La pratica non guidata sviluppa autoregolazione intrinseca, memoria di lavoro sostenuta e autonomia contemplativa.",
    whenToUse: "Quando desideri totale silenzio con la precisione di campane tibetane d'inizio, intervallo e fine.",
    defaultSoundscape: "silence",
    accent: "neon",
    isSilentTimer: true,
    cues: [
      { atPct: 0, title: "Silenzio", guidance: "Solo seduta, postura e presenza. Lascia che le campane custodiscano il tempo al posto tuo." },
    ],
  },
]

export interface ResolvedMeditationStep {
  index: number
  startSec: number
  endSec: number
  title: string
  guidance: string
  breathHint?: string
}

/** Converte le percentuali dei cue in secondi esatti per la durata scelta. */
export function resolveMeditationTimeline(program: MeditationProgram, totalSec: number): ResolvedMeditationStep[] {
  const safeTotal = Math.max(30, totalSec)
  const sorted = [...program.cues].sort((a, b) => a.atPct - b.atPct)
  if (sorted.length === 0) {
    return [{ index: 0, startSec: 0, endSec: safeTotal, title: program.title, guidance: program.subtitle }]
  }
  return sorted.map((cue, idx) => {
    const startSec = Math.round(cue.atPct * safeTotal)
    const nextPct = sorted[idx + 1]?.atPct ?? 1
    const endSec = Math.max(startSec + 1, Math.round(nextPct * safeTotal))
    return {
      index: idx,
      startSec,
      endSec: idx === sorted.length - 1 ? safeTotal : endSec,
      title: cue.title,
      guidance: cue.guidance,
      breathHint: cue.breathHint,
    }
  })
}

export function getActiveMeditationStep(timeline: ResolvedMeditationStep[], elapsedSec: number) {
  if (timeline.length === 0) return { current: null, next: null, phaseProgress: 0 }
  const clamped = Math.max(0, elapsedSec)
  let currentIdx = 0
  for (let i = 0; i < timeline.length; i++) {
    if (clamped >= timeline[i].startSec) currentIdx = i
  }
  const current = timeline[currentIdx]
  const next = timeline[currentIdx + 1] ?? null
  const dur = Math.max(1, current.endSec - current.startSec)
  const phaseProgress = Math.max(0, Math.min(1, (clamped - current.startSec) / dur))
  return { current, next, phaseProgress }
}

/** Restituisce i secondi esatti in cui far suonare le campane intermedie (esclusi 0 e totalSec). */
export function computeIntervalBellSeconds(totalSec: number, interval: MeditationIntervalBell): number[] {
  const safe = Math.floor(totalSec)
  if (safe < 120 || interval === "none") return []
  if (interval === "halfway") return [Math.floor(safe / 2)]
  const step = interval === "every_5m" ? 300 : 600
  const bells: number[] = []
  for (let t = step; t < safe - 15; t += step) bells.push(t)
  return bells
}

const MED_TAG_RE = /^\[MEDITATION:(beginner|intermediate|advanced):([a-z0-9_-]+):([^\]]+)\]\s*(.*)$/s

export function encodeMeditationNote(
  meta: { level: MeditationLevel; programId: string; title: string },
  userNote?: string | null,
): string {
  const cleanTitle = meta.title.replace(/[[\]]/g, "")
  const header = `[MEDITATION:${meta.level}:${meta.programId}:${cleanTitle}]`
  const tail = userNote?.trim()
  return tail ? `${header} ${tail}` : header
}

export interface ParsedMeditationSession {
  level: MeditationLevel
  programId: string
  title: string
  userNote: string | null
  durationSec: number
  anxietyBefore: number | null
  anxietyAfter: number | null
  completedAt: string
}

export function parseMeditationSession(session: {
  protocol: string
  duration_sec: number
  anxiety_before: number | null
  anxiety_after: number | null
  notes?: string | null
  completed_at?: string
}): ParsedMeditationSession | null {
  const note = session.notes ?? ""
  const match = MED_TAG_RE.exec(note)
  if (match) {
    return {
      level: match[1] as MeditationLevel,
      programId: match[2],
      title: match[3].trim(),
      userNote: match[4]?.trim() || null,
      durationSec: session.duration_sec,
      anxietyBefore: session.anxiety_before,
      anxietyAfter: session.anxiety_after,
      completedAt: session.completed_at ?? "",
    }
  }
  if (session.protocol.startsWith("meditation_")) {
    const rawLevel = session.protocol.replace("meditation_", "")
    const level: MeditationLevel =
      rawLevel === "beginner" || rawLevel === "intermediate" || rawLevel === "advanced" ? rawLevel : "intermediate"
    return {
      level,
      programId: "zen_silent_timer",
      title: `Meditazione · ${MEDITATION_LEVELS[level].label}`,
      userNote: note.trim() || null,
      durationSec: session.duration_sec,
      anxietyBefore: session.anxiety_before,
      anxietyAfter: session.anxiety_after,
      completedAt: session.completed_at ?? "",
    }
  }
  return null
}

function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number)
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + delta))
  return dt.toISOString().slice(0, 10)
}

export function extractMeditationStats(
  sessions: Array<{
    protocol: string
    duration_sec: number
    anxiety_before: number | null
    anxiety_after: number | null
    notes?: string | null
    completed_at?: string
  }>,
  todayIso?: string,
) {
  const recent = sessions
    .map(parseMeditationSession)
    .filter((x): x is ParsedMeditationSession => x !== null)

  const totalSessions = recent.length
  const totalMinutes = Math.round(recent.reduce((sum, s) => sum + s.durationSec, 0) / 60)

  const deltas = recent
    .filter((s) => s.anxietyBefore != null && s.anxietyAfter != null)
    .map((s) => (s.anxietyBefore as number) - (s.anxietyAfter as number))
  const avgTensionDrop = deltas.length > 0 ? deltas.reduce((a, b) => a + b, 0) / deltas.length : null

  // Calcola serie consecutiva di giorni (oggi o ieri come punto di partenza)
  const days = new Set(recent.map((s) => s.completedAt.slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
  let streakDays = 0
  if (days.size > 0) {
    const baseToday = todayIso ?? new Date().toISOString().slice(0, 10)
    let cursor = days.has(baseToday) ? baseToday : days.has(shiftDay(baseToday, -1)) ? shiftDay(baseToday, -1) : null
    while (cursor && days.has(cursor)) {
      streakDays += 1
      cursor = shiftDay(cursor, -1)
    }
  }

  return { totalSessions, totalMinutes, streakDays, avgTensionDrop, recent }
}
