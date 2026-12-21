"use client"

import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Minus,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Utensils,
  X,
} from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { Emoji } from "@/components/shared/emoji"
import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MEAL_SLOT_LABELS } from "@/config/constants"
import { useSupplementLogs, useSupplements } from "@/features/supplements/api/supplements"
import { computeLoggedTotals } from "@/features/supplements/engine/analysis"
import { foodEmoji, MEAL_SLOT_EMOJI } from "@/lib/emoji"
import { formatDate, formatNumber, formatSigned, isNum, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { MealAlternative, MealLogStatus } from "@/types/domain"

import { useAddExtraMeal, useDeleteExtraMeal, useExtraMeals } from "../api/extra-meals"
import { computeFoodMacros, findCatalogFoodById, matchCatalogFoodByName } from "../engine/food-catalog"
import {
  type CustomFoodEntry,
  effectiveItemMacros,
  effectiveMealTotals,
  formatEntryAmount,
  itemScaleFactor,
  type MealLogDetails,
  parseMealLogDetails,
  type PlannedItemOverride,
  serializeMealLogDetails,
  summarizeMealModification,
} from "../engine/meal-log-details"
import { dayTotals, mealStructure } from "../engine/totals"
import type { DayWithMeals, MealItem, MealLog, MealWithItems } from "../types"
import { FoodPicker } from "./food-picker"

const STATUS: Array<{ s: MealLogStatus; label: string; icon: typeof Check; className: string }> = [
  { s: "done", label: "Fatto", icon: Check, className: "bg-gain/15 text-gain ring-gain/40" },
  { s: "swapped", label: "Sostituito", icon: Repeat, className: "bg-bia/15 text-bia ring-bia/40" },
  { s: "skipped", label: "Saltato", icon: X, className: "bg-warn/15 text-warn ring-warn/40" },
]

const RATIO_PRESETS = [
  { label: "½", value: 0.5 },
  { label: "¾", value: 0.75 },
  { label: "1×", value: 1 },
  { label: "1.5×", value: 1.5 },
  { label: "2×", value: 2 },
]

function shiftISO(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number)
  const dt = new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + n)
  const pad = (x: number) => String(x).padStart(2, "0")
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
}

function itemText(it: MealItem) {
  return `${it.food_name}${isNum(it.quantity) ? ` · ${formatNumber(it.quantity, 0)} ${it.unit}` : ""}`
}

function scaleEntryQuantity(entry: CustomFoodEntry, nextQty: number): CustomFoodEntry {
  const safeQty = Math.max(0.1, Math.round(nextQty * 10) / 10)
  if (entry.catalogId) {
    const food = findCatalogFoodById(entry.catalogId)
    if (food) {
      const m = computeFoodMacros(food, safeQty, entry.unit)
      return {
        ...entry,
        quantity: safeQty,
        grams: m.grams,
        kcal: m.kcal,
        protein_g: m.protein_g,
        carbs_g: m.carbs_g,
        fat_g: m.fat_g,
        fiber_g: m.fiber_g,
      }
    }
  }
  const factor = entry.quantity > 0 ? safeQty / entry.quantity : 1
  const r1 = (n: number) => Math.round(n * 10) / 10
  return {
    ...entry,
    quantity: safeQty,
    kcal: Math.round(entry.kcal * factor),
    protein_g: r1(entry.protein_g * factor),
    carbs_g: r1(entry.carbs_g * factor),
    fat_g: r1(entry.fat_g * factor),
    ...(entry.fiber_g !== undefined ? { fiber_g: r1(entry.fiber_g * factor) } : {}),
  }
}

function alternativeToEntries(alt: MealAlternative): CustomFoodEntry[] {
  const rawItems = alt.items ?? []
  if (rawItems.length === 0) {
    return [
      {
        id: `alt-${Date.now()}`,
        catalogId: null,
        name: alt.title,
        quantity: 1,
        unit: "porzione",
        kcal: isNum(alt.kcal) ? Math.round(alt.kcal) : 0,
        protein_g: 0,
        carbs_g: 0,
        fat_g: 0,
      },
    ]
  }
  const out: CustomFoodEntry[] = rawItems.map((it, idx) => {
    const match = matchCatalogFoodByName(it.food)
    const qty = isNum(it.quantity) && it.quantity > 0 ? it.quantity : 1
    const unit = it.unit?.trim() || (match ? match.defaultUnit : "g")
    if (match) {
      const m = computeFoodMacros(match, qty, unit)
      return {
        id: `alt-${Date.now()}-${idx}`,
        catalogId: match.id,
        name: it.food,
        quantity: qty,
        unit,
        grams: m.grams,
        kcal: m.kcal,
        protein_g: m.protein_g,
        carbs_g: m.carbs_g,
        fat_g: m.fat_g,
        fiber_g: m.fiber_g,
      }
    }
    return {
      id: `alt-${Date.now()}-${idx}`,
      catalogId: null,
      name: it.food,
      quantity: qty,
      unit,
      kcal: isNum(alt.kcal) ? Math.round(alt.kcal / rawItems.length) : 0,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 0,
    }
  })
  return out
}

