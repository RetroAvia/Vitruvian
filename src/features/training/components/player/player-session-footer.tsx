"use client"

import { Check, ChevronLeft, ChevronRight } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

import { RestTimer, type RestState } from "../player-timers"

export function PlayerSessionMetaFields({
  isEditing,
  duration,
  sessionRpe,
  notes,
  onDurationChange,
  onRpeChange,
  onNotesChange,
}: {
  isEditing: boolean
  duration: string
  sessionRpe: string
  notes: string
  onDurationChange: (v: string) => void
  onRpeChange: (v: string) => void
  onNotesChange: (v: string) => void
}) {
  return (
    <div className="mt-4 grid gap-2 border-t pt-4 sm:grid-cols-[120px_120px_minmax(0,1fr)]">
      <label className="space-y-1 text-xs text-muted-foreground">
        Durata (min)
        <Input
          inputMode="numeric"
          value={duration}
          placeholder={isEditing ? "" : "automatica"}
          onChange={(e) => onDurationChange(e.target.value.replace(/[^\d]/g, ""))}
          className="h-10 rounded-xl tabular"
        />
      </label>
      <label className="space-y-1 text-xs text-muted-foreground">
        Fatica (1–10)
        <Input inputMode="decimal" value={sessionRpe} onChange={(e) => onRpeChange(e.target.value)} className="h-10 rounded-xl tabular" />
      </label>
      <label className="space-y-1 text-xs text-muted-foreground">
        Note
        <Input value={notes} onChange={(e) => onNotesChange(e.target.value)} className="h-10 rounded-xl" placeholder="Sensazioni, sonno, dolori…" />
      </label>
    </div>
  )
}

export function PlayerFooter({
  rest,
  onRestChange,
  current,
  total,
  isEditing,
  saving,
  onPrev,
  onNext,
  onFinish,
}: {
  rest: RestState | null
  onRestChange: (r: RestState | null) => void
  current: number
  total: number
  isEditing: boolean
  saving: boolean
  onPrev: () => void
  onNext: () => void
  onFinish: () => void
}) {
  return (
    <footer className="space-y-2 border-t px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3">
      {rest && <RestTimer rest={rest} onChange={onRestChange} />}
      <div className="flex gap-2">
        <Button variant="outline" className="h-12 flex-1 rounded-xl" onClick={onPrev} disabled={current === 0}>
          <ChevronLeft className="size-4" /> Precedente
        </Button>
        {current < total - 1 ? (
          <Button variant="outline" className="h-12 flex-1 rounded-xl" onClick={onNext}>
            Successivo <ChevronRight className="size-4" />
          </Button>
        ) : (
          <Button className="h-12 flex-1 rounded-xl" onClick={onFinish} disabled={saving}>
            <Check className="size-4" /> {isEditing ? "Salva modifiche" : "Termina allenamento"}
          </Button>
        )}
      </div>
    </footer>
  )
}
