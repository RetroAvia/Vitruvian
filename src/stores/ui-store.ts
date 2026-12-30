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

export type PaletteId = "precision_teal" | "titanium_amber" | "clinical_emerald"
export type ExperienceMode = "guided" | "pro"
export type CoachTone = "intense" | "balanced" | "calm"
export type DashboardContextMode = "auto" | "morning" | "training" | "evening"

/** Normalizza anche gli ID legacy delle vecchie 5 palette verso i 3 accenti Precision Biometric. */
export function normalizePaletteId(value: unknown): PaletteId {
  switch (value) {
    case "titanium_amber":
    case "obsidian_gold":
    case "nordic_coral":
      return "titanium_amber"
    case "clinical_emerald":
    case "botanical":
      return "clinical_emerald"
    default:
      return "precision_teal"
  }
}

export const PALETTES: Array<{
  id: PaletteId
  label: string
  description: string
  swatches: [string, string, string]
}> = [
  {
    id: "precision_teal",
    label: "Ottanio Precisione",
    description: "Identità principale Vitruvian: nitida, clinica e riposante su OLED e porcellana.",
    swatches: ["#2BA4B5", "#27B07D", "#D59632"],
  },
  {
    id: "titanium_amber",
    label: "Ambra Titanio",
    description: "Contrasto caldo ad alta leggibilità ispirato a cronografi tecnici in titanio.",
    swatches: ["#DFA845", "#27B07D", "#D75F62"],
  },
  {
    id: "clinical_emerald",
    label: "Smeraldo Clinico",
    description: "Biometria sobria e naturale, ideale per consultazione prolungata di grafici e referti.",
    swatches: ["#37B37F", "#2BA4B5", "#D59632"],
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
  /** Contesto temporale della Dashboard Oggi */
  dashboardContext: DashboardContextMode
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
  setDashboardContext: (ctx: DashboardContextMode) => void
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
  dashboardContext: "auto" as DashboardContextMode,
  palette: "precision_teal" as PaletteId,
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
      setDashboardContext: (dashboardContext) => set({ dashboardContext }),
      setPalette: (palette) => set({ palette: normalizePaletteId(palette) }),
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
      version: 2,
      migrate: (persistedState) => {
        const s = (persistedState ?? {}) as Record<string, unknown>
        return {
          ...s,
          palette: normalizePaletteId(s.palette),
          dashboardContext:
            s.dashboardContext === "morning" || s.dashboardContext === "training" || s.dashboardContext === "evening"
              ? s.dashboardContext
              : "auto",
        } as unknown as UiState
      },
      storage: createJSONStorage(() =>
        typeof window !== "undefined" && window.localStorage ? window.localStorage : noopStorage,
      ),
      skipHydration: true,
    },
  ),
)
