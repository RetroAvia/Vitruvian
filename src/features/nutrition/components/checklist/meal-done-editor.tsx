"use client"

import { Check, Minus, Plus, RotateCcw, Trash2 } from "lucide-react"
import dynamic from "next/dynamic"

import { Emoji } from "@/components/shared/emoji"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { foodEmoji } from "@/lib/emoji"
import { formatNumber, formatSigned, isNum } from "@/lib/format"
import { cn } from "@/lib/utils"

import {
  effectiveItemMacros,
  formatEntryAmount,
  itemScaleFactor,
  type MealLogDetails,
  type PlannedItemOverride,
} from "../../engine/meal-log-details"
import type { MealStructure } from "../../engine/totals"
import type { MealItem } from "../../types"

const FoodPicker = dynamic(() => import("../food-picker").then((m) => m.FoodPicker), {
  ssr: false,
  loading: () => <Skeleton className="h-36 rounded-xl" />,
})

const RATIO_PRESETS = [
  { label: "½", value: 0.5 },
  { label: "¾", value: 0.75 },
  { label: "1×", value: 1 },
  { label: "1.5×", value: 1.5 },
  { label: "2×", value: 2 },
]

function itemText(it: MealItem) {
  return `${it.food_name}${isNum(it.quantity) ? ` · ${formatNumber(it.quantity, 0)} ${it.unit}` : ""}`
}

interface Props {
  structure: MealStructure
  draft: MealLogDetails
  draftKcal: number
  draftP: number
  draftC: number
  draftF: number
  draftDelta: number
  showAddInDone: boolean
  onShowAddInDone: (v: boolean) => void
  onSetDraft: (updater: (prev: MealLogDetails) => MealLogDetails) => void
  onUpdateOverride: (itemId: string, next: PlannedItemOverride | null) => void
  onSetItemOmitted: (item: MealItem, omitted: boolean) => void
  onSetItemQty: (item: MealItem, qty: number) => void
  onSetItemRatio: (item: MealItem, ratio: number) => void
  onCancel: () => void
  onSave: () => void
}

