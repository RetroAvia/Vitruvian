/**
 * Motore Meditazione puro (Principiante · Intermedio · Esperto).
 * Zero dipendenze React/DOM/Supabase: 100% testabile in isolamento.
 * Include:
 *  - Opzione "Occhi aperti, sguardo morbido" e "Occhi chiusi" su tutte le pratiche
 *  - Regole anti-sobbalzo (rientri morbidi, check-in intermedi su pause lunghe,
 *    chiusura graduale senza campana finale per la De-attivazione Serale)
 *  - Percorsi guidati 7 / 14 / 30 giorni
 *  - Consigli automatici per 5 momenti della giornata
 *  - Check pre/post 1–10 (stress, focus, sonno) retrocompatibile con DB 1–5
 *  - Statistiche di costanza non punitive (7gg / 30gg / ultimi 14 giorni)
 */

export type MeditationLevel = "beginner" | "intermediate" | "advanced"

export type MeditationEyeMode = "open_soft" | "closed"

export type MeditationSoundscapeId =
  | "silence"
  | "breath_harmony"
  | "warm_rain"
  | "ocean_waves"
  | "om_drone"
  | "binaural_theta"

export type MeditationIntervalBell = "none" | "halfway" | "every_5m" | "every_10m"

export type MeditationMomentId =
  | "pre_study"
  | "post_workout"
  | "evening_sleep"
  | "after_conflict"
  | "pre_exam"

export interface MeditationPhaseCue {
  /** Posizione relativa nella sessione (0..0.99) */
  atPct: number
  title: string
  guidance: string
  breathHint?: string
  /** Clip audio esplicita (es. clip condivisa riutilizzabile). Se assente usa `${programId}_${idx}`. */
  clipId?: string
  /** Inserita solo in modalità occhi aperti / sguardo morbido */
  openEyesOnly?: boolean
  /** Risolve automaticamente il testo e la clip in base a occhi aperti / chiusi */
  useEyeModeClose?: boolean
  /** Se true, precede il rientro vocale con segnale morbido e frase di rientro (default: true per idx > 0) */
  isReentry?: boolean
  /** Moltiplicatore volume relativo (es. dissolvenza vocale serale) */
  volumeMultiplier?: number
  /** Ritmo respiro suggerito per sincronizzare feedback visivo/audio */
  breathCycle?: { inhaleSec: number; exhaleSec: number }
}

export interface MeditationProgram {
  id: string
  level: MeditationLevel
  category: string
  title: string
  subtitle: string
  durationsMin: number[]
  defaultDurationMin: number
  shortDurationMin: number
  fullDurationMin: number
  recommendedDurationLabel: string
  postureTip: string
  scienceNote: string
  whenToUse: string
  goalAndBenefit: string
  normalToFeel: string
  commonMistakes: string
  progressionNext?: { programId: string; label: string; why: string }
  momentTags: MeditationMomentId[]
  defaultSoundscape: MeditationSoundscapeId
  accent: "neon" | "gain" | "warn" | "bia"
  isSilentTimer?: boolean
  disableEndBellByDefault?: boolean
  recommendOpenEyes?: boolean
  cues: MeditationPhaseCue[]
}

/* ── Testi condivisi riutilizzabili (1 sola generazione Gemini, riusati ovunque) ── */

export const SHARED_MEDITATION_TEXTS = {
  prep_eyes_open: {
    title: "Preparazione · Sguardo morbido",
    text: "Trova una posizione comoda e tieni una luce tenue intorno a te. Lascia gli occhi aperti, con lo sguardo morbido rivolto verso il basso su un punto fermo e neutro. Appoggia bene la schiena e i piedi, lascia scendere le spalle e fai un respiro lento per entrare con calma nella pratica.",
  },
  prep_eyes_closed: {
    title: "Preparazione · Occhi chiusi",
    text: "Trova una posizione comoda in cui ti senti sostenuto e al sicuro. Quando ti senti pronto, puoi lasciare abbassare dolcemente le palpebre, oppure tenere lo sguardo socchiuso e rilassato. Appoggia bene i piedi, lascia scendere le spalle e fai un respiro lento per arrivare qui.",
  },
  reentry_calm_1: {
    title: "Rientro dolce",
    text: "E ora, con molta calma, riporta dolcemente l'attenzione alla mia voce.",
  },
  reentry_calm_2: {
    title: "Ritorno tranquillo",
    text: "Senza fretta, fai un respiro morbido e torna pure qui.",
  },
  reentry_calm_3: {
    title: "Ripresa morbida",
    text: "Con dolcezza, riporta l'ascolto a questo momento.",
  },
  anchor_room_1: {
    title: "Ancoraggio alla stanza",
    text: "Con gli occhi aperti e lo sguardo morbido, concediti un attimo per notare l'ambiente reale intorno a te. La luce tranquilla, il profilo familiare della stanza, la porta, il tavolo o il letto dove sei appoggiato. Tutto è calmo e fermo. Senti di nuovo il peso del corpo sul sostegno e il ritmo regolare del tuo respiro.",
  },
  anchor_room_2: {
    title: "Presenza reale e stabile",
    text: "Se senti un po' di allerta o la voglia di controllare intorno, è del tutto normale. Lascia che lo sguardo resti morbido sul tuo punto fermo, nota la stabilità del pavimento sotto i piedi e l'aria che entra ed esce con calma. Sei al sicuro nella tua stanza.",
  },
  mid_presence_gentle: {
    title: "Pausa di presenza",
    text: "Se la mente si è spostata su qualche pensiero o elenco di cose da fare, nessun problema. Riprendi con calma dal prossimo respiro, lasciando scendere ancora un po' le spalle.",
  },
  close_eyes_open: {
    title: "Chiusura dolce · Sguardo morbido",
    text: "Stiamo arrivando alla conclusione. Lascia andare ogni conteggio o sforzo e torna al tuo respiro naturale. Fai qualche respiro comodo, lascia che lo sguardo si riallarghi piano alla stanza intorno a te, muovi leggermente le dita di mani e piedi e riprendi con calma quando ti senti pronto.",
  },
  close_eyes_closed: {
    title: "Chiusura dolce · Occhi chiusi",
    text: "Stiamo arrivando alla conclusione. Lascia andare ogni conteggio o sforzo e torna al tuo respiro naturale. Senti di nuovo il peso del corpo e i suoni tranquilli della stanza. Quando ti senti pronto, muovi lentamente le dita, fai un respiro comodo e riapri gli occhi con calma.",
  },
} as const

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
    guidanceDensity: "Guida continua e morbida",
    description:
      "Spiegazioni chiare passo dopo passo: cosa fare, perché funziona, cosa è normale sentire e come rientrare con calma senza sobbalzi né pressione.",
  },
  intermediate: {
    id: "intermediate",
    label: "Intermedio",
    badge: "Consolidamento",
    durationRange: "8–20 min",
    guidanceDensity: "Guida essenziale con rientri dolci",
    description:
      "Stabilità attentiva (Samatha), recupero neurale (NSDR), protocollo RAIN per ansia e pressione, e visualizzazione lucida per performance e focus.",
  },
  advanced: {
    id: "advanced",
    label: "Esperto",
    badge: "Padronanza",
    durationRange: "10–60 min",
    guidanceDensity: "Spazio ampio e silenzio caldo",
    description:
      "Consapevolezza panoramica (Open Monitoring), scansione sottile Vipassana, benevolenza Metta e Timer Zen silenzioso personalizzabile.",
  },
}

