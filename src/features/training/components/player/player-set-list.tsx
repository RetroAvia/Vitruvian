"use client"

import { Check, Flame, Minus, Plus, Repeat2, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { parseDecimal } from "@/features/checkups/schemas/checkup-form"
import { formatNumber, isNum } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"

import { e1rm, previousSet } from "../../engine/analysis"
import type { Muscle } from "../../engine/catalog"
import { platesPerSide, suggestedRepsPlaceholder, warmupSets } from "../../engine/techniques"
import type { SetType } from "../../types"
import { fmtSet, num, SET_BADGE, workingIndex, type PExercise, type PSet } from "./player-types"

export function PlayerSetList({
  ex,
  isDeload,
  showRpe,
  gridCols,
  types,
  activeSet,
  plates,
  onUpdateEx,
  onUpdateSet,
  onToggleSet,
  onToggleRpe,
  onReplace,
  onRemove,
}: {
  ex: PExercise
  isDeload: boolean
  showRpe: boolean
  gridCols: string
  types: SetType[]
  activeSet: number
  plates: ReturnType<typeof platesPerSide> | null
  onUpdateEx: (key: string, fn: (e: PExercise) => PExercise) => void
  onUpdateSet: (key: string, idx: number, patch: Partial<PSet>) => void
  onToggleSet: (ex: PExercise, idx: number) => void
  onToggleRpe: () => void
  onReplace: (key: string, muscle: Muscle | null) => void
  onRemove: (key: string) => void
}) {
  const doneWorking = ex.sets.filter((s) => s.done && s.type !== 1)
  const exVol = doneWorking.reduce((acc, s) => acc + (parseDecimal(s.weight) ?? 0) * (parseDecimal(s.reps) ?? 0), 0)
  const firstEdited = ex.technique === "straight" ? ex.sets.find((s) => s.type === 0 && (parseDecimal(s.weight) ?? 0) > 0) : null
  const hasDiffRemaining =
    firstEdited && ex.sets.some((s) => !s.done && s.type === 0 && s.weight !== firstEdited.weight)

  return (
    <div>
      <div className={cn("grid items-center gap-1.5 px-1 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground", gridCols)}>
        <span className="text-center">#</span>
        <span className="truncate">{showRpe ? "Prec." : "Precedente"}</span>
        <span className="text-center">kg</span>
        <span className="text-center">rip.</span>
        {showRpe && <span className="text-center">RPE</span>}
        <span className="sr-only">Fatto</span>
      </div>
      <div className="space-y-1.5">
        {ex.sets.map((s, i) => {
          const prev = previousSet(ex.last, types, i)
          const active = i === activeSet
          const repsPh = suggestedRepsPlaceholder(s, prev)
          const parsedKg = parseDecimal(s.weight)
          const parsedReps = parseDecimal(s.reps)
          const setEst = s.done && s.type !== 1 && isNum(parsedKg) && parsedKg > 0 && isNum(parsedReps) && parsedReps > 0 ? e1rm(parsedKg, parsedReps) : null
          const isLivePr =
            !isDeload &&
            s.done &&
            s.type !== 1 &&
            ex.bestInPlan &&
            ((ex.bestInPlan.kind === "load" && isNum(ex.bestInPlan.e1rm) && isNum(setEst) && setEst > ex.bestInPlan.e1rm + 0.01) ||
              (ex.bestInPlan.kind === "reps" && isNum(ex.bestInPlan.reps) && isNum(parsedReps) && parsedReps > ex.bestInPlan.reps))
          return (
            <div key={i} className="space-y-1">
              <div
                className={cn(
                  "grid items-center gap-1.5 rounded-xl p-1 transition-colors",
                  gridCols,
                  s.done ? "bg-gain/[0.08]" : active ? "bg-neon/[0.06] ring-1 ring-inset ring-neon/25" : "",
                )}
              >
                <span
                  title={s.label}
                  className={cn(
                    "relative grid size-7 place-items-center justify-self-center rounded-lg text-[11px] font-semibold tabular",
                    s.type === 1 ? "bg-warn/15 text-warn" : s.type >= 2 && s.type <= 3 ? "bg-bia/15 text-bia" : s.type === 4 ? "bg-danger/15 text-danger" : "bg-accent/60",
                  )}
                >
                  {SET_BADGE[s.type] ?? workingIndex(ex.sets, i)}
                  {isLivePr && (
                    <span className="absolute -right-1.5 -top-1.5 rounded bg-warn px-1 text-[8px] font-bold leading-tight text-background" title="Record personale in questa serie!">
                      PR
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  disabled={!prev || s.done}
                  onClick={() => prev && onUpdateSet(ex.key, i, { weight: isNum(prev[1]) ? num(prev[1]) : s.weight, reps: prev[0] ? String(prev[0]) : s.reps })}
                  className="min-w-0 rounded-lg px-1 py-0.5 text-left transition-colors enabled:hover:bg-accent/60 enabled:active:bg-accent"
                  aria-label={prev ? `Copia la serie precedente: ${fmtSet(prev)}` : "Nessun dato precedente"}
                >
                  <span className={cn("block truncate text-sm tabular", prev ? "text-foreground/80" : "text-muted-foreground/50")}>{prev ? fmtSet(prev) : "—"}</span>
                  {s.target && <span className="block truncate text-[10px] text-muted-foreground">obiettivo {s.target}</span>}
                </button>
                <Input
                  aria-label={`${s.label}: carico`}
                  inputMode="decimal"
                  placeholder={prev?.[1] ? num(prev[1]) : "0"}
                  value={s.weight}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => onUpdateSet(ex.key, i, { weight: e.target.value })}
                  className="h-11 rounded-xl px-1 text-center text-base font-medium tabular"
                />
                <Input
                  aria-label={`${s.label}: ripetizioni`}
                  inputMode="numeric"
                  placeholder={repsPh}
                  value={s.reps}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => onUpdateSet(ex.key, i, { reps: e.target.value.replace(/[^\d]/g, "") })}
                  className={cn("h-11 rounded-xl px-1 text-center text-base font-medium tabular", repsPh.length >= 4 && "placeholder:text-xs")}
                />
                {showRpe && (
                  <Input
                    aria-label={`${s.label}: RPE`}
                    inputMode="decimal"
                    placeholder="–"
                    value={s.rpe}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => onUpdateSet(ex.key, i, { rpe: e.target.value })}
                    className="h-11 rounded-xl px-1 text-center tabular"
                  />
                )}
                <button
                  type="button"
                  aria-pressed={s.done}
                  aria-label={`${s.label} completata`}
                  onClick={() => onToggleSet(ex, i)}
                  className={cn("grid h-11 place-items-center rounded-xl ring-1 ring-inset transition-all active:scale-95", s.done ? "bg-gain text-background ring-gain" : active ? "ring-neon/50 text-neon" : "ring-border hover:ring-neon/40")}
                >
                  {s.done ? <Check className="animate-pop size-5" strokeWidth={3} /> : <Check className="size-4 opacity-30" />}
                </button>
              </div>
              {active && !s.done && (
                <div className="flex items-center justify-end gap-1.5 px-1">
                  <span className="mr-auto text-[10px] text-muted-foreground">Micro-ritocco carico</span>
                  {[-2.5, 2.5].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => {
                        const base = parseDecimal(s.weight) ?? prev?.[1] ?? 0
                        const next = Math.max(0, Math.round((base + delta) * 4) / 4)
                        onUpdateSet(ex.key, i, { weight: num(next) })
                        playSound("tap")
                      }}
                      className="rounded-lg border border-border/70 bg-background/60 px-2 py-0.5 text-[11px] font-medium tabular text-muted-foreground transition-colors hover:border-neon/40 hover:text-foreground active:scale-95"
                    >
                      {delta > 0 ? `+${String(delta).replace(".", ",")}` : `−${String(Math.abs(delta)).replace(".", ",")}`} kg
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {(doneWorking.length > 0 || hasDiffRemaining) && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
          {doneWorking.length > 0 ? (
            <span className="tabular">
              Completate {doneWorking.length}/{ex.sets.filter((s) => s.type !== 1).length}
              {exVol > 0 ? ` · Volume ${formatNumber(exVol, 0)} kg` : ""}
            </span>
          ) : (
            <span />
          )}
          {hasDiffRemaining && firstEdited && (
            <button
              type="button"
              onClick={() => {
                onUpdateEx(ex.key, (x) => ({
                  ...x,
                  sets: x.sets.map((s) => (s.done || s.type !== 0 ? s : { ...s, weight: firstEdited.weight })),
                }))
                playSound("tap")
              }}
              className="font-medium text-neon hover:underline"
            >
              Applica {firstEdited.weight} kg alle altre
            </button>
          )}
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-1.5">
        <Button
          variant="ghost"
          size="sm"
          className="rounded-lg text-xs"
          onClick={() =>
            onUpdateEx(ex.key, (x) => {
              const last = x.sets[x.sets.length - 1]
              return {
                ...x,
                sets: [
                  ...x.sets,
                  {
                    label: `Serie ${x.sets.filter((y) => y.type === 0).length + 1}`,
                    target: last?.target ?? "",
                    plannedReps: last?.plannedReps ?? null,
                    reps: "",
                    weight: last?.weight ?? "",
                    rpe: "",
                    done: false,
                    type: 0,
                    rest: x.rest,
                  },
                ],
              }
            })
          }
        >
          <Plus className="size-3.5" /> Serie
        </Button>
        {ex.sets.length > 0 && (
          <Button variant="ghost" size="sm" className="rounded-lg text-xs text-muted-foreground" onClick={() => onUpdateEx(ex.key, (x) => ({ ...x, sets: x.sets.slice(0, -1) }))}>
            <Minus className="size-3.5" /> Togli
          </Button>
        )}
        {!ex.sets.some((s) => s.type === 1) && ex.strength && (
          <Button
            variant="ghost"
            size="sm"
            className="rounded-lg text-xs text-warn"
            onClick={() =>
              onUpdateEx(ex.key, (x) => ({
                ...x,
                sets: [
                  ...warmupSets(parseDecimal(x.sets.find((y) => y.type === 0)?.weight ?? "") ?? null, true).map((w) => ({
                    label: w.label,
                    target: w.target,
                    reps: "",
                    weight: num(w.weight),
                    rpe: "",
                    done: false,
                    type: w.type,
                    rest: w.rest,
                  })),
                  ...x.sets,
                ],
              }))
            }
          >
            <Flame className="size-3.5" /> Riscaldamento
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={showRpe}
          className={cn("rounded-lg text-xs", showRpe ? "text-neon" : "text-muted-foreground")}
          onClick={onToggleRpe}
          title="Mostra o nascondi la colonna RPE (fatica percepita 1–10)"
        >
          RPE
        </Button>
        {!ex.sets.some((x) => x.done) && (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto rounded-lg text-xs text-muted-foreground"
            title="Macchina occupata? Scegli un esercizio per lo stesso muscolo"
            onClick={() => onReplace(ex.key, ex.primary)}
          >
            <Repeat2 className="size-3.5" /> Cambia
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className={cn("rounded-lg text-xs text-muted-foreground", ex.sets.some((x) => x.done) && "ml-auto")}
          onClick={() => onRemove(ex.key)}
        >
          <Trash2 className="size-3.5" /> Rimuovi
        </Button>
      </div>
      {plates && plates.plates.length > 0 && (
        <p className="mt-3 rounded-xl bg-accent/40 p-2.5 text-xs">
          <span className="font-medium">Dischi per lato</span> (bilanciere 20 kg): {plates.plates.map((p) => formatNumber(p, p % 1 ? 2 : 0)).join(" + ")}
          {plates.remainder > 0 && <span className="text-muted-foreground"> · restano {formatNumber(plates.remainder, 2)} kg</span>}
        </p>
      )}
    </div>
  )
}
