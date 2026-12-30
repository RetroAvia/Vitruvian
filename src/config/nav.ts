import {
  Activity,
  Bot,
  Brain,
  CalendarHeart,
  Camera,
  ClipboardList,
  Droplets,
  Dumbbell,
  FileText,
  FlaskConical,
  HeartPulse,
  History,
  LayoutDashboard,
  Lightbulb,
  PersonStanding,
  Pill,
  Salad,
  Settings,
  Sparkles,
  type LucideIcon,
} from "lucide-react"

export interface NavItem {
  href: string
  label: string
  /** Etichetta corta per la tab bar mobile e la sub-nav */
  short: string
  description: string
  icon: LucideIcon
}

export type HubId = "today" | "training" | "nutrition" | "body" | "mind" | "coach"

export interface HubConfig extends NavItem {
  id: HubId
  /** Variabile CSS semantica fissa del dominio */
  accentVar: string
  /** Tutte le route appartenenti a questo Hub (la prima è la root) */
  items: NavItem[]
}

export const NAV = {
  dashboard: {
    href: "/dashboard",
    label: "Oggi",
    short: "Oggi",
    description: "Sintesi giornaliera adattiva, priorità e quadro biometrico",
    icon: LayoutDashboard,
  },
  body: {
    href: "/body",
    label: "Mappa corporea",
    short: "Mappa",
    description: "Il tuo corpo in un colpo d'occhio: misure, muscoli, cuore e analisi",
    icon: PersonStanding,
  },
  checkups: {
    href: "/checkups",
    label: "Visite",
    short: "Visite",
    description: "Storico dei controlli: BIA e circonferenze",
    icon: ClipboardList,
  },
  trends: {
    href: "/trends",
    label: "Trend",
    short: "Trend",
    description: "Circonferenze, indici e ricomposizione nel tempo",
    icon: Activity,
  },
  training: {
    href: "/training",
    label: "Allenamento",
    short: "Allena",
    description: "Scheda, registro delle sessioni, progressi e punti da migliorare",
    icon: Dumbbell,
  },
  labs: {
    href: "/labs",
    label: "Analisi del sangue",
    short: "Sangue",
    description: "Esami, range di riferimento e tendenze",
    icon: FlaskConical,
  },
  reports: {
    href: "/reports",
    label: "Referti medici",
    short: "Referti",
    description: "ECG, visite, pressione e altri esami strumentali",
    icon: HeartPulse,
  },
  supplements: {
    href: "/supplements",
    label: "Integratori",
    short: "Integr.",
    description: "Cosa prendi, quanto e quando — con i limiti di sicurezza",
    icon: Pill,
  },
  advice: {
    href: "/advice",
    label: "Consigli",
    short: "Consigli",
    description: "Suggerimenti personalizzati incrociando tutti i tuoi dati",
    icon: Lightbulb,
  },
  nutrition: {
    href: "/nutrition",
    label: "Nutrizione",
    short: "Dieta",
    description: "Piano alimentare, checklist e fabbisogno",
    icon: Salad,
  },
  coach: {
    href: "/coach",
    label: "Coach AI",
    short: "Coach",
    description: "Scheda e dieta su misura create da un'IA esterna con i tuoi dati",
    icon: Bot,
  },
  bridge: {
    href: "/bridge",
    label: "AI Bridge",
    short: "Bridge",
    description: "Importa referti, schede e diete tramite un'IA esterna",
    icon: Sparkles,
  },
  report: {
    href: "/report",
    label: "Report",
    short: "Report",
    description: "Riepilogo stampabile per il nutrizionista",
    icon: FileText,
  },
  checkin: {
    href: "/checkin",
    label: "Check-in & Periodi",
    short: "Check-in",
    description: "Check-in benessere, festività e ricalibrazione",
    icon: CalendarHeart,
  },
  mind: {
    href: "/mind",
    label: "Benessere Mentale",
    short: "Mente",
    description: "Check-in mentale, respiro guidato, diario CBT e sync studio",
    icon: Brain,
  },
  skincare: {
    href: "/skincare",
    label: "Skincare",
    short: "Skincare",
    description: "Prodotti, routine AM/PM, conflitti attivi e PAO",
    icon: Droplets,
  },
  photos: {
    href: "/photos",
    label: "Foto Progressi",
    short: "Foto",
    description: "Archivio privato cifrato con confronto prima e dopo",
    icon: Camera,
  },
  timeline: {
    href: "/timeline",
    label: "Timeline Progressi",
    short: "Timeline",
    description: "Storia mese per mese di visite, foto, record e check-in",
    icon: History,
  },
  settings: {
    href: "/settings",
    label: "Impostazioni",
    short: "Profilo",
    description: "Profilo, obiettivi, offline e strumenti di misura",
    icon: Settings,
  },
} satisfies Record<string, NavItem>

