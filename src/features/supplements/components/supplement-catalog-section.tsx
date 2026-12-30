"use client"

import { Check, ChevronDown, Package, Pause, Pencil, Play, Search, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { GlassCard } from "@/components/shared/glass-card"
import { SectionHeader } from "@/components/shared/section-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import {
  SUPPLEMENT_FORM_LABELS,
  SUPPLEMENT_FREQUENCY_LABELS,
  SUPPLEMENT_TIMINGS,
  type SupplementTiming,
} from "@/config/constants"
import { formatDate, formatNumber, isNum, todayISO } from "@/lib/format"
import { useSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import type { Supplement } from "@/types/domain"

import { useDeleteSupplement, useSetSupplementActive } from "../api/supplements"
import { resolveNutrient } from "../engine/nutrients"
import { evaluateSupplementStock, type SupplementStockMap } from "../engine/stock"
import { FREQ_FILTERS, supplementVisual, type FreqFilter, type SortKey } from "./supplement-shared"

interface Props {
  active: Supplement[]
  suspended: Supplement[]
  filteredActive: Supplement[]
  takenSet: Set<string>
  stockMap: SupplementStockMap
  freqFilter: FreqFilter
  onFreqFilterChange: (f: FreqFilter) => void
  sortBy: SortKey
  onSortByChange: (s: SortKey) => void
  searchQuery: string
  onSearchQueryChange: (q: string) => void
  dateLabel: string
  onToggleTaken: (s: Supplement) => void
  onEdit: (s: Supplement) => void
}

export function SupplementCatalogSection({
  active,
  suspended,
  filteredActive,
  takenSet,
  stockMap,
  freqFilter,
  onFreqFilterChange,
  sortBy,
  onSortByChange,
  searchQuery,
  onSearchQueryChange,
  dateLabel,
  onToggleTaken,
  onEdit,
}: Props) {
  return (
    <>
      <section className="mt-8">
        <SectionHeader
          title={`In uso (${active.length})`}
          description="Segna rapidamente ciò che hai preso, oppure modifica dose, orari e composizione"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="Cerca prodotto o attivo…"
                  className="h-9 w-48 rounded-xl pl-8 text-xs sm:w-56"
                />
              </div>
              <NativeSelect
                aria-label="Ordina integratori"
                value={sortBy}
                onChange={(e) => onSortByChange(e.target.value as SortKey)}
                className="h-9 w-36 rounded-xl text-xs"
              >
                <option value="timing">Per orario</option>
                <option value="name">Per nome</option>
                <option value="frequency">Per frequenza</option>
              </NativeSelect>
            </div>
          }
        />

        <div className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {FREQ_FILTERS.map((f) => {
            const count = f.id === "all" ? active.length : active.filter((s) => s.frequency === f.id).length
            if (f.id !== "all" && count === 0) return null
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onFreqFilterChange(f.id)}
                className={cn(
                  "h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition-colors",
                  freqFilter === f.id ? "border-neon/40 bg-neon/12 text-neon" : "border-border/70 text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label} <span className="opacity-70">({count})</span>
              </button>
            )
          })}
        </div>

        <div className="stagger grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredActive.map((s) => (
            <SupplementCard
              key={s.id}
              s={s}
              taken={takenSet.has(s.id)}
              stockMap={stockMap}
              onToggleTaken={() => onToggleTaken(s)}
              onEdit={() => onEdit(s)}
              dateLabel={dateLabel}
            />
          ))}
        </div>
        {filteredActive.length === 0 && (
          <p className="surface-inset mt-3 rounded-xl p-6 text-center text-sm text-muted-foreground">
            Nessun integratore corrisponde ai filtri selezionati.
          </p>
        )}
      </section>

      {suspended.length > 0 && (
        <section className="mt-8">
          <SectionHeader title={`Sospesi (${suspended.length})`} description="Non contano nelle dosi e nella checklist" />
          <div className="grid gap-3 opacity-80 md:grid-cols-2 xl:grid-cols-3">
            {suspended.map((s) => (
              <SupplementCard
                key={s.id}
                s={s}
                taken={false}
                stockMap={stockMap}
                onToggleTaken={() => undefined}
                onEdit={() => onEdit(s)}
                dateLabel="oggi"
              />
            ))}
          </div>
        </section>
      )}
    </>
  )
}

