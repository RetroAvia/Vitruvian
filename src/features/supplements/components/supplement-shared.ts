"use client"

import { Dumbbell, Leaf, Moon, Pill, Shield, Sparkles, Sun, Zap, type LucideIcon } from "lucide-react"

import type { Supplement, SupplementFrequency } from "@/types/domain"

import type { OptionalReason } from "../engine/analysis"
import { resolveNutrient, type NutrientDef } from "../engine/nutrients"

export type TotalsMode = "logged" | "plan"
export type NutrientGroupFilter = "all" | NutrientDef["group"]
export type FreqFilter = "all" | SupplementFrequency
export type SortKey = "timing" | "name" | "frequency"

export const GROUP_FILTERS: Array<{ id: NutrientGroupFilter; label: string }> = [
  { id: "all", label: "Tutti" },
  { id: "vitamin", label: "Vitamine" },
  { id: "mineral", label: "Minerali" },
  { id: "performance", label: "Prestazione" },
  { id: "fatty_acid", label: "Omega-3" },
  { id: "other", label: "Adattogeni & Altro" },
]

export const FREQ_FILTERS: Array<{ id: FreqFilter; label: string }> = [
  { id: "all", label: "Tutti" },
  { id: "daily", label: "Tutti i giorni" },
  { id: "training_days", label: "Allenamento" },
  { id: "as_needed", label: "Al bisogno" },
  { id: "weekly", label: "Settimanali" },
  { id: "cycle", label: "A cicli" },
]

export const FREQ_RANK: Record<SupplementFrequency, number> = {
  daily: 0,
  cycle: 1,
  training_days: 2,
  weekly: 3,
  as_needed: 4,
}

export const REASON_LABELS: Record<OptionalReason, string> = {
  training_days: "Allenamento",
  as_needed: "Al bisogno",
  weekly_done: "Quota sett. OK",
}

export function supplementVisual(s: Supplement): { icon: LucideIcon; cls: string } {
  const n = s.name.toLowerCase()
  const codes = new Set(s.ingredients.map((i) => (resolveNutrient(i.code) ?? resolveNutrient(i.name))?.code ?? i.code.toLowerCase()))

  if (codes.has("melatonin") || n.includes("melatonin") || n.includes("sonno") || n.includes("sleep")) {
    return { icon: Moon, cls: "bg-bia/15 text-bia ring-bia/25" }
  }
  if (codes.has("vitamin_d") || n.includes("vitamina d") || n.includes("d3")) {
    return { icon: Sun, cls: "bg-warn/15 text-warn ring-warn/25" }
  }
  if (codes.has("caffeine") || codes.has("creatine") || n.includes("caffein") || n.includes("creatin") || n.includes("pre-workout")) {
    return { icon: Zap, cls: "bg-neon/15 text-neon ring-neon/25" }
  }
  if (codes.has("protein") || codes.has("eaa") || n.includes("whey") || n.includes("eaa") || n.includes("bcaa") || n.includes("prote")) {
    return { icon: Dumbbell, cls: "bg-neon/15 text-neon ring-neon/25" }
  }
  if (codes.has("zinc") || codes.has("vitamin_c") || n.includes("zinco") || n.includes("immun")) {
    return { icon: Shield, cls: "bg-gain/15 text-gain ring-gain/25" }
  }
  if (codes.has("biotin") || codes.has("hydrolyzed_keratin") || codes.has("collagen") || n.includes("biotin") || n.includes("capelli") || n.includes("collag")) {
    return { icon: Sparkles, cls: "bg-bia/15 text-bia ring-bia/25" }
  }
  if (codes.has("ashwagandha") || codes.has("rhodiola") || codes.has("l_theanine") || n.includes("ashwa") || n.includes("theanin") || n.includes("teanin") || n.includes("rodio")) {
    return { icon: Leaf, cls: "bg-gain/15 text-gain ring-gain/25" }
  }
  return { icon: Pill, cls: "bg-muted text-muted-foreground ring-border" }
}