interface EditingState {
  mealId: string
  mode: "done" | "swapped"
}

interface Props {
  day: DayWithMeals
  date: string
  onDateChange: (d: string) => void
  logs: MealLog[]
  onSet: (mealId: string, status: MealLogStatus | null, notes?: string | null) => void
  /** primo giorno di cui sono caricati i dati (non si torna più indietro) */
  minDate?: string
}

export function MealChecklist({ day, date, onDateChange, logs, onSet, minDate }: Props) {
  const [openAlt, setOpenAlt] = useState<string | null>(null)
  const [showOrigSwap, setShowOrigSwap] = useState<Record<string, boolean>>({})
  const [editing, setEditing] = useState<EditingState | null>(null)
  const [draft, setDraft] = useState<MealLogDetails>({})
  const [showAddInDone, setShowAddInDone] = useState(false)

  const [openExtraForm, setOpenExtraForm] = useState(false)
  const [openExtraPicker, setOpenExtraPicker] = useState(false)
  const [extraLabel, setExtraLabel] = useState("")
  const [extraKcal, setExtraKcal] = useState("")
  const [extraFree, setExtraFree] = useState(true)

  const today = todayISO()
  const extrasFrom = minDate ?? shiftISO(today, -30)
  const extrasQ = useExtraMeals(extrasFrom)
  const addExtra = useAddExtraMeal(extrasFrom)
  const delExtra = useDeleteExtraMeal(extrasFrom)
  const supQ = useSupplements()
  const supLogsQ = useSupplementLogs(extrasFrom)

  const dayExtras = useMemo(() => (extrasQ.data ?? []).filter((x) => x.log_date === date), [extrasQ.data, date])
  const dayLogMap = useMemo(() => new Map(logs.filter((l) => l.log_date === date).map((l) => [l.meal_id, l])), [logs, date])
  const plannedDay = useMemo(() => dayTotals(day), [day])

  const doneCount = day.meals.filter((m) => dayLogMap.get(m.id)?.status === "done").length
  const completedCount = day.meals.filter((m) => {
    const st = dayLogMap.get(m.id)?.status
    return st === "done" || st === "swapped"
  }).length
  const remainingMealIds = day.meals.filter((m) => !dayLogMap.has(m.id)).map((m) => m.id)

  const consumed = useMemo(() => {
    let kcal = 0
    let p = 0
    let c = 0
    let f = 0
    for (const m of day.meals) {
      const log = dayLogMap.get(m.id)
      if (!log || (log.status !== "done" && log.status !== "swapped")) continue
      const eff = effectiveMealTotals(m, log)
      kcal += eff.macros.kcal
      p += eff.macros.protein_g
      c += eff.macros.carbs_g
      f += eff.macros.fat_g
    }
    const extraKcalSum = dayExtras.reduce((sum, x) => sum + (x.est_kcal ?? 0), 0)
    const supLogged = computeLoggedTotals(supQ.data ?? [], supLogsQ.data ?? [], date, null)
    const supP = supLogged.highlights.proteinG
    const supC = supLogged.highlights.carbsG
    return {
      kcal: kcal + extraKcalSum + supP * 4 + supC * 4,
      p: p + supP,
      c: c + supC,
      f,
      supP,
      supC,
      extraKcalSum,
    }
  }, [day.meals, dayLogMap, dayExtras, supQ.data, supLogsQ.data, date])

  function openEditor(meal: MealWithItems, mode: "done" | "swapped") {
    const existing = parseMealLogDetails(dayLogMap.get(meal.id)?.notes) ?? {}
    if (mode === "done") {
      setDraft({
        overrides: existing.overrides ? { ...existing.overrides } : {},
        chosenOptions: existing.chosenOptions ? { ...existing.chosenOptions } : {},
        addedItems: existing.addedItems ? [...existing.addedItems] : [],
        note: existing.note ?? null,
      })
      setShowAddInDone(false)
    } else {
      setDraft({
        swappedItems: existing.swappedItems ? [...existing.swappedItems] : [],
        alternativeTitle: existing.alternativeTitle ?? null,
        note: existing.note ?? null,
      })
    }
    setEditing({ mealId: meal.id, mode })
  }

  function closeEditor() {
    setEditing(null)
    setShowAddInDone(false)
  }

  function handleStatusClick(meal: MealWithItems, next: MealLogStatus) {
    const current = dayLogMap.get(meal.id)?.status ?? null
    if (current === next) {
      onSet(meal.id, null, null)
      if (editing?.mealId === meal.id) closeEditor()
      return
    }
    if (next === "swapped") {
      const existingNotes = dayLogMap.get(meal.id)?.notes ?? null
      onSet(meal.id, "swapped", existingNotes)
      openEditor(meal, "swapped")
      return
    }
    if (next === "done") {
      const existing = parseMealLogDetails(dayLogMap.get(meal.id)?.notes)
      const cleanedNotes =
        existing && (existing.overrides || existing.chosenOptions || existing.addedItems?.length)
          ? serializeMealLogDetails({
              overrides: existing.overrides,
              chosenOptions: existing.chosenOptions,
              addedItems: existing.addedItems,
              note: existing.note,
            })
          : null
      onSet(meal.id, "done", cleanedNotes)
      if (editing?.mealId === meal.id) closeEditor()
      return
    }
    // skipped
    onSet(meal.id, "skipped", null)
    if (editing?.mealId === meal.id) closeEditor()
  }

  function updateOverride(itemId: string, next: PlannedItemOverride | null) {
    setDraft((prev) => {
      const overrides = { ...(prev.overrides ?? {}) }
      if (!next || (!next.omitted && next.quantity === undefined && next.ratio === undefined)) {
        delete overrides[itemId]
      } else {
        overrides[itemId] = next
      }
      return { ...prev, overrides }
    })
  }

  function setItemOmitted(item: MealItem, omitted: boolean) {
    const cur = draft.overrides?.[item.id]
    if (omitted) {
      updateOverride(item.id, { itemId: item.id, omitted: true })
    } else {
      updateOverride(item.id, cur?.quantity !== undefined || cur?.ratio !== undefined ? { itemId: item.id, quantity: cur.quantity, ratio: cur.ratio } : null)
    }
  }

  function setItemQty(item: MealItem, qty: number) {
    const safe = Math.max(0, Math.round(qty * 10) / 10)
    if (isNum(item.quantity) && Math.abs(safe - item.quantity) < 0.05) {
      updateOverride(item.id, null)
    } else if (safe <= 0) {
      updateOverride(item.id, { itemId: item.id, omitted: true })
    } else {
      updateOverride(item.id, { itemId: item.id, quantity: safe })
    }
  }

  function setItemRatio(item: MealItem, ratio: number) {
    if (Math.abs(ratio - 1) < 0.01) {
      updateOverride(item.id, null)
    } else if (isNum(item.quantity) && item.quantity > 0) {
      const scaled = Math.max(0.5, Math.round(item.quantity * ratio * 10) / 10)
      updateOverride(item.id, { itemId: item.id, quantity: scaled })
    } else {
      updateOverride(item.id, { itemId: item.id, ratio })
    }
  }

  const kcalPct = plannedDay.kcal > 0 ? Math.min(100, (consumed.kcal / plannedDay.kcal) * 100) : 0

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Checklist pasti</h2>
          <p className="text-xs text-muted-foreground">
            {doneCount}/{day.meals.length} fatti
            {completedCount > doneCount ? ` · ${completedCount - doneCount} sost.` : ""} · {day.label}
          </p>
        </div>
        <div className="surface-inset flex w-full items-center justify-between gap-1 rounded-xl p-1 sm:w-auto">
          <Button
            variant="ghost"
            size="icon"
            className="size-9 rounded-lg sm:size-8"
            aria-label="Giorno precedente"
            disabled={Boolean(minDate && date <= minDate)}
            onClick={() => {
              closeEditor()
              onDateChange(shiftISO(date, -1))
            }}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="min-w-32 text-center text-sm font-medium sm:min-w-36">{date === today ? "Oggi" : formatDate(date, "medium")}</span>
          <Button
            variant="ghost"
            size="icon"
            className="size-9 rounded-lg sm:size-8"
            aria-label="Giorno successivo"
            disabled={date >= today}
            onClick={() => {
              closeEditor()
              onDateChange(shiftISO(date, 1))
            }}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      {/* Barra progresso pasti / kcal */}
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div
          className={cn("h-full rounded-full transition-[width] duration-500", kcalPct > 105 ? "bg-warn" : "bg-gain")}
          style={{ width: `${plannedDay.kcal > 0 ? kcalPct : day.meals.length ? (completedCount / day.meals.length) * 100 : 0}%` }}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl surface-inset px-3 py-2 text-xs tabular">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted-foreground">
          <span>
            <span className="font-semibold text-foreground">{formatNumber(consumed.kcal, 0)}</span>
            {plannedDay.kcal > 0 && <span className="text-muted-foreground"> / {formatNumber(plannedDay.kcal, 0)}</span>} kcal
          </span>
          <span>P {formatNumber(consumed.p, 0)} g</span>
          <span>C {formatNumber(consumed.c, 0)} g</span>
          <span>G {formatNumber(consumed.f, 0)} g</span>
          {(consumed.supP > 0 || consumed.supC > 0) && (
            <span className="rounded-full bg-neon/10 px-2 py-0.5 text-[10px] font-medium text-neon">
              +{formatNumber(consumed.supP, 0)}g P integr.
            </span>
          )}
        </div>
        {remainingMealIds.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 rounded-lg px-2 text-xs text-gain hover:text-gain"
            onClick={() => {
              for (const id of remainingMealIds) onSet(id, "done", null)
            }}
          >
            <CheckCheck className="size-3.5" />
            Segna tutti ({remainingMealIds.length})
          </Button>
        )}
      </div>

      <ul className="mt-4 space-y-3">
        {day.meals.map((m) => {
          const log = dayLogMap.get(m.id)
          const status = log?.status ?? null
          const details = parseMealLogDetails(log?.notes)
          const eff = effectiveMealTotals(m, log)
          const s = mealStructure(m)
          const isEditingThis = editing?.mealId === m.id
          const modSummary = summarizeMealModification(m, log)
          const deltaKcal = eff.isModified ? Math.round(eff.macros.kcal - eff.planned.kcal) : 0
          const draftEff = isEditingThis
            ? effectiveMealTotals(m, { status: editing.mode, notes: serializeMealLogDetails(draft) })
            : null
          const draftDelta = draftEff ? Math.round(draftEff.macros.kcal - draftEff.planned.kcal) : 0

          return (
            <li
              key={m.id}
              className={cn(
                "rounded-xl surface-inset p-3.5 transition-colors sm:p-4",
                status === "done" && "border-gain/30 bg-gain/[0.04]",
                status === "swapped" && "border-bia/30 bg-bia/[0.04]",
                status === "skipped" && "opacity-70",
              )}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-sm font-semibold">
                      <Emoji e={MEAL_SLOT_EMOJI[m.slot]} />
                      {m.label ?? MEAL_SLOT_LABELS[m.slot]}
                      {m.time_hint && <span className="ml-2 text-xs font-normal text-muted-foreground">{m.time_hint.slice(0, 5)}</span>}
                    </p>
                    {modSummary && (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset",
                          status === "swapped"
                            ? "bg-bia/15 text-bia ring-bia/30"
                            : "bg-gain/15 text-gain ring-gain/30",
                        )}
                      >
                        {modSummary}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] tabular text-muted-foreground">
                    <span className={cn(eff.isModified && "font-semibold text-foreground")}>
                      {formatNumber(eff.macros.kcal, 0)} kcal
                    </span>
                    {eff.isModified && (
                      <>
                        <span className="ml-1 line-through opacity-60">{formatNumber(eff.planned.kcal, 0)}</span>
                        {deltaKcal !== 0 && (
                          <span className={cn("ml-1 font-semibold", deltaKcal > 0 ? "text-warn" : "text-gain")}>
                            ({formatSigned(deltaKcal, 0)})
                          </span>
                        )}
                      </>
                    )}
                    {" · "}P {formatNumber(eff.macros.protein_g, 0)} g · C {formatNumber(eff.macros.carbs_g, 0)} g · G{" "}
                    {formatNumber(eff.macros.fat_g, 0)} g
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-1.5 sm:flex" role="group" aria-label={`Stato ${m.label ?? MEAL_SLOT_LABELS[m.slot]}`}>
                  {STATUS.map(({ s: st, label, icon: Icon, className }) => {
                    const active = status === st
                    return (
                      <button
                        key={st}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleStatusClick(m, st)}
                        className={cn(
                          "inline-flex h-9 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium ring-1 ring-inset transition-all active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8 sm:px-2.5",
                          active ? className : "text-muted-foreground ring-border hover:text-foreground",
                        )}
                      >
                        <Icon className="size-3.5" /> {label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* ── EDITOR INLINE: MODALITÀ FATTO (PORZIONI / OMETTI / EXTRA) ── */}
              {isEditingThis && editing.mode === "done" && draftEff && (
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
                      onClick={() => setDraft({ overrides: {}, chosenOptions: {}, addedItems: [], note: draft.note ?? null })}
                    >
                      <RotateCcw className="size-3" />
                      Ripristina piano
                    </Button>
                  </div>

                  {/* Alimenti fissi */}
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
                                onChange={(e) => setItemOmitted(it, !e.target.checked)}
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
                                    onClick={() => setItemQty(it, Math.max(0.5, curQty - step))}
                                    className="grid size-7 place-items-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground"
                                  >
                                    <Minus className="size-3" />
                                  </button>
                                  <Input
                                    type="number"
                                    min={0}
                                    step={it.quantity <= 15 ? 0.5 : 1}
                                    value={curQty}
                                    onChange={(e) => setItemQty(it, Number(e.target.value) || 0)}
                                    className="h-7 w-16 rounded-md px-1.5 text-center text-xs font-semibold tabular"
                                    aria-label={`Quantità ${it.food_name}`}
                                  />
                                  <span className="text-[11px] text-muted-foreground">{it.unit}</span>
                                  <button
                                    type="button"
                                    aria-label={`Aumenta ${it.food_name}`}
                                    onClick={() => setItemQty(it, curQty + step)}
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
                                      onClick={() => setItemRatio(it, rp.value)}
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

                    {/* Gruppi "oppure" */}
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
                                onChange={(e) => setItemOmitted(selectedOpt, e.target.checked)}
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
                                    setDraft((prev) => ({
                                      ...prev,
                                      chosenOptions: { ...(prev.chosenOptions ?? {}), [g.group]: opt.id },
                                    }))
                                    if (omitted) setItemOmitted(opt, false)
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
                                      onClick={() => setItemQty(selectedOpt, Math.max(0.5, curQty - step))}
                                      className="grid size-7 place-items-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground"
                                    >
                                      <Minus className="size-3" />
                                    </button>
                                    <Input
                                      type="number"
                                      min={0}
                                      step={selectedOpt.quantity <= 15 ? 0.5 : 1}
                                      value={curQty}
                                      onChange={(e) => setItemQty(selectedOpt, Number(e.target.value) || 0)}
                                      className="h-7 w-16 rounded-md px-1.5 text-center text-xs font-semibold tabular"
                                    />
                                    <span className="text-[11px] text-muted-foreground">{selectedOpt.unit}</span>
                                    <button
                                      type="button"
                                      onClick={() => setItemQty(selectedOpt, curQty + step)}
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
                                      onClick={() => setItemRatio(selectedOpt, rp.value)}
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

                  {/* Extra aggiunti al pasto */}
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
                              onClick={() =>
                                setDraft((prev) => ({ ...prev, addedItems: (prev.addedItems ?? []).filter((x) => x.id !== entry.id) }))
                              }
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
                          setDraft((prev) => ({ ...prev, addedItems: [...(prev.addedItems ?? []), entry] }))
                          setShowAddInDone(false)
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAddInDone(false)}
                        className="text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Chiudi ricerca alimenti
                      </button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-lg text-xs"
                      onClick={() => setShowAddInDone(true)}
                    >
                      <Plus className="size-3.5" />
                      Aggiungi alimento extra al pasto
                    </Button>
                  )}

                  {/* Riepilogo e salvataggio */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                    <div className="text-xs tabular">
                      <span className="font-semibold text-foreground">{formatNumber(draftEff.macros.kcal, 0)} kcal</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · P {formatNumber(draftEff.macros.protein_g, 0)} · C {formatNumber(draftEff.macros.carbs_g, 0)} · G{" "}
                        {formatNumber(draftEff.macros.fat_g, 0)}
                      </span>
                      {draftDelta !== 0 && (
                        <span className={cn("ml-1.5 font-semibold", draftDelta > 0 ? "text-warn" : "text-gain")}>
                          ({formatSigned(draftDelta, 0)} kcal)
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      <Button type="button" variant="ghost" size="sm" className="h-8 rounded-lg text-xs" onClick={closeEditor}>
                        Annulla
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 rounded-lg text-xs"
                        onClick={() => {
                          onSet(m.id, "done", serializeMealLogDetails(draft))
                          closeEditor()
                          toast.success("Porzioni pasto salvate")
                        }}
                      >
                        <Check className="size-3.5" />
                        Salva pasto
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* ── EDITOR INLINE: MODALITÀ SOSTITUITO (CATALOGO ALIMENTI) ── */}
              {isEditingThis && editing.mode === "swapped" && draftEff && (
                <div className="mt-3 space-y-3 rounded-xl border border-bia/30 bg-background/55 p-3">
                  <div>
                    <p className="text-xs font-semibold text-bia">Cosa hai mangiato al posto del pasto previsto?</p>
                    <p className="text-[11px] text-muted-foreground">
                      Cerca uno o più alimenti dalla lista, imposta grammi o porzioni e calcoliamo subito calorie e macro reali.
                    </p>
                  </div>

                  {/* Scelta rapida dalle varianti equimacro del piano */}
                  {Array.isArray(m.alternatives) && m.alternatives.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10.5px] font-medium text-muted-foreground">Varianti del piano:</span>
                      {(m.alternatives as unknown as MealAlternative[]).map((alt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              alternativeTitle: alt.title,
                              swappedItems: alternativeToEntries(alt),
                            }))
                          }
                          className="rounded-full border border-bia/30 bg-bia/10 px-2.5 py-0.5 text-[10.5px] font-medium text-bia hover:bg-bia/20"
                        >
                          {alt.title}
                          {isNum(alt.kcal) ? ` · ${formatNumber(alt.kcal, 0)} kcal` : ""}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Alimenti sostituiti selezionati */}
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
                                P {formatNumber(entry.protein_g, 1)}g · C {formatNumber(entry.carbs_g, 1)}g · G{" "}
                                {formatNumber(entry.fat_g, 1)}g
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label={`Riduci ${entry.name}`}
                                onClick={() =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    swappedItems: (prev.swappedItems ?? []).map((x) =>
                                      x.id === entry.id ? scaleEntryQuantity(x, Math.max(isGrams ? 5 : 0.5, x.quantity - step)) : x,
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
                                  setDraft((prev) => ({
                                    ...prev,
                                    swappedItems: (prev.swappedItems ?? []).map((x) =>
                                      x.id === entry.id ? scaleEntryQuantity(x, x.quantity + step) : x,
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
                                  setDraft((prev) => ({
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
                    onAdd={(entry) => setDraft((prev) => ({ ...prev, swappedItems: [...(prev.swappedItems ?? []), entry] }))}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                    <div className="text-xs tabular">
                      {(draft.swappedItems ?? []).length > 0 ? (
                        <>
                          <span className="font-semibold text-foreground">{formatNumber(draftEff.macros.kcal, 0)} kcal</span>
                          <span className="text-muted-foreground">
                            {" "}
                            · P {formatNumber(draftEff.macros.protein_g, 0)} · C {formatNumber(draftEff.macros.carbs_g, 0)} · G{" "}
                            {formatNumber(draftEff.macros.fat_g, 0)}
                          </span>
                          <span className="ml-1.5 text-[11px] text-muted-foreground">
                            (piano: {formatNumber(draftEff.planned.kcal, 0)} ·{" "}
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
                    <div className="flex gap-1.5">
                      <Button type="button" variant="ghost" size="sm" className="h-8 rounded-lg text-xs" onClick={closeEditor}>
                        Annulla
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 rounded-lg text-xs"
                        onClick={() => {
                          onSet(m.id, "swapped", serializeMealLogDetails(draft))
                          closeEditor()
                          toast.success((draft.swappedItems ?? []).length > 0 ? "Sostituzione salvata" : "Pasto segnato come sostituito")
                        }}
                      >
                        <Check className="size-3.5" />
                        Salva sostituzione
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* ── VISTA CHIUSA: RIEPILOGO SOSTITUZIONE ── */}
              {!isEditingThis && status === "swapped" && details?.swappedItems && details.swappedItems.length > 0 && (
                <div className="mt-3 space-y-2 rounded-lg border border-bia/25 bg-bia/[0.06] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-bia">
                      Mangiato in sostituzione{details.alternativeTitle ? ` · ${details.alternativeTitle}` : ""}
                    </p>
                    <button
                      type="button"
                      onClick={() => openEditor(m, "swapped")}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-bia hover:underline"
                    >
                      <Pencil className="size-3" />
                      Modifica
                    </button>
                  </div>
                  <ul className="space-y-1 text-xs">
                    {details.swappedItems.map((entry) => (
                      <li key={entry.id} className="flex justify-between gap-2">
                        <span className="min-w-0 truncate">
                          <Emoji e={foodEmoji(entry.name)} />
                          <span className="font-medium">{entry.name}</span>
                          <span className="ml-1 text-muted-foreground">· {formatEntryAmount(entry.quantity, entry.unit)}</span>
                        </span>
                        <span className="shrink-0 tabular text-muted-foreground">{formatNumber(entry.kcal, 0)} kcal</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => setShowOrigSwap((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    <ChevronDown className={cn("size-3 transition-transform", showOrigSwap[m.id] && "rotate-180")} />
                    {showOrigSwap[m.id] ? "Nascondi piano originale" : "Mostra piano originale"}
                  </button>
                  {showOrigSwap[m.id] && (
                    <ul className="space-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                      {s.fixed.map((it) => (
                        <li key={it.id} className="flex justify-between gap-2">
                          <span>{itemText(it)}</span>
                          {isNum(it.kcal) && <span className="tabular">{formatNumber(it.kcal, 0)} kcal</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* ── VISTA CHIUSA: ALIMENTI DEL PIANO (con indicatori porzioni/omissioni) ── */}
              {!isEditingThis && !(status === "swapped" && details?.swappedItems && details.swappedItems.length > 0) && (
                <>
                  <ul className="mt-3 space-y-1 text-sm">
                    {s.fixed.map((it) => {
                      const ov = status === "done" ? details?.overrides?.[it.id] : undefined
                      const omitted = Boolean(ov?.omitted)
                      const scale = itemScaleFactor(it, ov)
                      const edited = !omitted && Math.abs(scale - 1) > 0.001
                      const itemMacros = effectiveItemMacros(it, ov)
                      const shownQty = ov?.quantity ?? it.quantity
                      return (
                        <li key={it.id} className={cn("flex justify-between gap-3", omitted && "opacity-55")}>
                          <span className="min-w-0">
                            <Emoji e={foodEmoji(it.food_name)} />
                            <span className={cn(omitted && "line-through")}>
                              {it.food_name}
                              {isNum(shownQty) ? (
                                <>
                                  {" · "}
                                  <span className={cn(edited && "font-semibold text-gain")}>
                                    {formatNumber(shownQty, Number.isInteger(shownQty) ? 0 : 1)} {it.unit}
                                  </span>
                                  {edited && isNum(it.quantity) && (
                                    <span className="ml-1 text-xs line-through text-muted-foreground">
                                      {formatNumber(it.quantity, 0)}
                                    </span>
                                  )}
                                </>
                              ) : null}
                            </span>
                            {omitted && (
                              <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                Non mangiato
                              </span>
                            )}
                            {edited && !isNum(it.quantity) && (
                              <span className="ml-1.5 rounded bg-gain/15 px-1.5 py-0.5 text-[10px] font-medium text-gain">
                                ×{formatNumber(scale, 2)}
                              </span>
                            )}
                          </span>
                          {isNum(it.kcal) && (
                            <span className={cn("shrink-0 text-xs tabular text-muted-foreground", edited && "font-semibold text-foreground")}>
                              {formatNumber(omitted ? 0 : itemMacros.kcal, 0)} kcal
                            </span>
                          )}
                        </li>
                      )
                    })}

                    {s.groups.map((g) => {
                      const chosenId = status === "done" ? details?.chosenOptions?.[g.group] : undefined
                      const defaultId = g.options[0]?.id
                      return (
                        <li key={g.group} className="rounded-lg border border-dashed px-2.5 py-1.5">
                          {g.options.map((it, i) => {
                            const isChosen = Boolean(chosenId) && it.id === chosenId
                            const ov = status === "done" ? details?.overrides?.[it.id] : undefined
                            const omitted = Boolean(ov?.omitted)
                            const itemMacros = effectiveItemMacros(it, ov)
                            const isDimmed = Boolean(chosenId) && !isChosen
                            const isDefaultSelected = !chosenId && it.id === defaultId && status === "done" && Boolean(ov)
                            return (
                              <div key={it.id} className={cn("flex justify-between gap-3", (isDimmed || omitted) && "opacity-50")}>
                                <span>
                                  {i > 0 && <span className="mr-1 text-xs italic text-muted-foreground">oppure</span>}
                                  <Emoji e={foodEmoji(it.food_name)} />
                                  <span className={cn(omitted && "line-through", isChosen && "font-semibold text-gain")}>
                                    {it.food_name}
                                    {isNum(ov?.quantity ?? it.quantity) ? ` · ${formatNumber(ov?.quantity ?? it.quantity, 0)} ${it.unit}` : ""}
                                  </span>
                                  {(isChosen || isDefaultSelected) && !omitted && (
                                    <span className="ml-1.5 rounded bg-gain/15 px-1.5 py-0.5 text-[10px] font-medium text-gain">scelto</span>
                                  )}
                                </span>
                                {isNum(it.kcal) && (
                                  <span className="shrink-0 text-xs tabular text-muted-foreground">
                                    {formatNumber(omitted ? 0 : itemMacros.kcal, 0)} kcal
                                  </span>
                                )}
                              </div>
                            )
                          })}
                        </li>
                      )
                    })}

                    {status === "done" &&
                      (details?.addedItems ?? []).map((extra) => (
                        <li key={extra.id} className="flex justify-between gap-3 text-xs">
                          <span>
                            <span className="mr-1.5 rounded bg-neon/10 px-1.5 py-0.5 text-[10px] font-semibold text-neon">+ Extra</span>
                            {extra.name} · {formatEntryAmount(extra.quantity, extra.unit)}
                          </span>
                          <span className="shrink-0 tabular text-muted-foreground">{formatNumber(extra.kcal, 0)} kcal</span>
                        </li>
                      ))}
                  </ul>

                  {/* Azioni rapide per personalizzare / sostituire */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/50 pt-2">
                    <button
                      type="button"
                      onClick={() => openEditor(m, "done")}
                      className="inline-flex items-center gap-1 text-[11.5px] font-medium text-gain hover:underline"
                    >
                      <SlidersHorizontal className="size-3" />
                      {eff.isModified && status === "done" ? "Modifica porzioni / ometti" : "Personalizza porzioni / ometti"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (status !== "swapped") onSet(m.id, "swapped", log?.notes ?? null)
                        openEditor(m, "swapped")
                      }}
                      className="inline-flex items-center gap-1 text-[11.5px] font-medium text-bia hover:underline"
                    >
                      <Repeat className="size-3" />
                      {status === "swapped" ? "Scegli alimenti sostituiti" : "Sostituisci con altri alimenti"}
                    </button>
                  </div>
                </>
              )}

              {m.notes && <p className="mt-2 text-xs text-muted-foreground">{m.notes}</p>}

              {Array.isArray(m.alternatives) && m.alternatives.length > 0 && !isEditingThis && (
                <div className="mt-2.5 border-t pt-2">
                  <button
                    type="button"
                    onClick={() => setOpenAlt(openAlt === m.id ? null : m.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-neon hover:underline"
                  >
                    <ChevronDown className={cn("size-3.5 transition-transform", openAlt === m.id && "rotate-180")} />
                    Varianti equimacro ({m.alternatives.length})
                  </button>
                  {openAlt === m.id && (
                    <div className="mt-2 space-y-2">
                      {(m.alternatives as unknown as MealAlternative[]).map((alt, idx) => (
                        <div key={idx} className="rounded-lg bg-background/50 p-2.5 text-xs ring-1 ring-inset ring-border/70">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="font-semibold">{alt.title}</p>
                            {isNum(alt.kcal) && <span className="tabular text-muted-foreground">{formatNumber(alt.kcal, 0)} kcal</span>}
                          </div>
                          {alt.items?.length > 0 && (
                            <p className="mt-1 text-muted-foreground">
                              {alt.items.map((x) => `${x.food}${isNum(x.quantity) ? ` ${formatNumber(x.quantity, 0)} ${x.unit ?? "g"}` : ""}`).join(" · ")}
                            </p>
                          )}
                          {alt.notes && <p className="mt-0.5 italic text-muted-foreground">{alt.notes}</p>}
                          <button
                            type="button"
                            onClick={() => {
                              const entries = alternativeToEntries(alt)
                              const notes = serializeMealLogDetails({ alternativeTitle: alt.title, swappedItems: entries })
                              onSet(m.id, "swapped", notes)
                              setOpenAlt(null)
                              toast.success(`Sostituito con "${alt.title}"`)
                            }}
                            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-bia hover:underline"
                          >
                            <Repeat className="size-3" />
                            Usa questa variante oggi
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {/* Pasto libero / Extra del giorno */}
      <div className="mt-5 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Utensils className="size-3.5 text-bia" />
            <span>Pasto libero / Extra del giorno</span>
            {dayExtras.length > 0 && <span className="text-muted-foreground">({dayExtras.length})</span>}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 rounded-lg text-xs"
            onClick={() => {
              setOpenExtraForm((v) => !v)
              setOpenExtraPicker(false)
            }}
          >
            <Plus className="size-3.5" />
            {openExtraForm ? "Chiudi" : "Aggiungi extra"}
          </Button>
        </div>

        {openExtraForm && (
          <form
            className="mt-3 space-y-2.5 rounded-xl border bg-background/40 p-3"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!extraLabel.trim()) return
              const kNum = extraKcal.trim() ? Number(extraKcal) : null
              try {
                await addExtra.mutateAsync({
                  log_date: date,
                  label: extraLabel,
                  est_kcal: kNum && Number.isFinite(kNum) && kNum >= 0 ? Math.round(kNum) : null,
                  is_free_meal: extraFree,
                })
                setExtraLabel("")
                setExtraKcal("")
                setOpenExtraForm(false)
                setOpenExtraPicker(false)
                toast.success("Pasto extra registrato")
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Errore registrazione extra")
              }
            }}
          >
            <div className="grid gap-2 sm:grid-cols-[1fr_110px_auto]">
              <Input
                value={extraLabel}
                onChange={(e) => setExtraLabel(e.target.value)}
                placeholder="Es. Pizza con amici, gelato, cena fuori..."
                className="h-10 rounded-xl"
                required
              />
              <Input
                type="number"
                min={0}
                max={6000}
                value={extraKcal}
                onChange={(e) => setExtraKcal(e.target.value)}
                placeholder="kcal (opz.)"
                className="h-10 rounded-xl"
              />
              <Button type="submit" size="sm" className="h-10 w-full rounded-xl sm:w-auto" disabled={addExtra.isPending}>
                Salva
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={extraFree}
                  onChange={(e) => setExtraFree(e.target.checked)}
                  className="size-3.5 accent-[var(--bia)]"
                />
                Pasto libero programmato (non penalizza il punteggio di aderenza)
              </label>
              <button
                type="button"
                onClick={() => setOpenExtraPicker((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-neon hover:underline"
              >
                <Search className="size-3" />
                {openExtraPicker ? "Chiudi lista alimenti" : "Cerca kcal dalla lista"}
              </button>
            </div>
            {openExtraPicker && (
              <FoodPicker
                compact
                addLabel="Usa questo"
                onAdd={(entry) => {
                  setExtraLabel(`${entry.name} (${formatEntryAmount(entry.quantity, entry.unit)})`)
                  setExtraKcal(String(Math.round(entry.kcal)))
                  setOpenExtraPicker(false)
                }}
              />
            )}
          </form>
        )}

        {dayExtras.length > 0 && (
          <ul className="mt-2.5 space-y-1.5">
            {dayExtras.map((ex) => (
              <li key={ex.id} className="surface-inset flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-medium">{ex.label}</span>
                  {ex.est_kcal !== null && <span className="ml-2 tabular text-muted-foreground">· {formatNumber(ex.est_kcal, 0)} kcal</span>}
                  {ex.is_free_meal && (
                    <span className="ml-2 rounded-full bg-bia/15 px-2 py-0.5 text-[10px] font-medium text-bia">Pasto libero</span>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Elimina ${ex.label}`}
                  onClick={() => delExtra.mutate(ex.id)}
                  className="rounded p-1 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </GlassCard>
  )
}
