/**
 * Stato UI globale (NON dati del server: quelli stanno in TanStack Query).
 * Persistito in localStorage; la reidratazione avviene dopo il mount
 * (skipHydration) per evitare mismatch SSR.
 */
import { create } from "zustand"
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware"

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
}

import type { MeditationEyeMode } from "@/features/mental/engine/meditation"
import type { MeditationVoiceId } from "@/lib/meditation-audio"

export type TimeRange = "3m" | "6m" | "1y" | "all"

export const TIME_RANGE_LABELS: Record<TimeRange, string> = {
  "3m": "3 mesi",
  "6m": "6 mesi",
  "1y": "1 anno",
  all: "Tutto",
}

export type CheckupColumnGroup = "bia" | "circ" | "index"

export type PaletteId = "equilibrio" | "obsidian_gold" | "botanical" | "nordic_coral" | "cyber_cyan"
export type ExperienceMode = "guided" | "pro"
export type CoachTone = "intense" | "balanced" | "calm"

export const PALETTES: Array<{
  id: PaletteId
  label: string
  description: string
  swatches: [string, string, string]
}> = [
  {
    id: "equilibrio",
    label: "Equilibrio",
    description: "Ottanio minerale e salvia calda: pulito, senza tempo, adatto a chiunque.",
    swatches: ["#3892a1", "#4ca382", "#c89a45"],
  },
  {
    id: "obsidian_gold",
    label: "Ossidiana & Oro",
    description: "Contrasto editoriale caldo con ambra dorata e accenti cremesi.",
    swatches: ["#e0aa47", "#48a684", "#cf5558"],
  },
  {
    id: "botanical",
    label: "Salvia & Bosco",
    description: "Verde botanico riposante e terracotta leggera per lunghe sessioni.",
    swatches: ["#5aa074", "#c5875e", "#6c87b0"],
  },
  {
    id: "nordic_coral",
    label: "Corallo & Ardesia",
    description: "Energico ma raffinato: corallo morbido e blu ardesia scandinavo.",
    swatches: ["#d66e64", "#5589a8", "#50a388"],
  },
  {
    id: "cyber_cyan",
    label: "Ciano Tecnico",
    description: "Stile strumentale ad alta precisione con ciano e indaco luminosi.",
    swatches: ["#22b8d4", "#8e82ec", "#39c496"],
  },
]

export const COACH_TONES: Array<{ id: CoachTone; label: string; hint: string }> = [
  { id: "intense", label: "Grintoso", hint: "Diretto, energico, zero scuse" },
  { id: "balanced", label: "Equilibrato", hint: "Pratico, chiaro e motivante" },
  { id: "calm", label: "Zen", hint: "Costante, sereno e sostenibile" },
]

interface UiState {
  sidebarCollapsed: boolean
  timeRange: TimeRange
  /** Palette colori universale */
  palette: PaletteId
  /** Livello esperienza: Guidata (principianti) vs Esperta (pro) */
  experienceMode: ExperienceMode
  /** Tono del Coach automatico */
  coachTone: CoachTone
  /** Attiva suggerimenti e carica del Coach automatico */
  autoCoachEnabled: boolean
  /** Gruppi di colonne visibili nella tabella visite */
  checkupColumns: CheckupColumnGroup[]
  /** Mostra la variazione rispetto alla visita precedente in ogni cella */
  showDeltas: boolean
  /** Suoni d'interfaccia */
  soundEnabled: boolean
  /** Bip a fine recupero (e negli ultimi 3 secondi) */
  restSound: boolean
  /** Voce guida preferita per Meditazione & Respiro */
  meditationVoiceId: MeditationVoiceId
  /** Attiva la voce guida durante le meditazioni guidate */
  meditationVoiceEnabled: boolean
  /** Volume voce guida (0.25–1) */
  meditationVoiceVolume: number
  /** Attiva i cue vocali calmi durante il reset respiratorio */
  breathingVoiceEnabled: boolean
  /** Preferenza occhi aperti (sguardo morbido) vs occhi chiusi in meditazione */
  meditationEyeMode: MeditationEyeMode
  /** Disconnessione automatica dopo N minuti di inattività (0 = mai) */
  idleLogoutMinutes: number
  /** Copia locale dei dati per l'avvio istantaneo */
  offlineCache: boolean
  /** Apri automaticamente il Comando Rapido "Vitruvian Fitness" su iPhone a fine sessione */
  autoLaunchAppleFitness: boolean
  /** Dischi disponibili in palestra (kg) per il calcolatore bilanciere */
  availablePlates: number[]
  /** Consigli segnati come "fatto": "utente:id" → data (tornano visibili dopo 30 giorni) */
  dismissedAdvice: Record<string, string>
  toggleSidebar: () => void
  setTimeRange: (range: TimeRange) => void
  setPalette: (palette: PaletteId) => void
  setExperienceMode: (mode: ExperienceMode) => void
  setCoachTone: (tone: CoachTone) => void
  setAutoCoachEnabled: (enabled: boolean) => void
  toggleCheckupColumn: (group: CheckupColumnGroup) => void
  setShowDeltas: (value: boolean) => void
  setSoundEnabled: (value: boolean) => void
  setRestSound: (value: boolean) => void
  setMeditationVoiceId: (voiceId: MeditationVoiceId) => void
  setMeditationVoiceEnabled: (enabled: boolean) => void
  setMeditationVoiceVolume: (volume: number) => void
  setBreathingVoiceEnabled: (enabled: boolean) => void
  setMeditationEyeMode: (mode: MeditationEyeMode) => void
  setIdleLogoutMinutes: (value: number) => void
  setOfflineCache: (value: boolean) => void
  setAutoLaunchAppleFitness: (value: boolean) => void
  toggleAvailablePlate: (kg: number) => void
  dismissAdvice: (id: string, date: string) => void
  /** ripristina i consigli nascosti dell'utente */
  restoreAdvice: (userId: string) => void
}