export const MEDITATION_SOUNDSCAPES: Array<{
  id: MeditationSoundscapeId
  label: string
  description: string
  headphonesRecommended?: boolean
}> = [
  {
    id: "breath_harmony",
    label: "Respiro armonico",
    description: "Suono morbido che sale sull'inspiro (4s) e scende sull'espiro (6s).",
  },
  { id: "warm_rain", label: "Pioggia morbida", description: "Rumore rosa filtrato, costante e rilassante." },
  { id: "ocean_waves", label: "Onde lente", description: "Ciclo dolce da 10s sincronizzato con l'espirazione." },
  { id: "om_drone", label: "Bordone 136 Hz", description: "Risonanza calda e continua (tono Om molto morbido)." },
  {
    id: "binaural_theta",
    label: "Theta 6 Hz",
    description: "Battimento binaurale 200/206 Hz per recupero profondo.",
    headphonesRecommended: true,
  },
  { id: "silence", label: "Silenzio caldo", description: "Fondo di stanza bassissimo nelle pratiche guidate (zero vuoto brusco)." },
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
    subtitle: "Impara a usare il respiro come punto di appoggio semplice, calmo e sempre disponibile.",
    durationsMin: [3, 5, 8],
    defaultDurationMin: 5,
    shortDurationMin: 3,
    fullDurationMin: 8,
    recommendedDurationLabel: "5 min al mattino o prima dello studio",
    postureTip:
      "Seduto comodo con schiena appoggiata ma diritta, piedi stabili a terra, mani rilassate sulle cosce. Occhi aperti con sguardo morbido in basso oppure chiusi: entrambe le scelte sono ottime.",
    scienceNote:
      "Allenare il ritorno dolce al respiro rinforza l'attenzione volontaria (corteccia prefrontale) e riduce il circolo automatico dei pensieri ripetitivi.",
    whenToUse: "Per iniziare a meditare, prima dello studio o quando senti la mente dispersa.",
    goalAndBenefit:
      "Acquisire stabilità mentale: notare prima quando la testa parte altrove e saperla riportare indietro con calma, senza sforzo.",
    normalToFeel:
      "È normalissimo distrarsi ogni 10–20 secondi, sentire il respiro un po' meccanico all'inizio o avere impazienza. Non è un errore: fa parte della pratica.",
    commonMistakes:
      "Forzare il respiro profondo, cercare di svuotare la testa a forza o innervosirsi quando ci si distrae.",
    progressionNext: {
      programId: "samatha_focus",
      label: "Samatha · Attenzione Sostenuta",
      why: "Quando riesci a fare 8 min restando sereno nel ritorno al respiro, sei pronto per affinare l'attenzione continua.",
    },
    momentTags: ["pre_study", "pre_exam"],
    defaultSoundscape: "breath_harmony",
    accent: "neon",
    recommendOpenEyes: true,
    cues: [
      {
        atPct: 0,
        title: "Postura e appoggio",
        guidance:
          "Cominciamo dal corpo, perché è la strada più semplice per calmare la testa. Senti il peso del bacino sulla sedia o sul cuscino e i piedi ben appoggiati. Lascia scendere le spalle di un centimetro e ammorbidisci la mandibola. Fai due espirazioni lente: è il segnale che per qualche minuto puoi abbassare la guardia.",
        breathHint: "Due espirazioni lente",
        isReentry: false,
      },
      {
        atPct: 0.19,
        title: "Scegli la tua ancora fisica",
        guidance:
          "Ora porta l'attenzione al respiro, senza cercare di cambiarlo o farlo perfetto. Scegli un punto chiaro dove lo senti meglio: l'aria fresca alle narici, il petto che si apre, oppure l'addome che si muove. Quello è il tuo punto di appoggio. Se all'inizio il respiro ti sembra un po' corto o strano perché lo stai osservando, è del tutto normale: lascialo assestare da solo.",
        breathHint: "Respiro naturale",
        breathCycle: { inhaleSec: 4, exhaleSec: 6 },
      },
      {
        atPct: 0.42,
        title: "Conteggio leggero da 1 a 5",
        guidance:
          "Per aiutare la mente a restare presente, conta mentalmente uno alla fine della prossima espirazione, due a quella dopo, fino a cinque, poi ricomincia da uno. Non è una gara a non distrarti mai: il conteggio serve solo a darti un ritmo calmo e regolare.",
        breathHint: "Conta 1–5 sull'espiro",
      },
      {
        atPct: 0.65,
        title: "Quando la mente vaga",
        guidance:
          "È normalissimo che arrivino pensieri, impegni o rumori: la mente fa il suo lavoro. Ogni volta che ti accorgi di esserti distratto, non giudicarti e non spazientirti. Proprio quell'istante in cui te ne accorgi è l'allenamento vero. Riconosci con calma che eri altrove e torna al respiro successivo.",
      },
      {
        atPct: 0.86,
        title: "Chiusura dolce",
        guidance: SHARED_MEDITATION_TEXTS.close_eyes_open.text,
        useEyeModeClose: true,
        isReentry: false,
      },
    ],
  },
  {
    id: "body_scan_basic",
    level: "beginner",
    category: "Rilascio fisico",
    title: "Body Scan Rilascio Tensioni",
    subtitle: "Una scansione calma dalla testa ai piedi per accorgerti dove trattieni tensione e lasciarla andare.",
    durationsMin: [5, 8, 10],
    defaultDurationMin: 8,
    shortDurationMin: 5,
    fullDurationMin: 10,
    recommendedDurationLabel: "8 min dopo allenamento o ore al PC",
    postureTip:
      "Sdraiato comodo con braccia leggermente aperte, oppure seduto con schiena sostenuta. A occhi aperti con luce tenue puoi guardare morbidamente un punto neutro sul soffitto o davanti a te.",
    scienceNote:
      "Rilassare volontariamente viso, spalle e diaframma abbinando un'espirazione lenta disattiva il segnale fisico di allerta nel sistema nervoso autonomo.",
    whenToUse: "Dopo palestra, dopo molte ore seduto o quando avverti spalle, collo o mandibola tesi.",
    goalAndBenefit:
      "Riconoscere le contratture invisibili da stress e scaricarle prima che si trasformino in stanchezza o agitazione mentale.",
    normalToFeel:
      "È normale non sentire molto in alcune parti del corpo, oppure sentire formicolii, calore o pesantezza. Osserva semplicemente ciò che c'è.",
    commonMistakes:
      "Aspettarsi di diventare completamente molli in pochi secondi o saltare da una zona all'altra con fretta.",
    progressionNext: {
      programId: "nsdr_recovery",
      label: "NSDR / Yoga Nidra · Recupero",
      why: "Il passo naturale successivo per un recupero neurale profondo guidato su entrambi i lati del corpo.",
    },
    momentTags: ["post_workout", "evening_sleep"],
    defaultSoundscape: "ocean_waves",
    accent: "gain",
    recommendOpenEyes: true,
    cues: [
      {
        atPct: 0,
        title: "Contatto e sostegno",
        guidance:
          "Lo stress spesso resta nascosto nei muscoli anche quando crediamo di essere fermi. Senti il contatto della schiena, delle gambe e dei piedi con il sostegno sotto di te. Non devi tenere su nulla in questo momento: lascia che il peso si scarichi lentamente verso il basso.",
        isReentry: false,
      },
      {
        atPct: 0.16,
        title: "Viso, fronte e mandibola",
        guidance:
          "Porta un'attenzione leggera al viso. Distendi la fronte e lo spazio tra le sopracciglia. Stacca appena i denti l'uno dall'altro e lascia che la lingua riposi morbida sul fondo della bocca. Spesso la vigilanza si concentra proprio qui: basta notarla per iniziare a scioglierla.",
      },
      {
        atPct: 0.34,
        title: "Collo, spalle e braccia",
        guidance:
          "Scendi ora al collo e alle spalle. Senza forzare, nota se sono sollevate o rigide. Alla prossima espirazione lasciale scivolare leggermente verso il basso, insieme alle braccia e ai gomiti. Se senti un po' di rigidità o formicolio, è normale: non devi eliminare tutto subito, basta dare spazio.",
        breathHint: "Espira morbido",
        breathCycle: { inhaleSec: 4, exhaleSec: 6 },
      },
      {
        atPct: 0.53,
        title: "Torace, pancia e mani",
        guidance:
          "Sposta l'attenzione al torace e all'addome. Lascia che la pancia si ammorbidisca e segua il respiro con naturalezza. Senti anche le mani: il palmo, le dita, la temperatura. Se intanto parte un pensiero, lascialo passare e torna semplicemente alla sensazione fisica di questa zona.",
      },
      {
        atPct: 0.72,
        title: "Bacino, gambe e piedi",
        guidance:
          "Scendi al bacino, alle cosce, ai polpacci e fino alle piante dei piedi. Immagina di spegnere una piccola luce di tensione in ogni muscolo che incontri. Ora percepisci il corpo intero insieme, più disteso e sostenuto dal respiro.",
      },
      {
        atPct: 0.88,
        title: "Chiusura dolce",
        guidance: SHARED_MEDITATION_TEXTS.close_eyes_open.text,
        useEyeModeClose: true,
        isReentry: false,
      },
    ],
  },
  {
    id: "stress_labeling",
    level: "beginner",
    category: "Regolazione rapida",
    title: "Reset Anti-Stress & Etichettatura",
    subtitle: "Dai un nome semplice a suoni, pensieri e tensioni per ridurne subito la spinta emotiva.",
    durationsMin: [4, 6, 10],
    defaultDurationMin: 6,
    shortDurationMin: 4,
    fullDurationMin: 10,
    recommendedDurationLabel: "4–6 min dopo una discussione o picco di stress",
    postureTip:
      "Seduto eretto ma comodo anche su una sedia da scrivania, piedi ben appoggiati a terra. Ottima a occhi aperti con sguardo morbido davanti a te.",
    scienceNote:
      "Dare una parola neutra a un pensiero o a uno stato fisico (affect labeling) abbassa l'attività reattiva dell'amigdala e riattiva il controllo lucido.",
    whenToUse: "Dopo una discussione tesa, quando hai troppe cose aperte in testa o prima di un esame.",
    goalAndBenefit:
      "Creare uno spazio di respiro tra ciò che succede e come reagisci, passando dalla confusione a un passo concreto e tranquillo.",
    normalToFeel:
      "Può sembrare ripetitivo nominare i pensieri più volte: è proprio così che funziona. Ogni volta che etichetti e torni, togli carburante alla tensione.",
    commonMistakes:
      "Mettersi a discutere col pensiero, etichettare con parole dure o giudicanti, o pretendere che lo stress sparisca di colpo.",
    progressionNext: {
      programId: "rain_emotions",
      label: "Protocollo RAIN · Ansia & Pressione",
      why: "Approfonduce l'etichettatura trasformandola in un protocollo completo per attraversare ansia e pressione.",
    },
    momentTags: ["after_conflict", "pre_exam", "pre_study"],
    defaultSoundscape: "warm_rain",
    accent: "warn",
    recommendOpenEyes: true,
    cues: [
      {
        atPct: 0,
        title: "Pausa intenzionale",
        guidance:
          "Fermiamoci un attimo. Per questi pochi minuti non devi risolvere alcun problema né decidere nulla. Concedi al sistema nervoso una tregua reale. Fai un'espirazione lunga e lenta, lasciando scendere le spalle.",
        breathHint: "Espira lungo",
        isReentry: false,
      },
      {
        atPct: 0.21,
        title: "Ascolto dei suoni esterni",
        guidance:
          "Iniziamo allenando la distanza da ciò che ci distrae. Ascolta i suoni intorno a te, vicini o lontani, senza analizzarli. Quando ne noti uno, chiamalo mentalmente con una sola parola calma: suono. Poi torna subito al respiro.",
      },
      {
        atPct: 0.45,
        title: "Dai un nome a pensieri e tensioni",
        guidance:
          "Ora fai la stessa cosa con ciò che passa nella mente. Se arriva una preoccupazione, una lista di cose da fare o un po' di agitazione, non discuterci: dagli un nome semplice e neutro, come pensiero, pianificazione, oppure tensione. Dare un nome a ciò che senti riduce subito la sua presa emotiva, ed è normale doverlo ripetere più volte.",
      },
      {
        atPct: 0.69,
        title: "Ritorno alla base e chiarezza",
        guidance:
          "Dopo ogni etichetta, torna con calma al contatto dei piedi a terra e all'aria che esce lentamente dal naso. Qui e ora sei stabile. Chiediti senza fretta qual è l'unica cosa davvero utile da fare dopo questa pausa, e lascia da parte il resto.",
      },
      {
        atPct: 0.87,
        title: "Chiusura dolce",
        guidance: SHARED_MEDITATION_TEXTS.close_eyes_open.text,
        useEyeModeClose: true,
        isReentry: false,
      },
    ],
  },
  {
    id: "sleep_winddown",
    level: "beginner",
    category: "Sonno",
    title: "De-attivazione Serale Pre-Sonno",
    subtitle: "Accompagna respiro, corpo e stanza verso la quiete della notte — zero campane finali, zero rientri bruschi.",
    durationsMin: [6, 8, 10, 12],
    defaultDurationMin: 10,
    shortDurationMin: 6,
    fullDurationMin: 12,
    recommendedDurationLabel: "10 min a letto con luce calda molto tenue",
    postureTip:
      "Sdraiato comodamente a letto con luce calda soffusa. Se la sera resti vigile a occhi chiusi, tenere gli occhi aperti con sguardo morbido su un punto fermo nella stanza è del tutto normale e consigliato.",
    scienceNote:
      "Allungare l'espirazione rispetto all'inspirazione (4s / 6s) favorisce il rallentamento del battito cardiaco e la transizione verso il sistema parasimpatico.",
    whenToUse: "Negli ultimi minuti prima di dormire, dopo una giornata intensa o se ti senti teso e molto vigile la sera.",
    goalAndBenefit:
      "Abbassare gradualmente il livello di allerta senza forzarti a dormire subito, fino a spegnere la voce con dolcezza e lasciare solo quiete.",
    normalToFeel:
      "Se hai la mente accesa o preferisci lasciare una luce tenue e gli occhi socchiusi/aperti, è assolutamente normale: la sicurezza percepita viene prima di tutto.",
    commonMistakes:
      "Forzarsi ad addormentarsi, controllare l'orologio o restare al buio pesto se questo aumenta il senso di vigilanza.",
    progressionNext: {
      programId: "nsdr_recovery",
      label: "NSDR / Yoga Nidra · Recupero",
      why: "Per rigenerare il sistema nervoso anche durante il pomeriggio senza necessariamente addormentarsi.",
    },
    momentTags: ["evening_sleep"],
    defaultSoundscape: "breath_harmony",
    accent: "bia",
    disableEndBellByDefault: true,
    recommendOpenEyes: true,
    cues: [
      {
        atPct: 0,
        title: "Chiusura serena della giornata",
        guidance:
          "La giornata è finita. Tutto quello che andava affrontato oggi è già alle spalle, e ciò che resta può aspettare tranquillamente domani. Tieni una luce tenue se ti fa sentire più a tuo agio, appoggia bene la testa e la schiena, e lascia che il corpo capisca che ora è il momento di riposare.",
        volumeMultiplier: 0.92,
        isReentry: false,
      },
      {
        atPct: 0.19,
        title: "Respiro lento quattro-sei",
        guidance:
          "Accompagna ora il respiro con un ritmo lento e regolare. Inspira morbido per quattro tempi, poi espira lento per sei tempi, seguendo il suono che scende. Allungare l'espirazione rallenta naturalmente il battito cardiaco e aiuta la mente a uscire dalla modalità di allerta.",
        breathHint: "4s inspira ↑ · 6s espira ↓",
        breathCycle: { inhaleSec: 4, exhaleSec: 6 },
        volumeMultiplier: 0.85,
      },
      {
        atPct: 0.4,
        title: "Orientamento calmo nella stanza e pesantezza",
        guidance:
          "Senti il contatto del letto, il peso del cuscino e della coperta, e la presenza familiare e tranquilla della tua stanza. Se tieni gli occhi aperti con sguardo morbido, nota con calma un punto neutro davanti a te, la porta chiusa, la luce calda. Lascia che palpebre, spalle, bacino e gambe diventino piano piano più pesanti e distesi.",
        volumeMultiplier: 0.78,
      },
      {
        atPct: 0.62,
        title: "Discesa dolce sul respiro",
        guidance:
          "Segui ancora qualche espirazione lenta, scendendo mentalmente da dieci verso uno, senza alcuna fretta. Se perdi il conto o senti arrivare il sonno, è un ottimo segnale: lascia pure andare il conteggio e resta semplicemente nel ritmo calmo del respiro.",
        volumeMultiplier: 0.68,
      },
      {
        atPct: 0.8,
        title: "Saluto e dissolvenza verso il sonno",
        guidance:
          "Stiamo arrivando alla fine, e la mia voce ora si fermerà dolcemente. Non ci saranno altri suoni improvvisi. Rimani ancora un momento nella quiete della tua stanza, poi quando ti senti pronto spegni la luce e lasciati accompagnare nel sonno. Buonanotte.",
        volumeMultiplier: 0.58,
        isReentry: false,
      },
    ],
  },

  // ── INTERMEDIO (4) ──────────────────────────────────────────────────────────
  {
    id: "samatha_focus",
    level: "intermediate",
    category: "Concentrazione",
    title: "Samatha · Attenzione Sostenuta",
    subtitle: "Affina la nitidezza mentale restando sulle sensazioni sottili del respiro con vigilanza rilassata.",
    durationsMin: [10, 15, 20],
    defaultDurationMin: 12,
    shortDurationMin: 5,
    fullDurationMin: 15,
    recommendedDurationLabel: "10–15 min prima di studio profondo",
    postureTip:
      "Colonna allineata ma morbida, mento leggermente rientrato, mani in grembo. Occhi socchiusi o aperti con sguardo morbido basso.",
    scienceNote:
      "La pratica focalizzata continuativa migliora la stabilità attentiva e riduce i micro-cali di concentrazione durante compiti cognitivi lunghi.",
    whenToUse: "Prima di una sessione di studio intenso, progettazione o ripasso esami.",
    goalAndBenefit:
      "Passare dal semplice ritorno al respiro a una presenza nitida, continua e priva di sonnolenza.",
    normalToFeel:
      "Possono comparire momenti di noia o torpore leggero: allargare leggermente la consapevolezza alla stanza aiuta a ritrovare vivacità.",
    commonMistakes:
      "Tendere fronte e occhi per cercare di 'concentrarsi di più', scambiando lo sforzo rigido per attenzione.",
    progressionNext: {
      programId: "open_monitoring",
      label: "Open Monitoring · Presenza Panoramica",
      why: "Una volta costruita stabilità, puoi aprire il campo a suoni, pensieri e sensazioni senza restringere il fuoco.",
    },
    momentTags: ["pre_study", "pre_exam"],
    defaultSoundscape: "om_drone",
    accent: "neon",
    cues: [
      {
        atPct: 0,
        title: "Stabilizzazione iniziale",
        guidance:
          "Allinea la postura con naturalezza e fai tre respiri pieni. Lascia andare ogni fretta di arrivare a un risultato e porta attenzione al contatto del corpo con il sostegno.",
        isReentry: false,
      },
      {
        atPct: 0.16,
        title: "Risoluzione sensoriale",
        guidance:
          "Restringi con delicatezza l'attenzione all'ingresso delle narici. Nota la temperatura dell'aria, la sua direzione e la breve pausa naturale tra inspirazione ed espirazione.",
        breathCycle: { inhaleSec: 4, exhaleSec: 6 },
      },
      {
        atPct: 0.4,
        title: "Vigilanza periferica",
        guidance:
          "Mantieni il respiro nitido al centro mentre lasci sullo sfondo la consapevolezza dell'ambiente e della postura. Questo equilibrio tiene la mente sveglia ma tranquilla.",
      },
      {
        atPct: 0.65,
        title: "Sottigliezza e calma",
        guidance:
          "Cogli il primo istante in cui l'attenzione inizia a scivolare verso un pensiero e riportala dolcemente al respiro prima che diventi una storia lunga.",
      },
      {
        atPct: 0.86,
        title: "Chiusura dolce",
        guidance: SHARED_MEDITATION_TEXTS.close_eyes_open.text,
        useEyeModeClose: true,
        isReentry: false,
      },
    ],
  },
  {
    id: "nsdr_recovery",
    level: "intermediate",
    category: "Recupero neurale",
    title: "NSDR / Yoga Nidra · Recupero",
    subtitle: "Riposo profondo da sveglio per ricaricare attenzione, memoria di lavoro e tono muscolare.",
    durationsMin: [10, 15, 20],
    defaultDurationMin: 15,
    shortDurationMin: 5,
    fullDurationMin: 15,
    recommendedDurationLabel: "10–15 min nel pomeriggio o post-allenamento",
    postureTip:
      "Sdraiato supino in posizione comoda, palmi aperti, cuscino sotto le ginocchia se utile. Occhi chiusi o sguardo morbido nella luce tenue.",
    scienceNote:
      "I protocolli di Non-Sleep Deep Rest abbassano lo stress percepito e aiutano a ripristinare lucidità e prontezza cognitiva dopo sforzo intenso.",
    whenToUse: "Dopo palestra, dopo una notte corta o tra due blocchi lunghi di studio.",
    goalAndBenefit:
      "Ricaricare energie mentali e fisiche in 15 minuti senza la pesantezza di un pisolino troppo lungo.",
    normalToFeel:
      "È normale oscillare tra piena lucidità e una sensazione di corpo molto pesante e calmo, quasi galleggiante.",
    commonMistakes:
      "Controllare continuamente se ci si sta rilassando abbastanza o alzarsi di scatto appena termina la sessione.",
    progressionNext: {
      programId: "vipassana_equanimity",
      label: "Vipassana · Scansione & Equanimità",
      why: "Per trasformare la rotazione corporea in un'osservazione ancora più precisa e consapevole.",
    },
    momentTags: ["post_workout", "evening_sleep"],
    defaultSoundscape: "binaural_theta",
    accent: "bia",
    cues: [
      {
        atPct: 0,
        title: "Soglia di quiete",
        guidance:
          "Scegli se tenere gli occhi chiusi oppure uno sguardo morbido nella luce tenue, e fissa un'intenzione semplice: questo tempo serve solo a ricaricare il mio corpo e il mio sistema nervoso.",
        isReentry: false,
      },
      {
        atPct: 0.14,
        title: "Doppio sospiro di scarico",
        guidance:
          "Esegui tre sospiri fisiologici con calma: un inspiro morbido dal naso, un piccolo sorso d'aria extra e una lunga espirazione rilassata dalla bocca.",
        breathHint: "Doppio in · lungo out",
        breathCycle: { inhaleSec: 4, exhaleSec: 6 },
      },
      {
        atPct: 0.31,
        title: "Rotazione lato destro",
        guidance:
          "Sfiora con attenzione leggera il lato destro del corpo: pollice, dita della mano, polso, avambraccio, spalla, fianco, gamba e piede destro.",
      },
      {
        atPct: 0.52,
        title: "Rotazione lato sinistro",
        guidance:
          "Passa ora con la stessa calma al lato sinistro: mano, polso, braccio, spalla, fianco, coscia, ginocchio, polpaccio e dita del piede sinistro.",
      },
      {
        atPct: 0.72,
        title: "Respiro e peso condiviso",
        guidance:
          "Senti insieme entrambi i lati del corpo appoggiati e pesanti. Osserva la quiete morbida che nasce alla fine di ogni espirazione, senza forzare nulla.",
      },
      {
        atPct: 0.88,
        title: "Chiusura dolce",
        guidance: SHARED_MEDITATION_TEXTS.close_eyes_open.text,
        useEyeModeClose: true,
        isReentry: false,
      },
    ],
  },
  {
    id: "rain_emotions",
    level: "intermediate",
    category: "Intelligenza emotiva",
    title: "Protocollo RAIN · Ansia & Pressione",
    subtitle: "Un percorso chiaro in quattro passi per attraversare ansia, insicurezza o pressione senza farti travolgere.",
    durationsMin: [8, 12, 15],
    defaultDurationMin: 10,
    shortDurationMin: 5,
    fullDurationMin: 12,
    recommendedDurationLabel: "8–12 min nei giorni di pressione o dopo tensioni",
    postureTip:
      "Seduto stabile; se ti aiuta, appoggia una mano sul petto o sull'addome per sentire calore e presenza fisica.",
    scienceNote:
      "RAIN sostituisce la lotta mentale con osservazione corporea curiosa, interrompendo il ciclo di amplificazione dell'ansia.",
    whenToUse: "Prima di un esame importante, dopo una discussione difficile o durante momenti di rimuginio forte.",
    goalAndBenefit:
      "Sentire un'emozione intensa senza esserne sopraffatto, trasformandola in informazione gestibile.",
    normalToFeel:
      "All'inizio la sensazione può sembrare un po' più nitida perché la guardi invece di evitarla: subito dopo tende ad allentarsi.",
    commonMistakes:
      "Scegliere alla prima prova il problema più pesante della propria vita. Parti da una tensione lieve o moderata.",
    progressionNext: {
      programId: "metta_advanced",
      label: "Metta · Benevolenza & De-corazzamento",
      why: "Per sviluppare una stabilità emotiva ancora più solida verso te stesso e nelle relazioni difficili.",
    },
    momentTags: ["after_conflict", "pre_exam"],
    defaultSoundscape: "warm_rain",
    accent: "warn",
    cues: [
      {
        atPct: 0,
        title: "Preparazione e scelta",
        guidance:
          "Rallenta il respiro e porta alla mente una tensione leggera o moderata che senti oggi, senza ingrandirla. Restiamo sul semplice e gestibile.",
        isReentry: false,
      },
      {
        atPct: 0.18,
        title: "R · Riconosci",
        guidance:
          "Dai un nome sincero e tranquillo a ciò che è presente: questa è pressione, c'è inquietudine, oppure c'è stanchezza.",
      },
      {
        atPct: 0.4,
        title: "A · Accetta che esista",
        guidance:
          "Per qualche respiro smetti di combattere contro questa sensazione. Dille mentalmente: posso restare qui insieme a te per un minuto.",
      },
      {
        atPct: 0.63,
        title: "I · Indaga nel corpo",
        guidance:
          "Cerca dove la senti fisicamente: gola, petto o stomaco. Nota se è stretta, calda, pesante o in movimento, osservandola con curiosità tranquilla.",
      },
      {
        atPct: 0.86,
        title: "N · Chiusura e spazio",
        guidance:
          "Ricorda che quella sensazione è un evento passeggero dentro la tua attenzione, non è chi sei. Ora lascia andare la tecnica e torna con calma al respiro e alla stanza.",
      },
    ],
  },
  {
    id: "athlete_visualization",
    level: "intermediate",
    category: "Performance",
    title: "Visualizzazione Performance & Focus",
    subtitle: "Prova mentale lucida e concreta per affrontare esami, allenamenti chiave e momenti importanti con calma.",
    durationsMin: [8, 12, 15],
    defaultDurationMin: 10,
    shortDurationMin: 5,
    fullDurationMin: 12,
    recommendedDurationLabel: "8–10 min prima di un esame o una prova chiave",
    postureTip:
      "Seduto eretto e vigile, mani appoggiate sulle cosce. Puoi immaginare la scena sia a occhi chiusi sia con sguardo morbido su un punto fisso.",
    scienceNote:
      "La visualizzazione in prima persona coinvolge parzialmente gli stessi circuiti motori e attentivi della prova reale, riducendo l'incertezza.",
    whenToUse: "La mattina di un esame, prima di una sessione impegnativa o di una presentazione.",
    goalAndBenefit:
      "Arrivare alla prova con una mente preparata, battito regolare e un piano chiaro anche se compare un piccolo imprevisto.",
    normalToFeel:
      "Non serve vedere immagini perfette come in un film: bastano anche solo la sensazione del ritmo, della postura e della voce calma.",
    commonMistakes:
      "Visualizzare solo un esito perfetto irreale invece di includere anche come gestire un dubbio con lucidità.",
    progressionNext: {
      programId: "open_monitoring",
      label: "Open Monitoring · Presenza Panoramica",
      why: "Per mantenere lucidità ampia anche sotto stress elevato o stimoli multipli.",
    },
    momentTags: ["pre_exam", "pre_study"],
    defaultSoundscape: "om_drone",
    accent: "gain",
    cues: [
      {
        atPct: 0,
        title: "Calibrazione del respiro",
        guidance:
          "Fai tre respiri regolari inspirando, restando comodo un istante ed espirando con lentezza. Questo abbassa la tensione inutile e accende la lucidità.",
        breathHint: "Ritmo regolare 4-4-4-4",
        isReentry: false,
      },
      {
        atPct: 0.21,
        title: "Scena in prima persona",
        guidance:
          "Immagina l'ambiente della prova attraverso i tuoi occhi: la luce, l'appoggio dei piedi, la postura dritta e tranquilla. Senti di essere già dentro quel momento con calma.",
      },
      {
        atPct: 0.45,
        title: "Esecuzione fluida",
        guidance:
          "Segui mentalmente i primi passi chiave con ritmo regolare, respiro libero e mandibola rilassata. Nota la chiarezza con cui affronti ogni passaggio.",
      },
      {
        atPct: 0.68,
        title: "Gestione serena dell'imprevisto",
        guidance:
          "Immagina un piccolo dubbio o rallentamento. Osserva come resti calmo, fai un'espirazione lenta e riprendi subito il filo con sicurezza tranquilla.",
      },
      {
        atPct: 0.87,
        title: "Chiusura dolce",
        guidance: SHARED_MEDITATION_TEXTS.close_eyes_open.text,
        useEyeModeClose: true,
        isReentry: false,
      },
    ],
  },

  // ── ESPERTO (4) ─────────────────────────────────────────────────────────────
  {
    id: "open_monitoring",
    level: "advanced",
    category: "Consapevolezza aperta",
    title: "Open Monitoring · Presenza Panoramica",
    subtitle: "Nessun singolo punto fisso: osserva suoni, sensazioni e pensieri arrivare e passare in uno spazio ampio.",
    durationsMin: [15, 20, 30],
    defaultDurationMin: 20,
    shortDurationMin: 5,
    fullDurationMin: 20,
    recommendedDurationLabel: "15–20 min quando padroneggi il respiro base",
    postureTip:
      "Seduta stabile e radicata su cuscino o sedia con schiena autonoma. Sguardo socchiuso o aperto e ampio davanti a te.",
    scienceNote:
      "La presenza aperta riduce la rigidità attentiva favorendo adattamento, chiarezza emotiva e minore reattività automatica.",
    whenToUse: "Sessioni strutturate quotidiane per coltivare lucidità stabile durante tutta la giornata.",
    goalAndBenefit:
      "Riconoscere gli eventi mentali e sensoriali nel momento in cui sorgono senza doverli afferrare o respingere.",
    normalToFeel:
      "All'inizio può sembrare di non avere un 'compito' preciso: appoggiati per un minuto al respiro ogni volta che perdi il centro.",
    commonMistakes:
      "Scivolare nella fantasticheria passiva scambiandola per consapevolezza aperta.",
    progressionNext: {
      programId: "zen_silent_timer",
      label: "Silenzio Puro · Timer Zen Pro",
      why: "Per portare questa qualità di presenza in una seduta autonoma senza guida vocale.",
    },
    momentTags: ["pre_study"],
    defaultSoundscape: "silence",
    accent: "bia",
    cues: [
      {
        atPct: 0,
        title: "Base stabile",
        guidance:
          "Radica il bacino e allunga dolcemente la colonna verso l'alto. Inizia raccogliendo l'attenzione su alcuni respiri chiari e tranquilli.",
        isReentry: false,
      },
      {
        atPct: 0.18,
        title: "Apertura del campo",
        guidance:
          "Allarga piano il fuoco dal singolo punto del respiro a tutto lo spazio intorno a te. Lascia che l'attenzione diventi vasta e morbida come la stanza.",
      },
      {
        atPct: 0.44,
        title: "Osservazione senza scelta",
        guidance:
          "Un suono, una sensazione nel corpo, un pensiero: ognuno appare, dura un momento e si trasforma da solo. Non trattenere ciò che piace e non spingere via il resto.",
      },
      {
        atPct: 0.72,
        title: "Nota lo sfondo calmo",
        guidance:
          "Ogni volta che ti accorgi di aver seguito una storia mentale, nota anche la quiete limpida che ti ha permesso di accorgertene.",
      },
      {
        atPct: 0.89,
        title: "Chiusura dolce",
        guidance: SHARED_MEDITATION_TEXTS.close_eyes_open.text,
        useEyeModeClose: true,
        isReentry: false,
      },
    ],
  },
  {
    id: "vipassana_equanimity",
    level: "advanced",
    category: "Introspezione sottile",
    title: "Vipassana · Scansione & Equanimità",
    subtitle: "Indagine calma e precisa delle micro-sensazioni corporee osservandone il continuo cambiamento.",
    durationsMin: [20, 30, 45],
    defaultDurationMin: 25,
    shortDurationMin: 5,
    fullDurationMin: 30,
    recommendedDurationLabel: "20–30 min in un momento tranquillo",
    postureTip:
      "Postura comoda ma ferma per l'intera durata. Se devi cambiare posizione fallo lentamente e consapevolmente.",
    scienceNote:
      "Allenare equanimità davanti a lievi fastidi scollega la sensazione fisica dalla reazione automatica di tensione o rifiuto.",
    whenToUse: "Sessioni profonde del mattino o del fine settimana.",
    goalAndBenefit:
      "Costruire pazienza, osservazione lucida e stabilità interiore anche di fronte al disagio lieve.",
    normalToFeel:
      "È normale incontrare zone neutre o silenziose, alternate a calore, pressione o piccoli cambiamenti continui.",
    commonMistakes:
      "Immobilizzarsi fino al dolore acuto per orgoglio o cercare a tutti i costi sensazioni forti.",
    progressionNext: {
      programId: "zen_silent_timer",
      label: "Silenzio Puro · Timer Zen Pro",
      why: "Per consolidare la tua scansione autonoma solo con campane leggere.",
    },
    momentTags: ["post_workout"],
    defaultSoundscape: "silence",
    accent: "warn",
    cues: [
      {
        atPct: 0,
        title: "Anapana preparatoria",
        guidance:
          "Raccogli l'attenzione nello spazio tra il labbro superiore e le narici. Osserva semplicemente il contatto sottile dell'aria che entra ed esce.",
        isReentry: false,
      },
      {
        atPct: 0.2,
        title: "Scansione discendente",
        guidance:
          "Scendi con calma dalla sommità del capo al viso, alle spalle, alle braccia, al tronco e alle gambe. Nota calore, peso, vibrazione oppure semplicità neutra.",
      },
      {
        atPct: 0.48,
        title: "Scansione ascendente",
        guidance:
          "Risali ora dai piedi verso la testa con la stessa calma uniforme: nessuna fretta di cambiare ciò che incontri, solo osservazione chiara.",
      },
      {
        atPct: 0.72,
        title: "Impermanenza",
        guidance:
          "Fermati per un minuto su una sensazione più evidente senza chiamarla subito fastidio o piacere. Osserva come cambia lentamente, respiro dopo respiro.",
      },
      {
        atPct: 0.9,
        title: "Chiusura dolce",
        guidance: SHARED_MEDITATION_TEXTS.close_eyes_open.text,
        useEyeModeClose: true,
        isReentry: false,
      },
    ],
  },
  {
    id: "metta_advanced",
    level: "advanced",
    category: "Stabilità relazionale",
    title: "Metta · Benevolenza & Equilibrio",
    subtitle: "Coltiva un'intenzione sincera di calma, rispetto e apertura verso te stesso e verso gli altri.",
    durationsMin: [15, 20, 30],
    defaultDurationMin: 20,
    shortDurationMin: 5,
    fullDurationMin: 20,
    recommendedDurationLabel: "15–20 min dopo attriti o autocritica forte",
    postureTip:
      "Seduta eretta e aperta, sterno morbido, spalle larghe e rilassate. Ottima anche a occhi aperti.",
    scienceNote:
      "La pratica regolare di Metta è associata a maggiore regolazione vagale, resilienza emotiva e riduzione della durezza autocritica.",
    whenToUse: "Dopo una discussione tesa, nei momenti di stanchezza relazionale o eccessivo perfezionismo.",
    goalAndBenefit:
      "Allentare cinismo, rancore residuo e tensione difensiva mantenendo lucidità e confini sani.",
    normalToFeel:
      "Non serve sentire emozioni forti o dolci: conta solo l'intenzione calma e ripetuta con semplicità.",
    commonMistakes:
      "Forzarsi a provare simpatia immediata verso qualcuno con cui è ancora fresca una ferita.",
    progressionNext: {
      programId: "zen_silent_timer",
      label: "Silenzio Puro · Timer Zen Pro",
      why: "Per portare questa stabilità aperta nello spazio silenzioso autonomo.",
    },
    momentTags: ["after_conflict", "evening_sleep"],
    defaultSoundscape: "om_drone",
    accent: "gain",
    cues: [
      {
        atPct: 0,
        title: "Presenza nello sterno",
        guidance:
          "Rallenta il respiro e porta un'attenzione semplice allo spazio attorno al petto. Non forzare nessuna emozione: coltiva soltanto un'intenzione calma.",
        isReentry: false,
      },
      {
        atPct: 0.2,
        title: "Verso te stesso",
        guidance:
          "Ripeti mentalmente con sincerità: possa io stare al sicuro e sereno. Possa io avere lucidità. Possa io trattarmi con rispetto e calma.",
      },
      {
        atPct: 0.44,
        title: "Persona cara e neutra",
        guidance:
          "Richiama alla mente una persona cara e poi qualcuno incontrato di sfuggita oggi. Augura a entrambi la stessa stabilità tranquilla, senza pretese.",
      },
      {
        atPct: 0.68,
        title: "Spazio nelle difficoltà",
        guidance:
          "Se ti senti solido, pensa a una piccola frizione recente. Riconosci che anche l'altra parte vive tensioni e fatiche, e lascia ammorbidire un po' la contrazione.",
      },
      {
        atPct: 0.88,
        title: "Chiusura dolce",
        guidance: SHARED_MEDITATION_TEXTS.close_eyes_open.text,
        useEyeModeClose: true,
        isReentry: false,
      },
    ],
  },
  {
    id: "zen_silent_timer",
    level: "advanced",
    category: "Pratica autonoma",
    title: "Silenzio Puro · Timer Zen Pro",
    subtitle: "Spazio silenzioso autonomo con campane tibetane morbide personalizzabili per la tua pratica personale.",
    durationsMin: [10, 15, 20, 30, 45, 60],
    defaultDurationMin: 20,
    shortDurationMin: 10,
    fullDurationMin: 30,
    recommendedDurationLabel: "10–60 min secondo esperienza",
    postureTip:
      "Postura eretta e sostenibile su sedia o zafu. Occhi socchiusi rivolti in basso oppure sguardo morbido fisso.",
    scienceNote:
      "La pratica non guidata consolida autonomia attentiva e capacità di autoregolazione nel tempo.",
    whenToUse: "Quando desideri totale silenzio senza voce guida, accompagnato solo da campane morbide.",
    goalAndBenefit:
      "Praticare in completa autonomia lasciando al timer il compito di custodire inizio, intervalli e fine.",
    normalToFeel:
      "Momenti di grande quiete alternati a fasi di mente più attiva: il silenzio accoglie entrambi senza fretta.",
    commonMistakes:
      "Aprire troppo spesso il telefono per controllare il tempo restante.",
    momentTags: ["pre_study"],
    defaultSoundscape: "silence",
    accent: "neon",
    isSilentTimer: true,
    cues: [
      {
        atPct: 0,
        title: "Silenzio",
        guidance: "Solo seduta, postura e presenza. Le campane morbide custodiscono il tempo al posto tuo.",
        isReentry: false,
      },
    ],
  },
]

