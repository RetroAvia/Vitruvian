/**
 * Ponte deterministico tra Alimenti del Piano, Integratori Attivi ed Esami del Sangue.
 * Evidenzia rapidamente sinergie o possibili gap sui micronutrienti chiave senza bloat.
 */
import type { LabReportSummary } from "@/features/labs/engine/report"
import type { NutrientTotal } from "@/features/supplements/engine/analysis"

import type { DayWithMeals } from "../types"

export type MicroBridgeStatus = "covered" | "attention" | "gap"

export interface MicroBridgeItem {
  code: string
  label: string
  status: MicroBridgeStatus
  foodNote: string
  supplementNote: string
  labNote: string | null
  recommendation: string
}

interface Rule {
  code: string
  label: string
  foodPattern: RegExp
  supCodes: string[]
  labPattern: RegExp
  recommendationGap: string
}

const RULES: Rule[] = [
  {
    code: "vitamin_d",
    label: "Vitamina D",
    foodPattern: /salmone|sgombro|sardine|tonno|uova|tuorlo|aringa/i,
    supCodes: ["vitamin_d", "vitamina_d", "d3"],
    labPattern: /vit.*d|25[- ]?oh|colecalciferol/i,
    recommendationGap: "Valuta pesce grasso 2–3×/sett. o verifica col medico la quota di Vitamina D3.",
  },
  {
    code: "iron",
    label: "Ferro / Ferritina",
    foodPattern: /manzo|bresaola|fegato|lenticch|ceci|fagioli|spinaci|taccole|cozze|cavallo/i,
    supCodes: ["iron", "ferro"],
    labPattern: /ferritin|sideremi|ferro/i,
    recommendationGap: "Abbina fonti di ferro a Vitamina C (agrumi/kiwi) e controlla la ferritina periodica.",
  },
  {
    code: "b12",
    label: "Vitamina B12",
    foodPattern: /carne|manzo|pollo|tacchino|pesce|salmone|tonno|uova|latte|yogurt|ricotta|sgombro/i,
    supCodes: ["vitamin_b12", "b12", "cobalamin"],
    labPattern: /b12|cobalamin/i,
    recommendationGap: "Aumenta fonti animali regolari o valuta integrazione B12 se l'apporto è ridotto.",
  },
  {
    code: "magnesium",
    label: "Magnesio",
    foodPattern: /mandorl|noci|anacardi|semi|avena|cacao|spinaci|legumi|fagioli|banana|farro|quinoa/i,
    supCodes: ["magnesium", "magnesio"],
    labPattern: /magnes/i,
    recommendationGap: "Inserisci frutta secca, legumi, cereali integrali o valuta magnesio bisglicinato serale.",
  },
  {
    code: "omega3",
    label: "Omega-3 (EPA/DHA)",
    foodPattern: /salmone|sgombro|sardine|aringa|alici|acciug|trota|noci|semi di lino|semi di chia/i,
    supCodes: ["omega_3", "omega3", "epa", "dha", "fish_oil"],
    labPattern: /triglicerid|hdl|apob|crp|pcr/i,
    recommendationGap: "Punta a 2–3 porzioni/sett. di pesce azzurro o integra EPA/DHA titolati.",
  },
  {
    code: "zinc",
    label: "Zinco",
    foodPattern: /manzo|vitello|tacchino|ostrich|semi di zucca|ceci|lenticch|anacardi|parmigiano/i,
    supCodes: ["zinc", "zinco"],
    labPattern: /zinco|zinc/i,
    recommendationGap: "Integra fonti proteiche/semi di zucca e monitora di restare entro il limite EFSA (25 mg).",
  },
]

export function buildMicronutrientBridge(input: {
  day: DayWithMeals | null
  supTotals: NutrientTotal[]
  labs: LabReportSummary | null
}): MicroBridgeItem[] {
  const { day, supTotals, labs } = input
  const foodNames = (day?.meals ?? []).flatMap((m) => m.items.map((it) => it.food_name)).join(" · ")
  const items: MicroBridgeItem[] = []

  for (const r of RULES) {
    const hasFood = Boolean(foodNames && r.foodPattern.test(foodNames))
    const supMatch = supTotals.find((t) =>
      r.supCodes.some((c) => t.def.code.toLowerCase().includes(c) || t.def.name.toLowerCase().includes(c)),
    )
    const labMatch = labs?.series.find((s) => r.labPattern.test(s.name) || r.labPattern.test(s.code)) ?? null
    const labOutLow = labMatch?.latest.flag === "low"
    const labOutHigh = labMatch?.latest.flag === "high"

    let status: MicroBridgeStatus = "covered"
    let recommendation = "Copertura coerente tra dieta e integrazione."

    if (labOutLow) {
      status = "gap"
      recommendation = `Esame basso (${labMatch?.name}): ${r.recommendationGap}`
    } else if (labOutHigh && r.code === "omega3") {
      status = "attention"
      recommendation = "Valore lipidico/infiammatorio da monitorare: cura omega-3 e fibra solubile."
    } else if (labOutHigh) {
      status = "attention"
      recommendation = `Esame alto (${labMatch?.name}): evita dosi extra non concordate col medico.`
    } else if (!hasFood && !supMatch) {
      status = "attention"
      recommendation = r.recommendationGap
    }

    items.push({
      code: r.code,
      label: r.label,
      status,
      foodNote: hasFood ? "Presente nel menu" : "Assente oggi",
      supplementNote: supMatch ? `${Math.round(supMatch.avg * 10) / 10} ${supMatch.def.unit}/gg` : "Non integrato",
      labNote: labMatch
        ? `${labMatch.latest.value} ${labMatch.unit} (${labMatch.latest.flag === "low" ? "basso" : labMatch.latest.flag === "high" ? "alto" : "ok"})`
        : null,
      recommendation,
    })
  }

  return items.toSorted((a, b) => {
    const rank: Record<MicroBridgeStatus, number> = { gap: 0, attention: 1, covered: 2 }
    return rank[a.status] - rank[b.status]
  })
}