/** Architettura Vitruvian v2: 6 Hub profondi senza rimuovere alcuna route esistente. */
export const HUBS: HubConfig[] = [
  {
    id: "today",
    href: "/dashboard",
    label: "Oggi",
    short: "Oggi",
    description: "Centro operativo giornaliero adattivo",
    icon: LayoutDashboard,
    accentVar: "var(--primary)",
    items: [NAV.dashboard],
  },
  {
    id: "training",
    href: "/training",
    label: "Allenamento",
    short: "Allena",
    description: "Scheda, sessioni live e progressioni",
    icon: Dumbbell,
    accentVar: "var(--domain-training)",
    items: [NAV.training],
  },
  {
    id: "nutrition",
    href: "/nutrition",
    label: "Nutrizione",
    short: "Dieta",
    description: "Piano alimentare, checklist e bilancio",
    icon: Salad,
    accentVar: "var(--domain-nutrition)",
    items: [NAV.nutrition],
  },
  {
    id: "body",
    href: "/body",
    label: "Corpo & Salute",
    short: "Corpo",
    description: "Mappa corporea, visite, trend, foto e dossier clinico",
    icon: PersonStanding,
    accentVar: "var(--domain-body)",
    items: [NAV.body, NAV.checkups, NAV.trends, NAV.photos, NAV.timeline, NAV.labs, NAV.reports],
  },
  {
    id: "mind",
    href: "/mind",
    label: "Mente & Cura",
    short: "Mente",
    description: "Readiness mentale, integratori, skincare e check-in",
    icon: Brain,
    accentVar: "var(--domain-mind)",
    items: [NAV.mind, NAV.supplements, NAV.skincare, NAV.checkin],
  },
  {
    id: "coach",
    href: "/coach",
    label: "Coach & Dati",
    short: "Coach",
    description: "Coach AI, importatore, consigli e report clinico",
    icon: Bot,
    accentVar: "var(--domain-coach)",
    items: [NAV.coach, NAV.bridge, NAV.advice, NAV.report],
  },
]

export const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = HUBS.filter((h) => h.items.length > 1).map((h) => ({
  label: h.label,
  items: h.items,
}))

export const PRIMARY_NAV: HubConfig[] = HUBS

/** Dock inferiore mobile: 4 pilastri quotidiani + "Esplora" (Corpo, Coach, Impostazioni). */
export const MOBILE_NAV: HubConfig[] = [HUBS[0], HUBS[1], HUBS[2], HUBS[4]]

export const SETTINGS_ITEM = NAV.settings
export const ALL_NAV_ITEMS: NavItem[] = Object.values(NAV)

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function findNavItem(pathname: string) {
  return ALL_NAV_ITEMS.find((item) => isActivePath(pathname, item.href))
}

export function findHubForPath(pathname: string): HubConfig | undefined {
  return HUBS.find((hub) => hub.items.some((item) => isActivePath(pathname, item.href)))
}

export function isHubActive(pathname: string, hub: HubConfig) {
  return hub.items.some((item) => isActivePath(pathname, item.href))
}