export const DEFAULT_UI_STATE = {
  sidebarCollapsed: false,
  timeRange: "all" as TimeRange,
  palette: "equilibrio" as PaletteId,
  experienceMode: "pro" as ExperienceMode,
  coachTone: "intense" as CoachTone,
  autoCoachEnabled: true,
  checkupColumns: ["bia", "circ"] as CheckupColumnGroup[],
  showDeltas: true,
  soundEnabled: true,
  restSound: true,
  meditationVoiceId: "aura" as MeditationVoiceId,
  meditationVoiceEnabled: true,
  meditationVoiceVolume: 0.85,
  breathingVoiceEnabled: false,
  meditationEyeMode: "open_soft" as MeditationEyeMode,
  idleLogoutMinutes: 0,
  offlineCache: true,
  autoLaunchAppleFitness: false,
  availablePlates: [25, 20, 15, 10, 5, 2.5, 1.25],
  dismissedAdvice: {} as Record<string, string>,
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      ...DEFAULT_UI_STATE,
      checkupColumns: [...DEFAULT_UI_STATE.checkupColumns],
      availablePlates: [...DEFAULT_UI_STATE.availablePlates],
      dismissedAdvice: {},
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setTimeRange: (timeRange) => set({ timeRange }),
      setPalette: (palette) => set({ palette }),
      setExperienceMode: (experienceMode) => set({ experienceMode }),
      setCoachTone: (coachTone) => set({ coachTone }),
      setAutoCoachEnabled: (autoCoachEnabled) => set({ autoCoachEnabled }),
      toggleCheckupColumn: (group) =>
        set((s) => ({
          checkupColumns: s.checkupColumns.includes(group)
            ? s.checkupColumns.filter((g) => g !== group)
            : [...s.checkupColumns, group],
        })),
      setShowDeltas: (showDeltas) => set({ showDeltas }),
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      setRestSound: (restSound) => set({ restSound }),
      setMeditationVoiceId: (meditationVoiceId) => set({ meditationVoiceId }),
      setMeditationVoiceEnabled: (meditationVoiceEnabled) => set({ meditationVoiceEnabled }),
      setMeditationVoiceVolume: (meditationVoiceVolume) =>
        set({ meditationVoiceVolume: Math.max(0.25, Math.min(1, meditationVoiceVolume)) }),
      setBreathingVoiceEnabled: (breathingVoiceEnabled) => set({ breathingVoiceEnabled }),
      setMeditationEyeMode: (meditationEyeMode) => set({ meditationEyeMode }),
      setIdleLogoutMinutes: (idleLogoutMinutes) => set({ idleLogoutMinutes }),
      setOfflineCache: (offlineCache) => set({ offlineCache }),
      setAutoLaunchAppleFitness: (autoLaunchAppleFitness) => set({ autoLaunchAppleFitness }),
      toggleAvailablePlate: (kg) =>
        set((s) => {
          const cur = s.availablePlates?.length ? s.availablePlates : [25, 20, 15, 10, 5, 2.5, 1.25]
          const exists = cur.includes(kg)
          const next = exists ? cur.filter((x) => x !== kg) : [...cur, kg]
          return { availablePlates: next.length ? next.toSorted((a, b) => b - a) : cur }
        }),
      dismissAdvice: (id, date) => set((s) => ({ dismissedAdvice: { ...s.dismissedAdvice, [id]: date } })),
      restoreAdvice: (userId) =>
        set((s) => ({ dismissedAdvice: Object.fromEntries(Object.entries(s.dismissedAdvice).filter(([k]) => !k.startsWith(`${userId}:`))) })),
    }),
    {
      name: "vitruvian-ui",
      version: 1,
      storage: createJSONStorage(() =>
        typeof window !== "undefined" && window.localStorage ? window.localStorage : noopStorage,
      ),
      skipHydration: true,
    },
  ),
)