/* ── Percorsi guidati 7 / 14 / 30 giorni (senza streak punitive) ─────────── */

export type MeditationPathId = "7d" | "14d" | "30d"

export interface MeditationPathDay {
  day: number
  programId: string
  durationMin: number
  focus: string
}

export interface MeditationPathDef {
  id: MeditationPathId
  label: string
  subtitle: string
  targetDays: number
  days: MeditationPathDay[]
}

const PATH_7D_DAYS: MeditationPathDay[] = [
  { day: 1, programId: "breath_anchor", durationMin: 3, focus: "Primo contatto dolce col respiro" },
  { day: 2, programId: "body_scan_basic", durationMin: 5, focus: "Scaricare viso, spalle e mandibola" },
  { day: 3, programId: "breath_anchor", durationMin: 5, focus: "Ritorno gentile senza giudizio" },
  { day: 4, programId: "stress_labeling", durationMin: 4, focus: "Dare un nome a suoni e pensieri" },
  { day: 5, programId: "body_scan_basic", durationMin: 8, focus: "Scansione completa corpo intero" },
  { day: 6, programId: "sleep_winddown", durationMin: 8, focus: "Chiusura serale morbida 4–6" },
  { day: 7, programId: "breath_anchor", durationMin: 8, focus: "Consolidare 8 min di presenza calma" },
]

