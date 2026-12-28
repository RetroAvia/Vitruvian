import {
  Activity,
  Bot,
  Brain,
  CalendarHeart,
  Camera,
  ClipboardList,
  Droplets,
  Dumbbell,
  HeartPulse,
  History,
  Lightbulb,
  Pill,
  FileText,
  FlaskConical,
  LayoutDashboard,
  PersonStanding,
  Salad,
  Settings,
  Sparkles,
  type LucideIcon,
} from "lucide-react"

export interface NavItem {
  href: string
  label: string
  /** Etichetta corta per la tab bar mobile */
  short: string
  description: string
  icon: LucideIcon
}

export const NAV = {
  dashboard: {
    href: "/dashboard",
    label: "Dashboard",
    short: "Home",
    description: "Sintesi, indicatori e andamento",
    icon: LayoutDashboard,
  },
  body: {
    href: "/body",
    label: "Mappa corporea",
    short: "Corpo",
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
    description: "Scheda e dieta su misura create da un'IA con tutti i tuoi dati",
    icon: Bot,
  },
  bridge: {
    href: "/bridge",
    label: "AI Bridge",
    short: "AI",
    description: "Importa referti e diete tramite un'IA esterna",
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
    description: "Check-in benessere, festività e ricalibrazione AI",
    icon: CalendarHeart,
  },
  mind: {
    href: "/mind",
    label: "Benessere Mentale",
    short: "Mente",
    description: "Check-in mentale, respiro guidato, diario CBT e sync con lo studio",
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
    description: "Profilo, obiettivi e strumenti di misura",
    icon: Settings,
  },
} satisfies Record<string, NavItem>

export const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  { label: "Oggi", items: [NAV.dashboard, NAV.mind, NAV.training, NAV.nutrition, NAV.checkin] },
  { label: "Corpo & Fisico", items: [NAV.body, NAV.checkups, NAV.trends, NAV.photos, NAV.timeline] },
  { label: "Salute & Cura", items: [NAV.labs, NAV.reports, NAV.supplements, NAV.skincare] },
  { label: "AI & Report", items: [NAV.advice, NAV.coach, NAV.bridge, NAV.report] },
]

/** Navigazione a 2 livelli: i 6 pilastri quotidiani sempre in primo piano. */
export const PRIMARY_NAV: NavItem[] = [NAV.dashboard, NAV.training, NAV.nutrition, NAV.mind, NAV.body, NAV.checkin]

/** Sezioni secondarie raggruppate (collassabili nella sidebar in modalità Guidata). */
export const SECONDARY_NAV_GROUPS: Array<{ id: string; label: string; items: NavItem[] }> = [
  { id: "corpo", label: "Corpo & Storico", items: [NAV.checkups, NAV.trends, NAV.photos, NAV.timeline] },
  { id: "salute", label: "Salute & Cura", items: [NAV.labs, NAV.reports, NAV.supplements, NAV.skincare] },
  { id: "ai", label: "AI & Report", items: [NAV.advice, NAV.coach, NAV.bridge, NAV.report] },
]

/** Barra inferiore su smartphone: 4 pilastri + "Esplora" (foglio con tutte le sezioni). */
export const MOBILE_NAV: NavItem[] = [NAV.dashboard, NAV.training, NAV.nutrition, NAV.mind]

export const SETTINGS_ITEM = NAV.settings
export const ALL_NAV_ITEMS: NavItem[] = Object.values(NAV)

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function findNavItem(pathname: string) {
  return ALL_NAV_ITEMS.find((item) => isActivePath(pathname, item.href))
}
