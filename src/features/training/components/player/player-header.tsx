"use client"

import { ArrowLeftRight, BatteryCharging, Check, ChevronLeft, ChevronRight, LoaderCircle, Plus, RotateCcw, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Emoji } from "@/components/shared/emoji"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { exerciseEmoji } from "../../engine/analysis"
import { Elapsed } from "../player-timers"
import type { Draft } from "./player-types"

export function PlayerHeader({
  draft,
  doneSets,
  totalSets,
  restored,
  saving,
  onClose,
  onTitleChange,
  onDiscard,
  onToggleDeload,
  onFinish,
  onSelectExercise,
  onMoveExercise,
  onOpenPicker,
}: {
  draft: Draft
  doneSets: number
  totalSets: number
  restored: boolean
  saving: boolean
  onClose: () => void
  onTitleChange: (title: string) => void
  onDiscard: () => void
  onToggleDeload: () => void
  onFinish: () => void
  onSelectExercise: (idx: number) => void
  onMoveExercise: (from: number, to: number) => void
  onOpenPicker: () => void
}) {
  const pillsRef = useRef<HTMLDivElement | null>(null)
  const [reorderMode, setReorderMode] = useState(false)

  useEffect(() => {
    const el = pillsRef.current?.querySelector<HTMLElement>(`[data-ex-pill="${draft.current}"]`)
    el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" })
  }, [draft.current])

  return (
    <header className="border-b px-3 pb-2.5 pt-[calc(env(safe-area-inset-top)+0.5rem)] sm:px-4 sm:pb-3 sm:pt-4">
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-accent"
          aria-label={draft.id ? "Chiudi la modifica (resta salvata come bozza)" : "Pausa o annulla l'allenamento"}
        >
          <X className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <input
            value={draft.title}
            onChange={(e) => onTitleChange(e.target.value)}
            aria-label="Titolo della sessione"
            className="w-full truncate bg-transparent text-base font-semibold outline-none"
          />
          <p className="text-xs text-muted-foreground">
            {draft.id ? "Modifica" : <Elapsed since={draft.startedAt} />} · {doneSets}/{totalSets} serie
            {restored && (
              <button type="button" onClick={onDiscard} className="ml-2 inline-flex items-center gap-1 text-neon">
                <RotateCcw className="size-3" /> {draft.id ? "annulla modifiche" : "ricomincia"}
              </button>
            )}
          </p>
        </div>
        <button
          type="button"
          aria-pressed={Boolean(draft.isDeload)}
          onClick={onToggleDeload}
          title="Segna questa sessione come scarico (non abbassa progressi, 1RM o streak)"
          className={cn(
            "inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border px-2 text-[11px] font-medium transition-colors sm:px-2.5 sm:text-xs",
            draft.isDeload ? "border-bia/50 bg-bia/15 text-bia" : "border-border text-muted-foreground hover:text-foreground",
          )}
        >
          <BatteryCharging className="size-3.5" />
          <span className="hidden xs:inline">Scarico</span>
        </button>
        <Button className="h-9 rounded-xl px-3 sm:px-4" onClick={onFinish} disabled={saving}>
          {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
          {draft.id ? "Salva" : "Fine"}
        </Button>
      </div>

      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-muted sm:mt-3">
        <div className="h-full rounded-full bg-neon transition-[width] duration-500" style={{ width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }} />
      </div>

      <div ref={pillsRef} className="no-scrollbar -mx-3 mt-2.5 flex items-center gap-1.5 overflow-x-auto px-3 sm:-mx-4 sm:mt-3 sm:px-4">
        {draft.exercises.map((e, i) => {
          const d = e.sets.filter((s) => s.done).length
          const complete = e.cardio ? Boolean(e.minutes) : d === e.sets.length && d > 0
          const active = i === draft.current
          return (
            <div key={e.key} data-ex-pill={i} className="flex shrink-0 items-center gap-0.5">
              {reorderMode && active && i > 0 && (
                <button
                  type="button"
                  onClick={() => onMoveExercise(i, i - 1)}
                  aria-label={`Sposta ${e.name} prima`}
                  className="grid size-7 place-items-center rounded-full border border-neon/40 bg-neon/10 text-neon"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectExercise(i)}
                className={cn(
                  "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors active:scale-95",
                  active ? "border-neon/50 bg-neon/10 text-neon" : complete ? "border-gain/30 text-gain" : "text-muted-foreground",
                )}
              >
                {complete && <Check className="size-3" />}
                {e.superset !== null && <span className="text-[10px] text-bia">SS{e.superset}</span>}
                <Emoji e={exerciseEmoji(e.code, e.name, { muscle_primary: e.primary, pattern: e.cardio ? "cardio" : undefined })} className="mr-0" />
                <span className="max-w-[140px] truncate">{e.name}</span>
                {!e.cardio && e.sets.length > 0 && !complete && (
                  <span className="tabular opacity-70">
                    {d}/{e.sets.length}
                  </span>
                )}
              </button>
              {reorderMode && active && i < draft.exercises.length - 1 && (
                <button
                  type="button"
                  onClick={() => onMoveExercise(i, i + 1)}
                  aria-label={`Sposta ${e.name} dopo`}
                  className="grid size-7 place-items-center rounded-full border border-neon/40 bg-neon/10 text-neon"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              )}
            </div>
          )
        })}

        {draft.exercises.length >= 2 && (
          <button
            type="button"
            aria-pressed={reorderMode}
            onClick={() => setReorderMode((v) => !v)}
            title="Riordina esercizi al volo"
            className={cn(
              "flex h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs transition-colors",
              reorderMode ? "border-neon/50 bg-neon/15 text-neon" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            <ArrowLeftRight className="size-3" />
            <span className="hidden sm:inline">{reorderMode ? "Fine ordine" : "Ordina"}</span>
          </button>
        )}

        <button type="button" onClick={onOpenPicker} className="flex h-8 shrink-0 items-center gap-1 rounded-full border border-dashed px-3 text-xs text-muted-foreground hover:text-foreground">
          <Plus className="size-3" /> Esercizio
        </button>
      </div>
    </header>
  )
}