const PATH_14D_DAYS: MeditationPathDay[] = [
  ...PATH_7D_DAYS,
  { day: 8, programId: "stress_labeling", durationMin: 6, focus: "Chiarezza dopo impegni e tensioni" },
  { day: 9, programId: "sleep_winddown", durationMin: 10, focus: "Rallentamento serale graduale" },
  { day: 10, programId: "samatha_focus", durationMin: 10, focus: "Primo passo nell'attenzione sostenuta" },
  { day: 11, programId: "nsdr_recovery", durationMin: 10, focus: "Recupero neurale pomeridiano" },
  { day: 12, programId: "rain_emotions", durationMin: 8, focus: "Attraversare pressione e ansia" },
  { day: 13, programId: "athlete_visualization", durationMin: 8, focus: "Prova mentale lucida e calma" },
  { day: 14, programId: "samatha_focus", durationMin: 12, focus: "Sintesi: calma + attenzione nitida" },
]

const PATH_30D_DAYS: MeditationPathDay[] = [
  ...PATH_14D_DAYS,
  { day: 15, programId: "body_scan_basic", durationMin: 10, focus: "Manutenzione somatica profonda" },
  { day: 16, programId: "samatha_focus", durationMin: 12, focus: "Vigilanza rilassata e periferica" },
  { day: 17, programId: "nsdr_recovery", durationMin: 15, focus: "Ricarica profonda post-allenamento" },
  { day: 18, programId: "rain_emotions", durationMin: 10, focus: "Osservazione corporea dell'emozione" },
  { day: 19, programId: "sleep_winddown", durationMin: 12, focus: "Routine serale completa anti-allerta" },
  { day: 20, programId: "athlete_visualization", durationMin: 10, focus: "Gestione serena degli imprevisti" },
  { day: 21, programId: "samatha_focus", durationMin: 15, focus: "Stabilità attentiva 15 min" },
  { day: 22, programId: "open_monitoring", durationMin: 15, focus: "Apertura alla presenza panoramica" },
  { day: 23, programId: "metta_advanced", durationMin: 15, focus: "Benevolenza verso te stesso" },
  { day: 24, programId: "nsdr_recovery", durationMin: 15, focus: "Recupero profondo a metà settimana" },
  { day: 25, programId: "vipassana_equanimity", durationMin: 20, focus: "Scansione sottile e impermanenza" },
  { day: 26, programId: "open_monitoring", durationMin: 20, focus: "Osservazione senza scelta" },
  { day: 27, programId: "metta_advanced", durationMin: 20, focus: "Sciogliere frizioni relazionali" },
  { day: 28, programId: "rain_emotions", durationMin: 12, focus: "Tenuta emotiva sotto pressione" },
  { day: 29, programId: "vipassana_equanimity", durationMin: 25, focus: "Equanimità profonda corpo intero" },
  { day: 30, programId: "zen_silent_timer", durationMin: 15, focus: "Seduta autonoma in silenzio caldo" },
]