export function MealDoneEditor({
  structure: s,
  draft,
  draftKcal,
  draftP,
  draftC,
  draftF,
  draftDelta,
  showAddInDone,
  onShowAddInDone,
  onSetDraft,
  onSetItemOmitted,
  onSetItemQty,
  onSetItemRatio,
  onCancel,
  onSave,
}: Props) {
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-gain/30 bg-background/55 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-gain">Personalizza porzioni e alimenti mangiati</p>
          <p className="text-[11px] text-muted-foreground">
            Togli la spunta se non hai mangiato un alimento, oppure modifica grammi e porzioni.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 rounded-lg px-2 text-[11px] text-muted-foreground hover:text-foreground"
          onClick={() => onSetDraft(() => ({ overrides: {}, chosenOptions: {}, addedItems: [], note: draft.note ?? null }))}
        >
          <RotateCcw className="size-3" />
          Ripristina piano
        </Button>
      </div>

      <ul className="space-y-2">
        {s.fixed.map((it) => {
          const ov = draft.overrides?.[it.id]
          const omitted = Boolean(ov?.omitted)
          const scale = itemScaleFactor(it, ov)
          const curQty = ov?.quantity ?? (isNum(it.quantity) ? it.quantity : null)
          const itemMacros = effectiveItemMacros(it, ov)
          const step = isNum(it.quantity) && it.quantity <= 15 ? 1 : 5
          return (
            <li
              key={it.id}
              className={cn(
                "rounded-lg border px-2.5 py-2 transition-colors",
                omitted ? "border-dashed border-border/60 opacity-60" : "border-border/80 bg-background/40",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <label className="flex min-w-0 cursor-pointer items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={!omitted}
                    onChange={(e) => onSetItemOmitted(it, !e.target.checked)}
                    className="size-4 shrink-0 rounded accent-[var(--gain)]"
                  />
                  <span className={cn("truncate", omitted && "line-through")}>
                    <Emoji e={foodEmoji(it.food_name)} />
                    {it.food_name}
                  </span>
                </label>
                <span className="shrink-0 text-[11px] font-semibold tabular text-muted-foreground">
                  {omitted ? "0 kcal" : isNum(it.kcal) ? `${formatNumber(itemMacros.kcal, 0)} kcal` : "—"}
                </span>
              </div>

              {!omitted && (
                <div className="mt-2 flex flex-wrap items-center gap-2 pl-6">
                  {isNum(it.quantity) && curQty !== null ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Riduci ${it.food_name}`}
                        onClick={() => onSetItemQty(it, Math.max(0.5, curQty - step))}
                        className="grid size-7 place-items-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground"
                      >
                        <Minus className="size-3" />
                      </button>
                      <Input
                        type="number"
                        min={0}
                        step={it.quantity <= 15 ? 0.5 : 1}
                        value={curQty}
                        onChange={(e) => onSetItemQty(it, Number(e.target.value) || 0)}
                        className="h-7 w-16 rounded-md px-1.5 text-center text-xs font-semibold tabular"
                        aria-label={`Quantità ${it.food_name}`}
                      />
                      <span className="text-[11px] text-muted-foreground">{it.unit}</span>
                      <button
                        type="button"
                        aria-label={`Aumenta ${it.food_name}`}
                        onClick={() => onSetItemQty(it, curQty + step)}
                        className="grid size-7 place-items-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground"
                      >
                        <Plus className="size-3" />
                      </button>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-1">
                    {RATIO_PRESETS.map((rp) => {
                      const active = Math.abs(scale - rp.value) < 0.04
                      return (
                        <button
                          key={rp.label}
                          type="button"
                          onClick={() => onSetItemRatio(it, rp.value)}
                          className={cn(
                            "h-6 rounded px-1.5 text-[10.5px] font-medium tabular transition-colors",
                            active ? "bg-gain/20 text-gain ring-1 ring-inset ring-gain/40" : "bg-muted text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {rp.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </li>
          )
        })}

        {s.groups.map((g) => {
          const selectedId = draft.chosenOptions?.[g.group] ?? g.options[0]?.id
          const selectedOpt = g.options.find((o) => o.id === selectedId) ?? g.options[0]
          if (!selectedOpt) return null
          const ov = draft.overrides?.[selectedOpt.id]
          const omitted = Boolean(ov?.omitted)
          const scale = itemScaleFactor(selectedOpt, ov)
          const curQty = ov?.quantity ?? (isNum(selectedOpt.quantity) ? selectedOpt.quantity : null)
          const itemMacros = effectiveItemMacros(selectedOpt, ov)
          const step = isNum(selectedOpt.quantity) && selectedOpt.quantity <= 15 ? 1 : 5
          return (
            <li key={g.group} className="space-y-2 rounded-lg border border-dashed border-border/80 bg-background/40 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">Scegli alternativa</span>
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={omitted}
                    onChange={(e) => onSetItemOmitted(selectedOpt, e.target.checked)}
                    className="size-3.5 accent-[var(--warn)]"
                  />
                  Saltata
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {g.options.map((opt) => {
                  const isSel = opt.id === selectedOpt.id && !omitted
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onSetDraft((prev) => ({
                          ...prev,
                          chosenOptions: { ...(prev.chosenOptions ?? {}), [g.group]: opt.id },
                        }))
                        if (omitted) onSetItemOmitted(opt, false)
                      }}
                      className={cn(
                        "rounded-lg border px-2.5 py-1 text-left text-[11px] font-medium transition-colors",
                        isSel ? "border-gain/40 bg-gain/15 text-gain" : "border-border text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Emoji e={foodEmoji(opt.food_name)} />
                      {itemText(opt)}
                    </button>
                  )
                })}
              </div>
              {!omitted && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {isNum(selectedOpt.quantity) && curQty !== null && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSetItemQty(selectedOpt, Math.max(0.5, curQty - step))}
                          className="grid size-7 place-items-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground"
                        >
                          <Minus className="size-3" />
                        </button>
                        <Input
                          type="number"
                          min={0}
                          step={selectedOpt.quantity <= 15 ? 0.5 : 1}
                          value={curQty}
                          onChange={(e) => onSetItemQty(selectedOpt, Number(e.target.value) || 0)}
                          className="h-7 w-16 rounded-md px-1.5 text-center text-xs font-semibold tabular"
                        />
                        <span className="text-[11px] text-muted-foreground">{selectedOpt.unit}</span>
                        <button
                          type="button"
                          onClick={() => onSetItemQty(selectedOpt, curQty + step)}
                          className="grid size-7 place-items-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground"
                        >
                          <Plus className="size-3" />
                        </button>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1">
                      {RATIO_PRESETS.map((rp) => (
                        <button
                          key={rp.label}
                          type="button"
                          onClick={() => onSetItemRatio(selectedOpt, rp.value)}
                          className={cn(
                            "h-6 rounded px-1.5 text-[10.5px] font-medium tabular",
                            Math.abs(scale - rp.value) < 0.04
                              ? "bg-gain/20 text-gain ring-1 ring-inset ring-gain/40"
                              : "bg-muted text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {rp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold tabular text-muted-foreground">
                    {isNum(selectedOpt.kcal) ? `${formatNumber(itemMacros.kcal, 0)} kcal` : "—"}
                  </span>
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {(draft.addedItems ?? []).length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">Aggiunti al pasto</p>
          {(draft.addedItems ?? []).map((entry) => (
            <div key={entry.id} className="flex items-center justify-between gap-2 rounded-lg border border-neon/25 bg-neon/[0.05] px-2.5 py-1.5 text-xs">
              <div className="min-w-0">
                <span className="font-medium">{entry.name}</span>
                <span className="ml-1.5 text-muted-foreground">· {formatEntryAmount(entry.quantity, entry.unit)}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-semibold tabular">{formatNumber(entry.kcal, 0)} kcal</span>
                <button
                  type="button"
                  aria-label={`Rimuovi ${entry.name}`}
                  onClick={() => onSetDraft((prev) => ({ ...prev, addedItems: (prev.addedItems ?? []).filter((x) => x.id !== entry.id) }))}
                  className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAddInDone ? (
        <div className="space-y-1.5">
          <FoodPicker
            compact
            addLabel="Aggiungi al pasto"
            onAdd={(entry) => {
              onSetDraft((prev) => ({ ...prev, addedItems: [...(prev.addedItems ?? []), entry] }))
              onShowAddInDone(false)
            }}
          />
          <button type="button" onClick={() => onShowAddInDone(false)} className="text-[11px] text-muted-foreground hover:text-foreground">
            Chiudi ricerca alimenti
          </button>
        </div>
      ) : (
        <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg text-xs" onClick={() => onShowAddInDone(true)}>
          <Plus className="size-3.5" />
          Aggiungi alimento extra al pasto
        </Button>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
        <div className="text-xs tabular">
          <span className="font-semibold text-foreground">{formatNumber(draftKcal, 0)} kcal</span>
          <span className="text-muted-foreground">
            {" "}
            · P {formatNumber(draftP, 0)} · C {formatNumber(draftC, 0)} · G {formatNumber(draftF, 0)}
          </span>
          {draftDelta !== 0 && (
            <span className={cn("ml-1.5 font-semibold", draftDelta > 0 ? "text-warn" : "text-gain")}>
              ({formatSigned(draftDelta, 0)} kcal)
            </span>
          )}
        </div>
        <div className="flex gap-1.5">
          <Button type="button" variant="ghost" size="sm" className="h-8 rounded-lg text-xs" onClick={onCancel}>
            Annulla
          </Button>
          <Button type="button" size="sm" className="h-8 rounded-lg text-xs" onClick={onSave}>
            <Check className="size-3.5" />
            Salva pasto
          </Button>
        </div>
      </div>
    </div>
  )
}
