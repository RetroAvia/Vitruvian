"use client"

import { Check, ChevronDown, ChevronLeft, ChevronRight, Plus, Repeat, Trash2, Utensils, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Emoji } from "@/components/shared/emoji"
import { GlassCard } from "@/components/shared/glass-card"
import { Input } from "@/components/ui/input"
import { MEAL_SLOT_LABELS } from "@/config/constants"
import { foodEmoji, MEAL_SLOT_EMOJI } from "@/lib/emoji"
import { formatDate, formatNumber, isNum, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { MealLogStatus } from "@/types/domain"
import type { MealAlternative } from "@/types/domain"

import { useAddExtraMeal, useDeleteExtraMeal, useExtraMeals } from "../api/extra-meals"

import { mealStructure, mealTotals } from "../engine/totals"
import type { DayWithMeals, MealItem, MealLog } from "../types"

const STATUS: Array<{ s: MealLogStatus; label: string; icon: typeof Check; className: string }> = [
  { s: "done", label: "Fatto", icon: Check, className: "bg-gain/15 text-gain ring-gain/40" },
  { s: "swapped", label: "Sostituito", icon: Repeat, className: "bg-bia/15 text-bia ring-bia/40" },
  { s: "skipped", label: "Saltato", icon: X, className: "bg-warn/15 text-warn ring-warn/40" },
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

interface Props {
  day: DayWithMeals
  date: string
  onDateChange: (d: string) => void
  logs: MealLog[]
  onSet: (mealId: string, status: MealLogStatus | null) => void
  /** primo giorno di cui sono caricati i dati (non si torna più indietro) */
  minDate?: string
}

export function MealChecklist({ day, date, onDateChange, logs, onSet, minDate }: Props) {
  const [openAlt, setOpenAlt] = useState<string | null>(null)
  const [openExtraForm, setOpenExtraForm] = useState(false)
  const [extraLabel, setExtraLabel] = useState("")
  const [extraKcal, setExtraKcal] = useState("")
  const [extraFree, setExtraFree] = useState(true)
  const today = todayISO()
  const extrasFrom = minDate ?? shiftISO(today, -30)
  const extrasQ = useExtraMeals(extrasFrom)
  const addExtra = useAddExtraMeal(extrasFrom)
  const delExtra = useDeleteExtraMeal(extrasFrom)
  const dayExtras = (extrasQ.data ?? []).filter((x) => x.log_date === date)
  const dayLogs = new Map(logs.filter((l) => l.log_date === date).map((l) => [l.meal_id, l.status]))
  const done = day.meals.filter((m) => dayLogs.get(m.id) === "done").length

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Checklist pasti</h2>
          <p className="text-xs text-muted-foreground">
            {done}/{day.meals.length} pasti completati · {day.label}
          </p>
        </div>
        <div className="surface-inset flex w-full items-center justify-between gap-1 rounded-xl p-1 sm:w-auto">
          <Button variant="ghost" size="icon" className="size-9 rounded-lg sm:size-8" aria-label="Giorno precedente" disabled={Boolean(minDate && date <= minDate)} onClick={() => onDateChange(shiftISO(date, -1))}>
            <ChevronLeft className="size-4" />
          </Button>
          <span className="min-w-32 text-center text-sm font-medium sm:min-w-36">
            {date === today ? "Oggi" : formatDate(date, "medium")}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="size-9 rounded-lg sm:size-8"
            aria-label="Giorno successivo"
            disabled={date >= today}
            onClick={() => onDateChange(shiftISO(date, 1))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full rounded-full bg-gain transition-[width] duration-500" style={{ width: `${day.meals.length ? (done / day.meals.length) * 100 : 0}%` }} />
      </div>

      <ul className="mt-4 space-y-3">
        {day.meals.map((m) => {
          const status = dayLogs.get(m.id) ?? null
          const t = mealTotals(m)
          const s = mealStructure(m)
          return (
            <li
              key={m.id}
              className={cn(
                "rounded-xl surface-inset p-3.5 transition-colors sm:p-4",
                status === "done" && "border-gain/30 bg-gain/[0.04]",
                status === "skipped" && "opacity-70",
              )}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    <Emoji e={MEAL_SLOT_EMOJI[m.slot]} />
                    {m.label ?? MEAL_SLOT_LABELS[m.slot]}
                    {m.time_hint && <span className="ml-2 text-xs font-normal text-muted-foreground">{m.time_hint.slice(0, 5)}</span>}
                  </p>
                  <p className="text-[11px] tabular text-muted-foreground">
                    {formatNumber(t.kcal, 0)} kcal · P {formatNumber(t.protein_g, 0)} g · C {formatNumber(t.carbs_g, 0)} g · G{" "}
                    {formatNumber(t.fat_g, 0)} g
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
                        onClick={() => onSet(m.id, active ? null : st)}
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
              <ul className="mt-3 space-y-1 text-sm">
                {s.fixed.map((it) => (
                  <li key={it.id} className="flex justify-between gap-3">
                    <span>
                      <Emoji e={foodEmoji(it.food_name)} />
                      {itemText(it)}
                    </span>
                    {isNum(it.kcal) && <span className="shrink-0 text-xs tabular text-muted-foreground">{formatNumber(it.kcal, 0)} kcal</span>}
                  </li>
                ))}
                {s.groups.map((g) => (
                  <li key={g.group} className="rounded-lg border border-dashed px-2.5 py-1.5">
                    {g.options.map((it, i) => (
                      <div key={it.id} className="flex justify-between gap-3">
                        <span>
                          {i > 0 && <span className="mr-1 text-xs italic text-muted-foreground">oppure</span>}
                          <Emoji e={foodEmoji(it.food_name)} />
                          {itemText(it)}
                        </span>
                        {isNum(it.kcal) && <span className="shrink-0 text-xs tabular text-muted-foreground">{formatNumber(it.kcal, 0)} kcal</span>}
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
              {m.notes && <p className="mt-2 text-xs text-muted-foreground">{m.notes}</p>}
              {Array.isArray(m.alternatives) && m.alternatives.length > 0 && (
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
          <Button type="button" size="sm" variant="outline" className="h-7 rounded-lg text-xs" onClick={() => setOpenExtraForm((v) => !v)}>
            <Plus className="size-3.5" />
            {openExtraForm ? "Chiudi" : "Aggiungi extra"}
          </Button>
        </div>

        {openExtraForm && (
          <form
            className="mt-3 grid gap-2 rounded-xl border bg-background/40 p-3 sm:grid-cols-[1fr_110px_auto]"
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
                toast.success("Pasto extra registrato")
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Errore registrazione extra")
              }
            }}
          >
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
            <label className="flex items-center gap-2 text-xs text-muted-foreground sm:col-span-3">
              <input
                type="checkbox"
                checked={extraFree}
                onChange={(e) => setExtraFree(e.target.checked)}
                className="size-3.5 accent-[var(--bia)]"
              />
              Pasto libero programmato (non penalizza il punteggio di aderenza)
            </label>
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