export const MEDITATION_PATHS: MeditationPathDef[] = [
  {
    id: "7d",
    label: "7 giorni · Fondamenta",
    subtitle: "Perfetto per partire senza fretta (3–8 min al giorno).",
    targetDays: 7,
    days: PATH_7D_DAYS,
  },
  {
    id: "14d",
    label: "14 giorni · Chiarezza",
    subtitle: "Dal livello Principiante al primo consolidamento Intermedio.",
    targetDays: 14,
    days: PATH_14D_DAYS,
  },
  {
    id: "30d",
    label: "30 giorni · Padronanza",
    subtitle: "Progressione completa Principiante → Intermedio → Esperto.",
    targetDays: 30,
    days: PATH_30D_DAYS,
  },
]

export function computePathProgress(
  pathId: MeditationPathId,
  sessions: ParsedMeditationSession[],
): {
  completedDays: number
  targetDays: number
  pct: number
  nextDay: MeditationPathDay
} {
  const def = MEDITATION_PATHS.find((p) => p.id === pathId) ?? MEDITATION_PATHS[0]!
  const uniqueDays = new Set(
    sessions.map((s) => s.completedAt.slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
  )
  const completedDays = Math.min(def.targetDays, uniqueDays.size)
  const nextIndex = Math.min(def.days.length - 1, completedDays)
  const nextDay = def.days[nextIndex] ?? def.days[0]!
  return {
    completedDays,
    targetDays: def.targetDays,
    pct: Math.round((completedDays / def.targetDays) * 100),
    nextDay,
  }
}

/* ── Consigli automatici per 5 momenti della giornata ────────────────────── */

export interface MeditationMomentDef {
  id: MeditationMomentId
  label: string
  shortLabel: string
  description: string
  recommendedEyeMode: MeditationEyeMode
  byLevel: Record<MeditationLevel, { programId: string; durationMin: number; soundscape: MeditationSoundscapeId; reason: string }>
}

export const MEDITATION_MOMENTS: MeditationMomentDef[] = [
  {
    id: "pre_study",
    label: "Prima dello studio",
    shortLabel: "Studio",
    description: "Libera la memoria di lavoro e prepara un'attenzione nitida.",
    recommendedEyeMode: "open_soft",
    byLevel: {
      beginner: {
        programId: "breath_anchor",
        durationMin: 5,
        soundscape: "breath_harmony",
        reason: "5 min di respiro regolare riducono il rumore iniziale prima di aprire i libri.",
      },
      intermediate: {
        programId: "samatha_focus",
        durationMin: 10,
        soundscape: "om_drone",
        reason: "Stabilizza la concentrazione sostenuta prima di un blocco di studio profondo.",
      },
      advanced: {
        programId: "open_monitoring",
        durationMin: 15,
        soundscape: "silence",
        reason: "Presenza panoramica e lucida senza rigidità attentiva.",
      },
    },
  },
  {
    id: "post_workout",
    label: "Dopo palestra",
    shortLabel: "Post-workout",
    description: "Riporta il sistema nervoso verso il recupero fisico e muscolare.",
    recommendedEyeMode: "open_soft",
    byLevel: {
      beginner: {
        programId: "body_scan_basic",
        durationMin: 8,
        soundscape: "ocean_waves",
        reason: "Scioglie spalle, collo e tensione residua dopo lo sforzo fisico.",
      },
      intermediate: {
        programId: "nsdr_recovery",
        durationMin: 15,
        soundscape: "binaural_theta",
        reason: "NSDR accelera il recupero neurale e abbassa la stanchezza post-seduta.",
      },
      advanced: {
        programId: "vipassana_equanimity",
        durationMin: 20,
        soundscape: "silence",
        reason: "Ascolto fine delle sensazioni corporee e recupero equanime.",
      },
    },
  },
  {
    id: "evening_sleep",
    label: "Sera pre-sonno",
    shortLabel: "Pre-sonno",
    description: "Rallenta il battito con chiusura morbida, zero campana finale e opzione occhi aperti.",
    recommendedEyeMode: "open_soft",
    byLevel: {
      beginner: {
        programId: "sleep_winddown",
        durationMin: 10,
        soundscape: "breath_harmony",
        reason: "Ritmo 4–6, orientamento calmo nella stanza e dissolvenza finale senza sobbalzi.",
      },
      intermediate: {
        programId: "nsdr_recovery",
        durationMin: 15,
        soundscape: "ocean_waves",
        reason: "Rilascio profondo bilaterale per accompagnare il corpo al riposo.",
      },
      advanced: {
        programId: "metta_advanced",
        durationMin: 15,
        soundscape: "om_drone",
        reason: "Chiude la giornata sciogliendo eventuali tensioni o autocritiche.",
      },
    },
  },
  {
    id: "after_conflict",
    label: "Dopo una discussione tesa",
    shortLabel: "Dopo tensione",
    description: "Abbassa la reattività e recupera distanza lucida in pochi minuti.",
    recommendedEyeMode: "open_soft",
    byLevel: {
      beginner: {
        programId: "stress_labeling",
        durationMin: 6,
        soundscape: "warm_rain",
        reason: "Etichettare pensieri e tensione fisica riduce la spinta emotiva immediata.",
      },
      intermediate: {
        programId: "rain_emotions",
        durationMin: 10,
        soundscape: "warm_rain",
        reason: "Attraversa la contrazione emotiva con osservazione lucida e calma.",
      },
      advanced: {
        programId: "metta_advanced",
        durationMin: 15,
        soundscape: "om_drone",
        reason: "De-corazza la tensione difensiva mantenendo stabilità e confini sani.",
      },
    },
  },
  {
    id: "pre_exam",
    label: "Prima di un esame",
    shortLabel: "Pre-esame",
    description: "Calibra adrenalina, battito e sicurezza esecutiva.",
    recommendedEyeMode: "open_soft",
    byLevel: {
      beginner: {
        programId: "stress_labeling",
        durationMin: 4,
        soundscape: "breath_harmony",
        reason: "4 minuti rapidi per fermare il rimuginio e tornare stabile sui piedi.",
      },
      intermediate: {
        programId: "athlete_visualization",
        durationMin: 10,
        soundscape: "om_drone",
        reason: "Prova mentale lucida inclusa la gestione calma di un eventuale dubbio.",
      },
      advanced: {
        programId: "samatha_focus",
        durationMin: 10,
        soundscape: "om_drone",
        reason: "Concentrazione nitida e priva di tensione prima della prova.",
      },
    },
  },
]

export function getRecommendedMomentForHour(hour: number): MeditationMomentId {
  const h = ((hour % 24) + 24) % 24
  if (h >= 21 || h < 6) return "evening_sleep"
  if (h >= 17 && h < 21) return "post_workout"
  return "pre_study"
}

export function getMomentRecommendation(momentId: MeditationMomentId, level: MeditationLevel) {
  const moment = MEDITATION_MOMENTS.find((m) => m.id === momentId) ?? MEDITATION_MOMENTS[0]!
  const rec = moment.byLevel[level] ?? moment.byLevel.beginner
  const program = MEDITATION_PROGRAMS.find((p) => p.id === rec.programId) ?? MEDITATION_PROGRAMS[0]!
  return { moment, program, ...rec }
}

/* ── Risoluzione dinamica timeline (occhi aperti + anti-vuoto principiante) ─ */

export interface ResolvedMeditationStep {
  index: number
  clipId: string
  startSec: number
  endSec: number
  title: string
  guidance: string
  breathHint?: string
  isReentry: boolean
  volumeMultiplier: number
  breathCycle?: { inhaleSec: number; exhaleSec: number }
}

export function resolveMeditationTimeline(
  program: MeditationProgram,
  totalSec: number,
  opts?: { eyeMode?: MeditationEyeMode },
): ResolvedMeditationStep[] {
  const safeTotal = Math.max(30, totalSec)
  const eyeMode: MeditationEyeMode = opts?.eyeMode ?? "open_soft"
  const sorted = [...program.cues].sort((a, b) => a.atPct - b.atPct)
  if (sorted.length === 0) {
    return [
      {
        index: 0,
        clipId: `${program.id}_0`,
        startSec: 0,
        endSec: safeTotal,
        title: program.title,
        guidance: program.subtitle,
        isReentry: false,
        volumeMultiplier: 1,
      },
    ]
  }

  // Costruisci gli step base mappando correttamente le clip condivise
  const working: Array<{
    atPct: number
    clipId: string
    title: string
    guidance: string
    breathHint?: string
    isReentry: boolean
    volumeMultiplier: number
    breathCycle?: { inhaleSec: number; exhaleSec: number }
  }> = sorted.map((cue, idx) => {
    if (cue.useEyeModeClose) {
      const closeDef =
        eyeMode === "open_soft"
          ? SHARED_MEDITATION_TEXTS.close_eyes_open
          : SHARED_MEDITATION_TEXTS.close_eyes_closed
      return {
        atPct: cue.atPct,
        clipId: eyeMode === "open_soft" ? "close_eyes_open" : "close_eyes_closed",
        title: closeDef.title,
        guidance: closeDef.text,
        breathHint: cue.breathHint,
        isReentry: false,
        volumeMultiplier: cue.volumeMultiplier ?? 0.94,
        breathCycle: cue.breathCycle,
      }
    }
    return {
      atPct: cue.atPct,
      clipId: cue.clipId ?? `${program.id}_${idx}`,
      title: cue.title,
      guidance: cue.guidance,
      breathHint: cue.breathHint,
      isReentry: cue.isReentry ?? idx > 0,
      volumeMultiplier: cue.volumeMultiplier ?? 1,
      breathCycle: cue.breathCycle,
    }
  })

  // Ancoraggio calmo alla stanza reale per pratiche a occhi aperti (escluso sleep_winddown che già lo include nel passo 2)
  if (
    eyeMode === "open_soft" &&
    !program.isSilentTimer &&
    program.id !== "sleep_winddown" &&
    safeTotal >= 210
  ) {
    const targetPct = 0.56
    const tooClose = working.some((w) => Math.abs(w.atPct - targetPct) < 0.08)
    const insertPct = tooClose ? 0.77 : targetPct
    const stillTooClose = working.some((w) => Math.abs(w.atPct - insertPct) < 0.07)
    if (!stillTooClose) {
      working.push({
        atPct: insertPct,
        clipId: "anchor_room_1",
        title: SHARED_MEDITATION_TEXTS.anchor_room_1.title,
        guidance: SHARED_MEDITATION_TEXTS.anchor_room_1.text,
        isReentry: true,
        volumeMultiplier: 0.92,
      })
      working.sort((a, b) => a.atPct - b.atPct)
    }
  }

  // Regola anti-vuoto Principiante: se una pausa tra due clip supera 55s (es. sessioni 8–10 min),
  // inserisci un check-in morbido intermedio (esclusa coda finale di sleep_winddown)
  if (program.level === "beginner" && !program.isSilentTimer) {
    const augmented: typeof working = []
    for (let i = 0; i < working.length; i++) {
      const curr = working[i]!
      augmented.push(curr)
      const next = working[i + 1]
      if (!next) continue
      const gapSec = (next.atPct - curr.atPct) * safeTotal
      if (gapSec > 58 && !(program.id === "sleep_winddown" && curr.atPct >= 0.75)) {
        const midPct = (curr.atPct + next.atPct) / 2
        const vol = program.id === "sleep_winddown" ? Math.max(0.6, curr.volumeMultiplier - 0.05) : 0.86
        augmented.push({
          atPct: midPct,
          clipId: program.id === "sleep_winddown" ? "mid_presence_gentle" : "mid_presence_gentle",
          title: SHARED_MEDITATION_TEXTS.mid_presence_gentle.title,
          guidance: SHARED_MEDITATION_TEXTS.mid_presence_gentle.text,
          isReentry: true,
          volumeMultiplier: vol,
        })
      }
    }
    working.length = 0
    working.push(...augmented)
  }

  return working.map((item, idx) => {
    const startSec = Math.round(item.atPct * safeTotal)
    const nextPct = working[idx + 1]?.atPct ?? 1
    const endSec = Math.max(startSec + 1, Math.round(nextPct * safeTotal))
    return {
      index: idx,
      clipId: item.clipId,
      startSec,
      endSec: idx === working.length - 1 ? safeTotal : endSec,
      title: item.title,
      guidance: item.guidance,
      breathHint: item.breathHint,
      isReentry: item.isReentry,
      volumeMultiplier: item.volumeMultiplier,
      breathCycle: item.breathCycle,
    }
  })
}

export function getActiveMeditationStep(timeline: ResolvedMeditationStep[], elapsedSec: number) {
  if (timeline.length === 0) return { current: null, next: null, phaseProgress: 0 }
  const clamped = Math.max(0, elapsedSec)
  let currentIdx = 0
  for (let i = 0; i < timeline.length; i++) {
    if (clamped >= timeline[i]!.startSec) currentIdx = i
  }
  const current = timeline[currentIdx]!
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

/* ── Serializzazione note retrocompatibile + metriche 1–10 ───────────────── */

const MED_TAG_RE = /^\[MEDITATION:(beginner|intermediate|advanced):([a-z0-9_-]+):([^\]]+)\]\s*(.*)$/s
const MED_META_RE = /^\[META:([^\]]+)\]\s*(.*)$/s

