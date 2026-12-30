"use client"

import { Minus, Plus, Search, Sparkles, X } from "lucide-react"
import { useMemo, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatNumber } from "@/lib/format"
import { cn } from "@/lib/utils"

import {
  type CatalogFood,
  computeFoodMacros,
  FOOD_CATEGORIES,
  FOOD_CATEGORY_LABELS,
  type FoodCategory,
  getFoodUnits,
  searchCatalogFoods,
} from "../engine/food-catalog"
import { createCustomFoodEntryFromCatalog, type CustomFoodEntry } from "../engine/meal-log-details"

interface FoodPickerProps {
  onAdd: (entry: CustomFoodEntry) => void
  placeholder?: string
  addLabel?: string
  compact?: boolean
  defaultQuery?: string
}

const PORTION_PRESETS = [0.5, 1, 1.5, 2]
const GRAM_PRESETS = [50, 80, 100, 150, 200]
const SMALL_GRAM_PRESETS = [10, 15, 20, 30, 50]

export function FoodPicker({
  onAdd,
  placeholder = "Cerca alimento (es. pasta, pollo, pizza, yogurt, mela)...",
  addLabel = "Aggiungi",
  compact = false,
  defaultQuery = "",
}: FoodPickerProps) {
  const [query, setQuery] = useState(defaultQuery)
  const [category, setCategory] = useState<FoodCategory | "all">("all")
  const [selected, setSelected] = useState<CatalogFood | null>(null)
  const [unit, setUnit] = useState<string>("g")
  const [qty, setQty] = useState<number>(100)
  const [customMode, setCustomMode] = useState(false)

  // Campi per alimento personalizzato
  const [cName, setCName] = useState("")
  const [cQty, setCQty] = useState("1")
  const [cUnit, setCUnit] = useState("porzione")
  const [cKcal, setCKcal] = useState("")
  const [cP, setCP] = useState("")
  const [cC, setCC] = useState("")
  const [cF, setCF] = useState("")

  const results = useMemo(() => searchCatalogFoods(query, category, compact ? 18 : 30), [query, category, compact])

  const unitOptions = useMemo(() => (selected ? getFoodUnits(selected) : []), [selected])
  const preview = useMemo(() => (selected ? computeFoodMacros(selected, qty, unit) : null), [selected, qty, unit])

  const isBaseUnit = selected ? unit === selected.baseUnit : true
  const step = isBaseUnit ? (selected && selected.defaultQty <= 30 && unit === selected.defaultUnit ? 5 : 10) : 0.5
  const presets = isBaseUnit
    ? selected && selected.defaultQty <= 30 && selected.defaultUnit === selected.baseUnit
      ? SMALL_GRAM_PRESETS
      : GRAM_PRESETS
    : PORTION_PRESETS

  function selectFood(food: CatalogFood) {
    setSelected(food)
    setUnit(food.defaultUnit)
    setQty(food.defaultQty)
    setCustomMode(false)
  }

  function switchUnit(nextUnit: string) {
    if (!selected) return
    const nextIsBase = nextUnit === selected.baseUnit
    const curIsBase = unit === selected.baseUnit
    setUnit(nextUnit)
    if (nextIsBase && !curIsBase) {
      const curPortion = selected.portions.find((p) => p.label === unit)
      setQty(curPortion ? Math.max(5, Math.round(curPortion.grams * qty)) : selected.defaultQty)
    } else if (!nextIsBase && curIsBase) {
      const nextPortion = selected.portions.find((p) => p.label === nextUnit)
      if (nextPortion && nextPortion.grams > 0) {
        const est = Math.round((qty / nextPortion.grams) * 2) / 2
        setQty(Math.max(0.5, est))
      } else {
        setQty(1)
      }
    } else if (!nextIsBase) {
      setQty(1)
    }
  }

  function commitCatalogItem() {
    if (!selected || qty <= 0) return
    const entry = createCustomFoodEntryFromCatalog(selected, qty, unit)
    onAdd(entry)
    setSelected(null)
    setQuery("")
  }

  function openCustomFromQuery() {
    setSelected(null)
    setCustomMode(true)
    if (query.trim() && !cName) setCName(query.trim())
  }

  function commitCustomItem() {
    const kcalNum = Number(cKcal)
    const qtyNum = Number(cQty)
    if (!cName.trim() || !Number.isFinite(kcalNum) || kcalNum < 0) return
    const entry: CustomFoodEntry = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      catalogId: null,
      name: cName.trim(),
      quantity: Number.isFinite(qtyNum) && qtyNum > 0 ? Math.round(qtyNum * 10) / 10 : 1,
      unit: cUnit.trim() || "porzione",
      kcal: Math.round(kcalNum),
      protein_g: Math.max(0, Number(cP) || 0),
      carbs_g: Math.max(0, Number(cC) || 0),
      fat_g: Math.max(0, Number(cF) || 0),
    }
    onAdd(entry)
    setCName("")
    setCQty("1")
    setCUnit("porzione")
    setCKcal("")
    setCP("")
    setCC("")
    setCF("")
    setCustomMode(false)
    setQuery("")
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-border/80 bg-background/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {customMode ? "Alimento personalizzato" : selected ? "Scegli dose o porzioni" : "Cerca nella lista alimenti"}
        </p>
        <button
          type="button"
          onClick={() => {
            if (customMode) {
              setCustomMode(false)
            } else {
              openCustomFromQuery()
            }
          }}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-neon hover:underline"
        >
          <Sparkles className="size-3" />
          {customMode ? "Torna alla lista" : "Inserimento manuale"}
        </button>
      </div>

      {customMode ? (
        <div className="space-y-2.5">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_78px_100px]">
            <Input
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Nome alimento (es. Focaccia ripiena)"
              className="h-9 rounded-lg text-xs"
            />
            <Input
              type="number"
              min={0.1}
              step={0.5}
              value={cQty}
              onChange={(e) => setCQty(e.target.value)}
              placeholder="Qtà"
              className="h-9 rounded-lg text-xs tabular"
            />
            <Input
              value={cUnit}
              onChange={(e) => setCUnit(e.target.value)}
              placeholder="Unità (g, pz...)"
              className="h-9 rounded-lg text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div>
              <label className="mb-0.5 block text-[10px] font-medium text-muted-foreground">kcal *</label>
              <Input
                type="number"
                min={0}
                max={5000}
                value={cKcal}
                onChange={(e) => setCKcal(e.target.value)}
                placeholder="es. 320"
                className="h-9 rounded-lg text-xs tabular"
              />
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] font-medium text-muted-foreground">Proteine (g)</label>
              <Input
                type="number"
                min={0}
                max={500}
                step={0.5}
                value={cP}
                onChange={(e) => setCP(e.target.value)}
                placeholder="opz."
                className="h-9 rounded-lg text-xs tabular"
              />
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] font-medium text-muted-foreground">Carbo (g)</label>
              <Input
                type="number"
                min={0}
                max={500}
                step={0.5}
                value={cC}
                onChange={(e) => setCC(e.target.value)}
                placeholder="opz."
                className="h-9 rounded-lg text-xs tabular"
              />
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] font-medium text-muted-foreground">Grassi (g)</label>
              <Input
                type="number"
                min={0}
                max={500}
                step={0.5}
                value={cF}
                onChange={(e) => setCF(e.target.value)}
                placeholder="opz."
                className="h-9 rounded-lg text-xs tabular"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" className="h-8 rounded-lg text-xs" onClick={() => setCustomMode(false)}>
              Annulla
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-lg text-xs"
              disabled={!cName.trim() || !cKcal.trim()}
              onClick={commitCustomItem}
            >
              <Plus className="size-3.5" />
              {addLabel}
            </Button>
          </div>
        </div>
      ) : selected && preview ? (
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{selected.name}</p>
              <p className="text-[11px] tabular text-muted-foreground">
                {selected.kcal} kcal / 100 {selected.baseUnit} · P {formatNumber(selected.protein_g, 1)} · C{" "}
                {formatNumber(selected.carbs_g, 1)} · G {formatNumber(selected.fat_g, 1)}
              </p>
            </div>
            <button
              type="button"
              aria-label="Cambia alimento"
              onClick={() => setSelected(null)}
              className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {unitOptions.map((opt) => (
              <button
                key={opt.unit}
                type="button"
                onClick={() => switchUnit(opt.unit)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  unit === opt.unit
                    ? "border-neon/40 bg-neon/10 text-neon"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9 rounded-lg"
                aria-label="Diminuisci quantità"
                onClick={() => setQty((q) => Math.max(isBaseUnit ? 1 : 0.5, Math.round((q - step) * 10) / 10))}
              >
                <Minus className="size-3.5" />
              </Button>
              <Input
                type="number"
                min={0.1}
                step={isBaseUnit ? 1 : 0.5}
                value={qty}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  setQty(Number.isFinite(n) && n >= 0 ? n : 0)
                }}
                className="h-9 w-20 rounded-lg text-center text-sm font-semibold tabular"
                aria-label="Quantità"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9 rounded-lg"
                aria-label="Aumenta quantità"
                onClick={() => setQty((q) => Math.round((q + step) * 10) / 10)}
              >
                <Plus className="size-3.5" />
              </Button>
            </div>
            <div className="flex flex-wrap gap-1">
              {presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setQty(p)}
                  className={cn(
                    "h-7 rounded-md px-2 text-[11px] font-medium tabular transition-colors",
                    Math.abs(qty - p) < 0.01 ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground",
                  )}
                >
                  {p === 0.5 ? "½" : p}
                  {isBaseUnit ? selected.baseUnit : ""}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg surface-inset px-3 py-2 text-xs tabular">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <span className="font-semibold text-foreground">{formatNumber(preview.kcal, 0)} kcal</span>
              <span className="text-muted-foreground">P {formatNumber(preview.protein_g, 1)}g</span>
              <span className="text-muted-foreground">C {formatNumber(preview.carbs_g, 1)}g</span>
              <span className="text-muted-foreground">G {formatNumber(preview.fat_g, 1)}g</span>
              {!isBaseUnit && (
                <span className="text-[10px] text-muted-foreground">
                  (~{formatNumber(preview.grams, 0)} {selected.baseUnit})
                </span>
              )}
            </div>
            <Button type="button" size="sm" className="h-8 rounded-lg text-xs" disabled={qty <= 0} onClick={commitCatalogItem}>
              <Plus className="size-3.5" />
              {addLabel}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="h-9 rounded-lg pl-8 pr-8 text-xs"
            />
            {query && (
              <button
                type="button"
                aria-label="Cancella ricerca"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="no-scrollbar flex gap-1 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={cn(
                "shrink-0 rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium transition-colors",
                category === "all"
                  ? "border-neon/40 bg-neon/10 text-neon"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              Tutti
            </button>
            {FOOD_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={cn(
                  "shrink-0 rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium transition-colors",
                  category === cat
                    ? "border-neon/40 bg-neon/10 text-neon"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {FOOD_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          {results.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-4 text-center">
              <p className="text-xs text-muted-foreground">Nessun alimento trovato per &ldquo;{query}&rdquo;.</p>
              <Button type="button" size="sm" variant="outline" className="h-7 rounded-lg text-xs" onClick={openCustomFromQuery}>
                <Plus className="size-3.5" />
                Aggiungi &ldquo;{query.trim() || "alimento"}&rdquo; manualmente
              </Button>
            </div>
          ) : (
            <ul className={cn("divide-y divide-border/50 overflow-y-auto rounded-lg border border-border/60", compact ? "max-h-44" : "max-h-56")}>
              {results.map((food) => {
                const defaultPortion = food.portions[0]
                return (
                  <li key={food.id}>
                    <button
                      type="button"
                      onClick={() => selectFood(food)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-muted/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{food.name}</p>
                        <p className="text-[10.5px] tabular text-muted-foreground">
                          P {formatNumber(food.protein_g, 0)} · C {formatNumber(food.carbs_g, 0)} · G {formatNumber(food.fat_g, 0)}
                          {defaultPortion ? ` · ${defaultPortion.label} ${defaultPortion.grams}${food.baseUnit}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10.5px] font-semibold tabular text-foreground">
                        {food.kcal} kcal
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
