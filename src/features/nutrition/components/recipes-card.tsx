"use client"

import { ChefHat, Clock, Sparkles } from "lucide-react"
import { useState } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { MEAL_SLOT_LABELS } from "@/config/constants"
import { formatNumber, isNum } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { DietRecipe, MealSlot } from "@/types/domain"

type Filter = "all" | "quick" | "elaborate"

export function RecipesCard({ recipes }: { recipes: DietRecipe[] }) {
  const [filter, setFilter] = useState<Filter>("all")
  const [openId, setOpenId] = useState<string | null>(null)

  if (recipes.length === 0) return null

  const quickCount = recipes.filter((r) => r.difficulty === "quick").length
  const elaborateCount = recipes.filter((r) => r.difficulty === "elaborate").length
  const shown = filter === "all" ? recipes : recipes.filter((r) => r.difficulty === filter)

  return (
    <GlassCard className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-xl bg-neon/10 text-neon ring-1 ring-inset ring-neon/25">
            <ChefHat className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold">Ricettario del piano</h2>
            <p className="text-xs text-muted-foreground">
              {recipes.length} {recipes.length === 1 ? "ricetta abbinata" : "ricette abbinate"} ai tuoi macro
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtra ricette">
          {[
            { id: "all" as const, label: `Tutte (${recipes.length})` },
            { id: "quick" as const, label: `Veloci ≤15′ (${quickCount})` },
            { id: "elaborate" as const, label: `Elaborate (${elaborateCount})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-colors",
                filter === f.id ? "bg-neon/10 text-neon ring-neon/40" : "text-muted-foreground ring-border hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {shown.map((r) => {
          const isOpen = openId === r.id
          const slotLabel = r.meal_slot && r.meal_slot in MEAL_SLOT_LABELS ? MEAL_SLOT_LABELS[r.meal_slot as MealSlot] : r.meal_slot
          return (
            <div key={r.id} className="surface-inset rounded-xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{r.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ring-1 ring-inset",
                        r.difficulty === "quick" ? "bg-gain/10 text-gain ring-gain/25" : "bg-bia/10 text-bia ring-bia/25",
                      )}
                    >
                      {r.difficulty === "quick" ? <Clock className="size-3" /> : <Sparkles className="size-3" />}
                      {r.difficulty === "quick" ? "Veloce" : "Elaborata"}
                    </span>
                    {isNum(r.prep_minutes) && <span>{r.prep_minutes} min</span>}
                    {slotLabel && <span>· {slotLabel}</span>}
                  </p>
                </div>
                {isNum(r.kcal) && (
                  <span className="shrink-0 rounded-lg bg-background/60 px-2 py-1 text-xs font-semibold tabular ring-1 ring-inset ring-border/60">
                    {formatNumber(r.kcal, 0)} kcal
                  </span>
                )}
              </div>

              {(isNum(r.protein_g) || isNum(r.carbs_g) || isNum(r.fat_g)) && (
                <p className="mt-2 text-[11px] tabular text-muted-foreground">
                  {isNum(r.protein_g) ? `P ${formatNumber(r.protein_g, 0)}g` : ""}
                  {isNum(r.carbs_g) ? ` · C ${formatNumber(r.carbs_g, 0)}g` : ""}
                  {isNum(r.fat_g) ? ` · G ${formatNumber(r.fat_g, 0)}g` : ""}
                </p>
              )}

              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : r.id)}
                className="mt-2.5 text-xs font-medium text-neon hover:underline"
              >
                {isOpen ? "Nascondi preparazione" : "Ingredienti e procedimento →"}
              </button>

              {isOpen && (
                <div className="mt-3 space-y-2.5 border-t pt-3 text-xs">
                  {r.ingredients.length > 0 && (
                    <div>
                      <p className="font-semibold text-muted-foreground">Ingredienti</p>
                      <ul className="mt-1 space-y-0.5">
                        {r.ingredients.map((it, idx) => (
                          <li key={idx}>
                            • {it.food}
                            {isNum(it.quantity) ? ` — ${formatNumber(it.quantity, 0)} ${it.unit ?? "g"}` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {r.steps.length > 0 && (
                    <div>
                      <p className="font-semibold text-muted-foreground">Preparazione</p>
                      <ol className="mt-1 list-inside list-decimal space-y-1 text-muted-foreground">
                        {r.steps.map((st, idx) => (
                          <li key={idx}>{st}</li>
                        ))}
                      </ol>
                    </div>
                  )}
                  {r.notes && <p className="italic text-muted-foreground">{r.notes}</p>}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </GlassCard>
  )
}