function SupplementCard({
  s,
  taken,
  stockMap,
  onToggleTaken,
  onEdit,
  dateLabel,
}: {
  s: Supplement
  taken: boolean
  stockMap: SupplementStockMap
  onToggleTaken: () => void
  onEdit: () => void
  dateLabel: string
}) {
  const setActive = useSetSupplementActive()
  const del = useDeleteSupplement()
  const play = useSound()
  const [confirm, setConfirm] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const vis = supplementVisual(s)
  const Icon = vis.icon
  const stock = evaluateSupplementStock(s, stockMap[s.id])
  const shownIngredients = expanded ? s.ingredients : s.ingredients.slice(0, 6)

  return (
    <GlassCard accent={taken ? "gain" : stock.status === "low" || stock.status === "empty" ? "warn" : "none"} className="hover-lift flex flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ring-1 ring-inset", vis.cls)}>
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{s.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {[s.brand, s.dose_label ?? SUPPLEMENT_FORM_LABELS[s.form]].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-0.5">
          <Button variant="ghost" size="icon" className="size-8 rounded-lg" aria-label={`Modifica ${s.name}`} onClick={onEdit}>
            <Pencil className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-lg"
            aria-label={s.is_active ? `Sospendi ${s.name}` : `Riprendi ${s.name}`}
            onClick={() => {
              play("tap")
              setActive.mutate(
                { id: s.id, active: !s.is_active, today: todayISO(), startDate: s.start_date },
                {
                  onSuccess: () => toast.success(s.is_active ? `${s.name} sospeso` : `${s.name} di nuovo in uso`),
                  onError: (e) => toast.error(e.message),
                },
              )
            }}
          >
            {s.is_active ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-lg text-danger hover:text-danger"
            aria-label={`Elimina ${s.name}`}
            onClick={() => setConfirm(true)}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1">
        <span className="rounded-full bg-accent/60 px-2 py-0.5 text-[11px] text-foreground/85">
          {formatNumber(s.servings_per_day, s.servings_per_day % 1 ? 1 : 0)}×/giorno · {SUPPLEMENT_FREQUENCY_LABELS[s.frequency]}
          {s.days_per_week && s.frequency !== "daily" ? ` (${s.days_per_week}/sett.)` : ""}
        </span>
        {s.timing.map((t) => (
          <span key={t} className="rounded-full bg-neon/10 px-2 py-0.5 text-[11px] font-medium text-neon">
            {SUPPLEMENT_TIMINGS[t as SupplementTiming] ?? t}
          </span>
        ))}
        {stock.status !== "untracked" && (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular",
              stock.status === "empty"
                ? "bg-danger/15 text-danger"
                : stock.status === "low"
                  ? "bg-warn/15 text-warn"
                  : "bg-muted text-muted-foreground",
            )}
          >
            <Package className="size-3" />
            {stock.status === "empty"
              ? "Esaurito"
              : stock.daysRemaining !== null
                ? `~${stock.daysRemaining} gg`
                : `${formatNumber(stock.servingsRemaining, 0)} dosi`}
          </span>
        )}
      </div>

      {s.ingredients.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs">
          {shownIngredients.map((i) => (
            <li key={`${i.code}-${i.name}`} className="flex justify-between gap-2">
              <span className="truncate text-muted-foreground">{resolveNutrient(i.code)?.name ?? i.name}</span>
              <span className="whitespace-nowrap font-medium tabular">
                {isNum(i.amount) ? `${formatNumber(i.amount, i.amount % 1 ? 2 : 0)} ${i.unit ?? ""}` : "—"}
              </span>
            </li>
          ))}
          {s.ingredients.length > 6 && (
            <li>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-neon hover:underline"
              >
                <ChevronDown className={cn("size-3 transition-transform", expanded && "rotate-180")} />
                {expanded ? "Mostra meno" : `Mostra altri ${s.ingredients.length - 6}`}
              </button>
            </li>
          )}
        </ul>
      )}

      {s.purpose && <p className="mt-3 text-xs italic text-muted-foreground">{s.purpose}</p>}

      {s.is_active && (
        <div className="mt-auto pt-3">
          <button
            type="button"
            onClick={onToggleTaken}
            aria-pressed={taken}
            className={cn(
              "flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-all active:scale-[0.98]",
              taken
                ? "border-gain/40 bg-gain/12 text-gain"
                : "border-border/70 bg-background/40 text-muted-foreground hover:border-neon/35 hover:text-foreground",
            )}
          >
            <Check className={cn("size-3.5", taken ? "opacity-100" : "opacity-60")} strokeWidth={taken ? 3 : 2} />
            {taken ? `Preso ${dateLabel}` : `Segna preso ${dateLabel}`}
          </button>
        </div>
      )}

      {!s.is_active && s.end_date && (
        <p className="mt-auto pt-2 text-[11px] text-muted-foreground">Sospeso dal {formatDate(s.end_date, "short")}</p>
      )}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Eliminare ${s.name}?`}
        description="Verranno eliminati anche i giorni spuntati nella checklist. Se l'hai solo interrotto, usa “Sospendi”."
        pending={del.isPending}
        onConfirm={async () => {
          try {
            await del.mutateAsync(s.id)
            setConfirm(false)
            toast.success("Integratore eliminato")
          } catch (e) {
            toast.error("Eliminazione non riuscita", { description: e instanceof Error ? e.message : undefined })
          }
        }}
      />
    </GlassCard>
  )
}