export interface MeditationCheckMetrics {
  stressBefore10?: number | null
  stressAfter10?: number | null
  focusBefore10?: number | null
  focusAfter10?: number | null
  sleepBefore10?: number | null
  sleepAfter10?: number | null
  eyeMode?: MeditationEyeMode | null
}

function clamp10(v: number | null | undefined): number | null {
  if (v == null || !Number.isFinite(v)) return null
  return Math.max(1, Math.min(10, Math.round(v)))
}

/** Mappa scala 1–10 alla scala 1–5 richiesta dal vincolo Postgres esistente. */
export function mapStress10To5(v: number | null | undefined): number | null {
  const c = clamp10(v)
  if (c == null) return null
  return Math.max(1, Math.min(5, Math.ceil(c / 2)))
}

export function encodeMeditationNote(
  meta: { level: MeditationLevel; programId: string; title: string; metrics?: MeditationCheckMetrics },
  userNote?: string | null,
): string {
  const cleanTitle = meta.title.replace(/[[\]]/g, "")
  const header = `[MEDITATION:${meta.level}:${meta.programId}:${cleanTitle}]`
  const parts: string[] = []
  const m = meta.metrics
  if (m) {
    const sb = clamp10(m.stressBefore10)
    const sa = clamp10(m.stressAfter10)
    const fb = clamp10(m.focusBefore10)
    const fa = clamp10(m.focusAfter10)
    const slb = clamp10(m.sleepBefore10)
    const sla = clamp10(m.sleepAfter10)
    if (sb != null) parts.push(`sb=${sb}`)
    if (sa != null) parts.push(`sa=${sa}`)
    if (fb != null) parts.push(`fb=${fb}`)
    if (fa != null) parts.push(`fa=${fa}`)
    if (slb != null) parts.push(`lb=${slb}`)
    if (sla != null) parts.push(`la=${sla}`)
    if (m.eyeMode === "open_soft" || m.eyeMode === "closed") parts.push(`em=${m.eyeMode}`)
  }
  const metaBlock = parts.length > 0 ? `[META:${parts.join(";")}]` : ""
  const tail = userNote?.trim() ?? ""
  return [header, metaBlock, tail].filter(Boolean).join(" ")
}

