"use client"

import { Check, CheckCheck, ChevronLeft, ChevronRight, Dumbbell, Package } from "lucide-react"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { SUPPLEMENT_FORM_LABELS } from "@/config/constants"
import { formatDate, formatNumber, shiftISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Supplement } from "@/types/domain"

import type { dayChecklist, OptionalReason } from "../engine/analysis"
import { evaluateSupplementStock, type SupplementStockMap } from "../engine/stock"
import { REASON_LABELS, supplementVisual } from "./supplement-shared"

interface Props {
  checklist: ReturnType<typeof dayChecklist>
  takenSet: Set<string>
  scheduledCount: number
  doneScheduled: number
  doneOptional: number
  remainingScheduledIds: string[]
  selectedDate: string
  today: string
  from: string
  isToday: boolean
  effectiveTrainingDay: boolean | null
  override: boolean | null
  batchPending: boolean
  stockMap: SupplementStockMap
  onSelectDate: (iso: string) => void
  onSetTrainingMode: (val: boolean | null) => void
  onMarkAllScheduled: () => void
  onToggle: (s: Supplement) => void
}

export function SupplementChecklistSection({
  checklist,
  takenSet,
  scheduledCount,
  doneScheduled,
  doneOptional,
  remainingScheduledIds,
  selectedDate,
  today,
  from,
  isToday,
  effectiveTrainingDay,
  override,
  batchPending,
  stockMap,
  onSelectDate,
  onSetTrainingMode,
  onMarkAllScheduled,
  onToggle,
}: Props) {
  const pctScheduled = scheduledCount > 0 ? doneScheduled / scheduledCount : 0

  return (
    <GlassCard raised accent={doneScheduled === scheduledCount && scheduledCount > 0 ? "gain" : "neon"} className="p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <ProgressRing value={pctScheduled} label={`${doneScheduled}/${scheduledCount}`} extraCount={doneOptional} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">{isToday ? "Oggi" : formatDate(selectedDate, "medium")}</h2>
              {doneOptional > 0 && (
                <span className="inline-flex items-center rounded-full bg-neon/12 px-2 py-0.5 text-[10.5px] font-semibold text-neon ring-1 ring-inset ring-neon/25">
                  +{doneOptional} extra
                </span>
              )}
            </div>
            <p className="text-xs capitalize text-muted-foreground" suppressHydrationWarning>
              {new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long" }).format(
                new Date(`${selectedDate}T12:00:00`),
              )}
            </p>
          </div>
        </div>

        <div className="surface-inset flex items-center justify-between gap-1 rounded-xl p-1 sm:w-auto">
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-lg"
            aria-label="Giorno precedente"
            disabled={selectedDate <= from}
            onClick={() => onSelectDate(shiftISO(selectedDate, -1))}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <button
            type="button"
            onClick={() => onSelectDate(today)}
            className="min-w-[84px] px-2 text-center text-xs font-medium hover:text-neon"
          >
            {isToday ? "Oggi" : formatDate(selectedDate, "short")}
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-lg"
            aria-label="Giorno successivo"
            disabled={selectedDate >= today}
            onClick={() => onSelectDate(shiftISO(selectedDate, 1))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-border/70 bg-background/40 p-1 text-[11px]" role="group" aria-label="Tipo giornata">
          <button
            type="button"
            onClick={() => onSetTrainingMode(true)}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors",
              effectiveTrainingDay === true ? "bg-neon/15 text-neon" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Dumbbell className="size-3" />
            Giorno allenamento
          </button>
          <button
            type="button"
            onClick={() => onSetTrainingMode(false)}
            className={cn(
              "rounded-lg px-2.5 py-1 font-medium transition-colors",
              effectiveTrainingDay === false ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Riposo
          </button>
          {override !== null && (
            <button
              type="button"
              onClick={() => onSetTrainingMode(null)}
              className="rounded-lg px-2 py-1 text-[10.5px] text-muted-foreground hover:text-foreground"
              title="Ripristina rilevamento automatico"
            >
              Auto
            </button>
          )}
        </div>

        {remainingScheduledIds.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={batchPending}
            onClick={onMarkAllScheduled}
            className="h-8 rounded-xl text-xs"
          >
            <CheckCheck className="size-3.5 text-gain" />
            Segna tutti ({remainingScheduledIds.length})
          </Button>
        )}
      </div>

      {checklist.totalActive === 0 ? (
        <p className="surface-inset rounded-xl p-4 text-center text-sm text-muted-foreground">
          Nessun integratore attivo in questa data.
        </p>
      ) : (
        <div className="space-y-5">
          {checklist.scheduledGroups.length > 0 && (
            <div className="stagger space-y-4">
              {checklist.scheduledGroups.map((g) => (
                <div key={`sched-${g.timing}`}>
                  <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    {g.label}
                  </p>
                  <ul className="space-y-1.5">
                    {g.items.map((s) => (
                      <ChecklistRow key={s.id} s={s} done={takenSet.has(s.id)} stockMap={stockMap} onToggle={() => onToggle(s)} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {checklist.optionalGroups.length > 0 && (
            <div className="border-t border-border/70 pt-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-neon/90">
                  Allenamento &amp; Al bisogno ({checklist.optionalCount})
                </p>
                <span className="text-[11px] text-muted-foreground">Sempre selezionabili · aggiornano i totali in tempo reale</span>
              </div>
              <div className="space-y-3.5">
                {checklist.optionalGroups.map((g) => (
                  <div key={`opt-${g.timing}`}>
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
                      {g.label}
                    </p>
                    <ul className="space-y-1.5">
                      {g.items.map(({ supplement: s, reason }) => (
                        <ChecklistRow
                          key={s.id}
                          s={s}
                          done={takenSet.has(s.id)}
                          optionalReason={reason}
                          stockMap={stockMap}
                          onToggle={() => onToggle(s)}
                        />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </GlassCard>
  )
}

function ChecklistRow({
  s,
  done,
  optionalReason,
  stockMap,
  onToggle,
}: {
  s: Supplement
  done: boolean
  optionalReason?: OptionalReason
  stockMap: SupplementStockMap
  onToggle: () => void
}) {
  const vis = supplementVisual(s)
  const Icon = vis.icon
  const stock = evaluateSupplementStock(s, stockMap[s.id])

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={done}
        className={cn(
          "flex min-h-[58px] w-full items-center gap-3 rounded-xl border p-3 text-left transition-all duration-200 active:scale-[0.99] outline-none focus-visible:ring-2 focus-visible:ring-ring",
          done
            ? "border-gain/35 bg-gain/[0.08]"
            : optionalReason
              ? "border-border/70 bg-background/40 hover:border-neon/35"
              : "surface-inset hover:border-neon/35",
        )}
      >
        <span
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-full ring-1 ring-inset transition-colors",
            done ? "bg-gain text-background ring-gain" : "ring-border",
          )}
        >
          {done && <Check className="animate-pop size-3.5" strokeWidth={3} />}
        </span>

        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg ring-1 ring-inset", vis.cls)}>
          <Icon className="size-4" />
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className={cn("truncate text-sm font-medium", done && "text-muted-foreground line-through decoration-gain/60")}>
              {s.name}
            </span>
            {optionalReason && !done && (
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {REASON_LABELS[optionalReason]}
                {optionalReason === "training_days" && s.days_per_week ? ` · ${s.days_per_week}/s` : ""}
              </span>
            )}
            {(stock.status === "low" || stock.status === "empty") && (
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                  stock.status === "empty" ? "bg-danger/15 text-danger" : "bg-warn/15 text-warn",
                )}
              >
                <Package className="size-2.5" />
                {stock.status === "empty" ? "Finito" : `${stock.daysRemaining ?? "?"} gg`}
              </span>
            )}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {s.dose_label ?? SUPPLEMENT_FORM_LABELS[s.form]}
            {s.servings_per_day !== 1 && ` × ${formatNumber(s.servings_per_day, s.servings_per_day % 1 ? 1 : 0)}`}
            {s.brand ? ` · ${s.brand}` : ""}
          </span>
        </span>
      </button>
    </li>
  )
}

function ProgressRing({ value, label, extraCount }: { value: number; label: string; extraCount?: number }) {
  const r = 23
  const c = 2 * Math.PI * r
  return (
    <div className="relative grid size-15 shrink-0 place-items-center">
      {value >= 1 && <span className="animate-ring-burst absolute inset-0 rounded-full ring-2 ring-gain" aria-hidden />}
      <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--muted)" strokeWidth="5" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke={value >= 1 ? "var(--gain)" : "var(--neon)"}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(value, 1))}
          style={{ transition: "stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1), stroke 0.3s" }}
        />
      </svg>
      <div className="relative text-center leading-none">
        <span className="block text-xs font-semibold tabular">{label}</span>
        {extraCount && extraCount > 0 ? <span className="block text-[9px] font-medium text-neon">+{extraCount}</span> : null}
      </div>
    </div>
  )
}
