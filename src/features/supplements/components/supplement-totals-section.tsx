"use client"

import { GlassCard } from "@/components/shared/glass-card"
import { SectionHeader } from "@/components/shared/section-header"
import { formatDate, formatNumber, isNum } from "@/lib/format"
import { cn } from "@/lib/utils"

import type { NutrientTotal, UnknownIngredient } from "../engine/analysis"
import { GROUP_FILTERS, type NutrientGroupFilter, type TotalsMode } from "./supplement-shared"

const STATUS_BAR: Record<NutrientTotal["status"], string> = {
  ok: "bg-gain",
  near: "bg-warn",
  over: "bg-danger",
  none: "bg-muted-foreground/40",
}

interface Props {
  totalsMode: TotalsMode
  onTotalsModeChange: (m: TotalsMode) => void
  groupFilter: NutrientGroupFilter
  onGroupFilterChange: (g: NutrientGroupFilter) => void
  shownTotalsSource: NutrientTotal[]
  visibleTotals: NutrientTotal[]
  shownUnknown: UnknownIngredient[]
  isToday: boolean
  selectedDate: string
  takenCount: number
  activeCount: number
}

export function SupplementTotalsSection({
  totalsMode,
  onTotalsModeChange,
  groupFilter,
  onGroupFilterChange,
  shownTotalsSource,
  visibleTotals,
  shownUnknown,
  isToday,
  selectedDate,
  takenCount,
  activeCount,
}: Props) {
  return (
    <section className="mt-8">
      <SectionHeader
        title="Dosi giornaliere per principio attivo"
        description={
          totalsMode === "logged"
            ? `Somma reale di ciò che hai spuntato ${isToday ? "oggi" : `il ${formatDate(selectedDate, "short")}`}`
            : "Somma teorica di tutti i prodotti attivi. Barra = % limite di sicurezza EFSA (UL)"
        }
        actions={
          <div className="flex max-w-full flex-wrap rounded-xl border border-border/70 bg-card/50 p-1 text-xs" role="group" aria-label="Modalità calcolo dosi">
            <button
              type="button"
              onClick={() => onTotalsModeChange("logged")}
              className={cn(
                "rounded-lg px-3 py-1 font-medium transition-colors",
                totalsMode === "logged" ? "bg-gain/15 text-gain" : "text-muted-foreground hover:text-foreground",
              )}
            >
              Assunto {isToday ? "oggi" : formatDate(selectedDate, "short")} ({takenCount})
            </button>
            <button
              type="button"
              onClick={() => onTotalsModeChange("plan")}
              className={cn(
                "rounded-lg px-3 py-1 font-medium transition-colors",
                totalsMode === "plan" ? "bg-neon/15 text-neon" : "text-muted-foreground hover:text-foreground",
              )}
            >
              Piano attivo ({activeCount})
            </button>
          </div>
        }
      />

      <div className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {GROUP_FILTERS.map((f) => {
          const count = f.id === "all" ? shownTotalsSource.length : shownTotalsSource.filter((t) => t.def.group === f.id).length
          if (f.id !== "all" && count === 0) return null
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onGroupFilterChange(f.id)}
              className={cn(
                "h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition-colors",
                groupFilter === f.id ? "border-neon/40 bg-neon/12 text-neon" : "border-border/70 text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label} <span className="opacity-70">({count})</span>
            </button>
          )
        })}
      </div>

      <GlassCard className="p-2 sm:p-4">
        {visibleTotals.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {totalsMode === "logged"
              ? "Nessun integratore segnato come preso in questa data. Spunta quelli in alto per vedere le dosi reali."
              : "Nessun principio attivo in questa categoria."}
          </p>
        ) : (
          <div className="w-full max-w-full overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm tabular">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-2 py-2 font-medium">Principio attivo</th>
                  <th className="px-2 py-2 text-right font-medium">{totalsMode === "logged" ? "Assunto" : "Al giorno"}</th>
                  <th className="px-2 py-2 font-medium">Limite di sicurezza</th>
                  <th className="px-2 py-2 font-medium">Fonti</th>
                </tr>
              </thead>
              <tbody>
                {visibleTotals.map((t) => (
                  <TotalRow key={t.def.code} t={t} mode={totalsMode} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {shownUnknown.length > 0 && (
          <p className="px-2 pt-3 text-xs text-muted-foreground">
            Senza quantità numerica o unità compatibile: {shownUnknown.map((u) => `${u.name} (${u.supplementName})`).join(", ")}.
          </p>
        )}
      </GlassCard>
    </section>
  )
}

function TotalRow({ t, mode }: { t: NutrientTotal; mode: TotalsMode }) {
  const shownValue = mode === "logged" ? t.perDay : t.def.basis === "avg" ? t.avg : t.perDay
  const d = t.def.unit === "g" ? (shownValue % 1 ? 2 : 1) : shownValue < 10 && shownValue % 1 ? 1 : 0
  return (
    <tr className="border-t border-border/60 transition-colors hover:bg-muted/20">
      <td className="px-2 py-2.5">
        <div className="flex items-center gap-1.5">
          <p className="font-medium">{t.def.name}</p>
          {t.def.isCustom && (
            <span className="rounded bg-muted px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-muted-foreground">
              Extra
            </span>
          )}
        </div>
        {isNum(t.pctRi) && <p className="text-[11px] text-muted-foreground">{formatNumber(t.pctRi, 0)}% del fabbisogno</p>}
      </td>
      <td className="whitespace-nowrap px-2 py-2.5 text-right font-semibold">
        {formatNumber(shownValue, d)} {t.def.unit}
        {mode === "plan" && t.def.basis === "avg" && Math.abs(t.avg - t.perDay) > 0.01 && (
          <span className="block text-[11px] font-normal text-muted-foreground">media settimanale</span>
        )}
      </td>
      <td className="min-w-[160px] px-2 py-2.5">
        {isNum(t.pctUl) && isNum(t.def.ul) ? (
          <div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className={cn("animate-grow-x h-full rounded-full", STATUS_BAR[t.status])} style={{ width: `${Math.min(t.pctUl, 100)}%` }} />
            </div>
            <p className={cn("mt-1 text-[11px]", t.status === "over" ? "text-danger" : t.status === "near" ? "text-warn" : "text-muted-foreground")}>
              {formatNumber(t.pctUl, 0)}% di {formatNumber(t.def.ul, 0)} {t.def.unit}
              {t.def.ulSupplementOnly && " (solo integratori)"}
            </p>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Nessun limite EFSA stabilito</span>
        )}
      </td>
      <td className="px-2 py-2.5 text-xs text-muted-foreground">{t.sources.map((src) => src.supplementName).join(", ")}</td>
    </tr>
  )
}