export interface ParsedMeditationSession {
  level: MeditationLevel
  programId: string
  title: string
  userNote: string | null
  durationSec: number
  anxietyBefore: number | null
  anxietyAfter: number | null
  stressBefore10: number | null
  stressAfter10: number | null
  focusBefore10: number | null
  focusAfter10: number | null
  sleepBefore10: number | null
  sleepAfter10: number | null
  eyeMode: MeditationEyeMode | null
  completedAt: string
}

function parseMetaBlock(rawTail: string): { metrics: MeditationCheckMetrics; userNote: string | null } {
  const metaMatch = MED_META_RE.exec(rawTail)
  if (!metaMatch) {
    return { metrics: {}, userNote: rawTail.trim() || null }
  }
  const kvRaw = metaMatch[1] ?? ""
  const rest = (metaMatch[2] ?? "").trim()
  const metrics: MeditationCheckMetrics = {}
  for (const token of kvRaw.split(";")) {
    const [k, v] = token.split("=")
    if (!k || !v) continue
    if (k === "sb") metrics.stressBefore10 = clamp10(Number(v))
    else if (k === "sa") metrics.stressAfter10 = clamp10(Number(v))
    else if (k === "fb") metrics.focusBefore10 = clamp10(Number(v))
    else if (k === "fa") metrics.focusAfter10 = clamp10(Number(v))
    else if (k === "lb") metrics.sleepBefore10 = clamp10(Number(v))
    else if (k === "la") metrics.sleepAfter10 = clamp10(Number(v))
    else if (k === "em" && (v === "open_soft" || v === "closed")) metrics.eyeMode = v
  }
  return { metrics, userNote: rest || null }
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
    const { metrics, userNote } = parseMetaBlock(match[4] ?? "")
    return {
      level: match[1] as MeditationLevel,
      programId: match[2]!,
      title: match[3]!.trim(),
      userNote,
      durationSec: session.duration_sec,
      anxietyBefore: session.anxiety_before,
      anxietyAfter: session.anxiety_after,
      stressBefore10: metrics.stressBefore10 ?? null,
      stressAfter10: metrics.stressAfter10 ?? null,
      focusBefore10: metrics.focusBefore10 ?? null,
      focusAfter10: metrics.focusAfter10 ?? null,
      sleepBefore10: metrics.sleepBefore10 ?? null,
      sleepAfter10: metrics.sleepAfter10 ?? null,
      eyeMode: metrics.eyeMode ?? null,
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
      stressBefore10: null,
      stressAfter10: null,
      focusBefore10: null,
      focusAfter10: null,
      sleepBefore10: null,
      sleepAfter10: null,
      eyeMode: null,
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

  const stressDrops10 = recent
    .filter((s) => s.stressBefore10 != null && s.stressAfter10 != null)
    .map((s) => (s.stressBefore10 as number) - (s.stressAfter10 as number))
  const avgStressDrop10 = stressDrops10.length > 0 ? stressDrops10.reduce((a, b) => a + b, 0) / stressDrops10.length : null

  const focusGains10 = recent
    .filter((s) => s.focusBefore10 != null && s.focusAfter10 != null)
    .map((s) => (s.focusAfter10 as number) - (s.focusBefore10 as number))
  const avgFocusGain10 = focusGains10.length > 0 ? focusGains10.reduce((a, b) => a + b, 0) / focusGains10.length : null

  const sleepGains10 = recent
    .filter((s) => s.sleepBefore10 != null && s.sleepAfter10 != null)
    .map((s) => (s.sleepAfter10 as number) - (s.sleepBefore10 as number))
  const avgSleepGain10 = sleepGains10.length > 0 ? sleepGains10.reduce((a, b) => a + b, 0) / sleepGains10.length : null

  // Mappa minuti per giorno (per costanza gentile 7gg / 30gg / 14gg)
  const minutesByDay = new Map<string, number>()
  for (const s of recent) {
    const d = s.completedAt.slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue
    minutesByDay.set(d, (minutesByDay.get(d) ?? 0) + Math.max(1, Math.round(s.durationSec / 60)))
  }

  const baseToday = todayIso ?? new Date().toISOString().slice(0, 10)

  let activeDays7d = 0
  for (let i = 0; i < 7; i++) {
    if (minutesByDay.has(shiftDay(baseToday, -i))) activeDays7d += 1
  }

  let activeDays30d = 0
  for (let i = 0; i < 30; i++) {
    if (minutesByDay.has(shiftDay(baseToday, -i))) activeDays30d += 1
  }

  const last14Days = Array.from({ length: 14 }, (_, idx) => {
    const date = shiftDay(baseToday, idx - 13)
    const minutes = minutesByDay.get(date) ?? 0
    return { date, practiced: minutes > 0, minutes }
  })

  // Retrocompatibilità metrica serie consecutiva (usata dai test esistenti)
  let streakDays = 0
  if (minutesByDay.size > 0) {
    let cursor = minutesByDay.has(baseToday)
      ? baseToday
      : minutesByDay.has(shiftDay(baseToday, -1))
        ? shiftDay(baseToday, -1)
        : null
    while (cursor && minutesByDay.has(cursor)) {
      streakDays += 1
      cursor = shiftDay(cursor, -1)
    }
  }

  return {
    totalSessions,
    totalMinutes,
    streakDays,
    activeDays7d,
    activeDays30d,
    last14Days,
    avgTensionDrop,
    avgStressDrop10,
    avgFocusGain10,
    avgSleepGain10,
    recent,
  }
}
