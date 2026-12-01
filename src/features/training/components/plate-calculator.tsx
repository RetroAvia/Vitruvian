"use client"

import { Disc2 } from "lucide-react"
import { useState } from "react"

import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

export const STANDARD_PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const
export const ALL_PLATE_CHOICES_KG = [25, 20, 15, 10, 5, 2.5, 1.25, 0.5] as const

export const BARBELL_PRESETS = [
  { id: "olympic", label: "20 kg Olimpico", kg: 20 },
  { id: "female", label: "15 kg Donna", kg: 15 },
  { id: "ez", label: "10 kg EZ", kg: 10 },
] as const

export interface PlateAllocation {
  barKg: number
  targetKg: number
  achievedKg: number
  remainderKg: number
  perSide: Array<{ weight: number; count: number }>
}

/**
 * Calcola in modo greedy i dischi per ciascun lato del bilanciere dato un peso target totale.
 */
export function computePlatesPerSide(
  targetKg: number,
  barKg: number,
  availablePlates: readonly number[] = STANDARD_PLATES_KG,
): PlateAllocation {
  const safeBar = Number.isFinite(barKg) && barKg >= 0 ? barKg : 20
  const safeTarget = Number.isFinite(targetKg) && targetKg > 0 ? targetKg : 0
  if (safeTarget <= safeBar) {
    return { barKg: safeBar, targetKg: safeTarget, achievedKg: safeBar, remainderKg: 0, perSide: [] }
  }

  let remSide = Math.round(((safeTarget - safeBar) / 2) * 1000) / 1000
  const perSide: Array<{ weight: number; count: number }> = []
  const sorted = [...availablePlates].filter((p) => p > 0).sort((a, b) => b - a)

  for (const plate of sorted) {
    if (remSide + 1e-6 < plate) continue
    const count = Math.floor((remSide + 1e-6) / plate)
    if (count > 0) {
      perSide.push({ weight: plate, count })
      remSide = Math.round((remSide - count * plate) * 1000) / 1000
    }
  }

  const sideSum = perSide.reduce((s, x) => s + x.weight * x.count, 0)
  const achievedKg = Math.round((safeBar + sideSum * 2) * 100) / 100
  const remainderKg = Math.max(0, Math.round((safeTarget - achievedKg) * 100) / 100)

  return { barKg: safeBar, targetKg: safeTarget, achievedKg, remainderKg, perSide }
}

const PLATE_TONE: Record<number, string> = {
  25: "border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300",
  20: "border-blue-500/40 bg-blue-500/15 text-blue-700 dark:text-blue-300",
  15: "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
  10: "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  5: "border-border bg-card text-foreground",
  2.5: "border-purple-500/40 bg-purple-500/15 text-purple-700 dark:text-purple-300",
  1.25: "border-border/70 bg-muted text-muted-foreground",
  0.5: "border-border/60 bg-muted/60 text-muted-foreground",
}

export function PlateCalculator({
  initialTargetKg,
  sex,
}: {
  initialTargetKg: number | null
  sex: "male" | "female" | null
}) {
  const availablePlates = useUiStore((s) => s.availablePlates)
  const [barKg, setBarKg] = useState<number>(sex === "female" ? 15 : 20)
  const [targetRaw, setTargetRaw] = useState<string>(
    initialTargetKg && initialTargetKg > 0 ? String(initialTargetKg).replace(".", ",") : "60",
  )

  const parsedTarget = Number(targetRaw.replace(",", "."))
  const platesToUse = availablePlates?.length ? availablePlates : STANDARD_PLATES_KG
  const calc = computePlatesPerSide(Number.isFinite(parsedTarget) ? parsedTarget : 0, barKg, platesToUse)

  return (
    <div className="surface-inset animate-page-in space-y-3 rounded-2xl p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Disc2 className="size-3.5 text-neon" />
          Calcolo dischi per lato
        </span>
        <div className="flex flex-wrap gap-1">
          {BARBELL_PRESETS.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setBarKg(b.kg)}
              className={cn(
                "rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
                barKg === b.kg ? "border-neon/50 bg-neon/10 text-neon" : "border-border/70 text-muted-foreground hover:text-foreground",
              )}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-muted-foreground">
          Carico totale (kg)
          <input
            type="text"
            inputMode="decimal"
            value={targetRaw}
            onChange={(e) => setTargetRaw(e.target.value)}
            className="h-8 w-20 rounded-lg border border-input bg-background px-2 text-center font-semibold text-foreground tabular focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <span className="text-muted-foreground tabular">
          Reale: <strong className="text-foreground">{calc.achievedKg} kg</strong>
          {calc.remainderKg > 0 && ` (−${calc.remainderKg} kg)`}
        </span>
      </div>

      {calc.perSide.length === 0 ? (
        <p className="text-muted-foreground">Solo bilanciere ({calc.barKg} kg): nessun disco da caricare.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-muted-foreground">Per lato:</span>
          {calc.perSide.map((p) => (
            <span
              key={p.weight}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold tabular",
                PLATE_TONE[p.weight] ?? "border-border bg-muted",
              )}
            >
              {p.count > 1 ? `${p.count}× ` : ""}
              {String(p.weight).replace(".", ",")} kg
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
