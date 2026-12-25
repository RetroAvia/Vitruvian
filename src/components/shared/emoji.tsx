import {
  Activity,
  Apple,
  ArrowDownToLine,
  Bean,
  Beef,
  Bone,
  Briefcase,
  Carrot,
  Citrus,
  Coffee,
  Cookie,
  CupSoda,
  Droplets,
  Dumbbell,
  Egg,
  Fish,
  Flame,
  FlaskConical,
  Footprints,
  Grip,
  Leaf,
  Milk,
  Moon,
  Nut,
  PersonStanding,
  Pill,
  Pizza,
  Salad,
  Sandwich,
  ShieldCheck,
  Soup,
  Sparkles,
  Sun,
  Utensils,
  Wheat,
  Wine,
  Zap,
  type LucideIcon,
} from "lucide-react"

import { cn } from "@/lib/utils"

import { resolveGlyph, type GlyphSpec } from "./emoji-map"

const ICON_BY_NAME: Record<GlyphSpec["icon"], LucideIcon> = {
  activity: Activity,
  apple: Apple,
  arrow_down: ArrowDownToLine,
  bean: Bean,
  beef: Beef,
  bone: Bone,
  briefcase: Briefcase,
  carrot: Carrot,
  citrus: Citrus,
  coffee: Coffee,
  cookie: Cookie,
  cup_soda: CupSoda,
  droplets: Droplets,
  dumbbell: Dumbbell,
  egg: Egg,
  fish: Fish,
  flame: Flame,
  flask: FlaskConical,
  footprints: Footprints,
  grip: Grip,
  leaf: Leaf,
  milk: Milk,
  moon: Moon,
  nut: Nut,
  person_standing: PersonStanding,
  pill: Pill,
  pizza: Pizza,
  salad: Salad,
  sandwich: Sandwich,
  shield_check: ShieldCheck,
  soup: Soup,
  sparkles: Sparkles,
  sun: Sun,
  utensils: Utensils,
  wheat: Wheat,
  wine: Wine,
  zap: Zap,
}

/**
 * Icona vettoriale semantica a larghezza fissa (sostituisce le emoji Unicode nella UI),
 * sempre ignorata dagli screen reader.
 */
export function Emoji({ e, className }: { e: string; className?: string }) {
  const spec = resolveGlyph(e)
  const Icon = ICON_BY_NAME[spec.icon]
  return <Icon aria-hidden="true" className={cn("mr-1.5 inline-block size-[1em] shrink-0 align-[-0.125em]", spec.colorClass, className)} />
}
