"use client"

import { BookmarkPlus, Check, Minus, Plus, Trash2 } from "lucide-react"
import dynamic from "next/dynamic"
import { toast } from "sonner"

import { useSessionUser } from "@/components/layout/session-user-context"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { formatNumber, formatSigned, isNum } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { MealAlternative } from "@/types/domain"

import { useSavedMeals } from "../../api/saved-meals"
import { formatEntryAmount, type CustomFoodEntry, type MealLogDetails } from "../../engine/meal-log-details"

const FoodPicker = dynamic(() => import("../food-picker").then((m) => m.FoodPicker), {
  ssr: false,
  loading: () => <Skeleton className="h-36 rounded-xl" />,
})

interface Props {
  alternatives: MealAlternative[]
  draft: MealLogDetails
  draftKcal: number
  draftP: number
  draftC: number
  draftF: number
  plannedKcal: number
  draftDelta: number
  onSetDraft: (updater: (prev: MealLogDetails) => MealLogDetails) => void
  onPickAlternative: (alt: MealAlternative) => void
  onScaleEntry: (entry: CustomFoodEntry, nextQty: number) => CustomFoodEntry
  onCancel: () => void
  onSave: () => void
}

export function MealSwapEditor({
  alternatives,
  draft,
  draftKcal,
  draftP,
  draftC,
  draftF,
  plannedKcal,
  draftDelta,
  onSetDraft,
  onPickAlternative,
  onScaleEntry,
  onCancel,
  onSave,
}: Props) {
  const user = useSessionUser()
  const { meals: savedMeals, saveMeal } = useSavedMeals(user.id)

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-bia/30 bg-background/55 p-3">
      <div>
        <p className="text-xs font-semibold text-bia">Cosa hai mangiato al posto del pasto previsto?</p>
        <p className="text-[11px] text-muted-foreground">
          Cerca uno o più alimenti, usa un pasto salvato in 1 tocco o scegli una variante equimacro.
        </p>
      </div>

      {savedMeals.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] font-medium text-muted-foreground">Preferiti 1-tap:</span>
          {savedMeals.slice(0, 6).map((sm) => (
            <button
              key={sm.id}
              type="button"
              onClick={() =>
                onSetDraft((prev) => ({
                  ...prev,
                  alternativeTitle: sm.title,
                  swappedItems: sm.items.map((it, i) => ({ ...it, id: `sm-${Date.now()}-${i}` })),
                }))
              }
              className="rounded-full border border-gain/30 bg-gain/10 px-2.5 py-0.5 text-[10.5px] font-medium text-gain hover:bg-gain/20"
            >
              {sm.title} · {sm.totalKcal} kcal
            </button>
          ))}
        </div>
      )}

      {alternatives.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] font-medium text-muted-foreground">Varianti del piano:</span>
          {alternatives.map((alt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onPickAlternative(alt)}
              className="rounded-full border border-bia/30 bg-bia/10 px-2.5 py-0.5 text-[10.5px] font-medium text-bia hover:bg-bia/20"
            >
              {alt.title}
              {isNum(alt.kcal) ? ` · ${formatNumber(alt.kcal, 0)} kcal` : ""}
            </button>
          ))}
        </div>
      )}

      {(draft.swappedItems ?? []).length > 0 && (
        <ul className="space-y-1.5">
          {(draft.swappedItems ?? []).map((entry) => {
            const isGrams = entry.unit === "g" || entry.unit === "ml"
            const step = isGrams ? 10 : 0.5
            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-bia/25 bg-bia/[0.06] px-2.5 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{entry.name}</p>
                  <p className="text-[10.5px] tabular text-muted-foreground">
                    P {formatNumber(entry.protein_g, 1)}g · C {formatNumber(entry.carbs_g, 1)}g · G {formatNumber(entry.fat_g, 1)}g
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Riduci ${entry.name}`}
                    onClick={() =>
                      onSetDraft((prev) => ({
                        ...prev,
                        swappedItems: (prev.swappedItems ?? []).map((x) =>
                          x.id === entry.id ? onScaleEntry(x, Math.max(isGrams ? 5 : 0.5, x.quantity - step)) : x,
                        ),
                      }))
                    }
                    className="grid size-6 place-items-center rounded border border-border bg-background text-muted-foreground hover:text-foreground"
                  >
                    <Minus className="size-3" />
                  </button>
                  <span className="min-w-14 text-center text-[11px] font-semibold tabular">
                    {formatEntryAmount(entry.quantity, entry.unit)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Aumenta ${entry.name}`}
                    onClick={() =>
                      onSetDraft((prev) => ({
                        ...prev,
                        swappedItems: (prev.swappedItems ?? []).map((x) =>
                          x.id === entry.id ? onScaleEntry(x, x.quantity + step) : x,
                        ),
                      }))
                    }
                    className="grid size-6 place-items-center rounded border border-border bg-background text-muted-foreground hover:text-foreground"
                  >
                    <Plus className="size-3" />
                  </button>
                  <span className="min-w-14 text-right font-semibold tabular">{formatNumber(entry.kcal, 0)} kcal</span>
                  <button
                    type="button"
                    aria-label={`Elimina ${entry.name}`}
                    onClick={() =>
                      onSetDraft((prev) => ({
                        ...prev,
                        swappedItems: (prev.swappedItems ?? []).filter((x) => x.id !== entry.id),
                      }))
                    }
                    className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <FoodPicker
        addLabel="Aggiungi sostituzione"
        onAdd={(entry) => onSetDraft((prev) => ({ ...prev, swappedItems: [...(prev.swappedItems ?? []), entry] }))}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
        <div className="text-xs tabular">
          {(draft.swappedItems ?? []).length > 0 ? (
            <>
              <span className="font-semibold text-foreground">{formatNumber(draftKcal, 0)} kcal</span>
              <span className="text-muted-foreground">
                {" "}
                · P {formatNumber(draftP, 0)} · C {formatNumber(draftC, 0)} · G {formatNumber(draftF, 0)}
              </span>
              <span className="ml-1.5 text-[11px] text-muted-foreground">
                (piano: {formatNumber(plannedKcal, 0)} ·{" "}
                <span className={cn("font-semibold", draftDelta > 0 ? "text-warn" : "text-gain")}>
                  {formatSigned(draftDelta, 0)}
                </span>
                )
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">Aggiungi almeno un alimento per calcolare le kcal reali</span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(draft.swappedItems ?? []).length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-lg text-xs"
              onClick={() => {
                const items = draft.swappedItems ?? []
                const title = draft.alternativeTitle || items.map((i) => i.name).slice(0, 2).join(" + ")
                saveMeal(title, items)
                toast.success("Salvato tra i pasti preferiti 1-tap")
              }}
            >
              <BookmarkPlus className="size-3.5" />
              Salva 1-tap
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" className="h-8 rounded-lg text-xs" onClick={onCancel}>
            Annulla
          </Button>
          <Button type="button" size="sm" className="h-8 rounded-lg text-xs" onClick={onSave}>
            <Check className="size-3.5" />
            Salva sostituzione
          </Button>
        </div>
      </div>
    </div>
  )
}
