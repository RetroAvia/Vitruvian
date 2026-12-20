"use client"

import { BedDouble, CheckCircle2, ChevronDown, Dumbbell, Play, Repeat2, Sparkles, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { useSessionUser } from "@/components/layout/session-user-context"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { relativeDay } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"

import { estimateMinutes } from "../engine/analysis"
import { useTraining } from "../hooks/use-training"
import { writeDraftRaw } from "./storage"
import { useLocalWorkoutState, useWorkoutSession, type WorkoutRequest } from "./workout-session"

/**
 * Avvio rapido dell'allenamento (dashboard): un tocco per la seduta di oggi,
 * menu per scegliere un altro giorno, una sessione libera o ripetere l'ultima.
 */
export function QuickWorkoutCard({ className }: { className?: string }) {
  const user = useSessionUser()
  const start = useWorkoutSession((s) => s.start)
  const playerOpen = useWorkoutSession((s) => s.open)
  const { draft } = useLocalWorkoutState(user.id, playerOpen)
  const { report, workouts } = useTraining()
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  const t = report?.today
  const tree = report?.tree ?? null
  // progressivo: dopo la seduta di oggi propone già la successiva della scheda
  const target = t ? (t.doneToday ? t.next : t.rest ? t.next : t.day) : null
  const lastWorkout = workouts[0] ?? null

  const go = (req?: WorkoutRequest) => {
    playSound("tap")
    start(req)
  }

  const title = draft ? draft.title : target ? (t?.doneToday ? `Prossimo: ${target.label}` : target.label) : t?.doneToday ? `${t.doneToday.title} completato` : "Sessione libera"
  const detail = draft
    ? `In corso · ${draft.done}/${draft.total} serie`
    : target
      ? `${t?.doneToday ? `Oggi completato: ${t.doneToday.title} · ` : t?.rest ? "Oggi è riposo · prossimo giorno · " : ""}${target.exercises.length} esercizi · circa ${estimateMinutes(target)} min`
      : t?.doneToday
        ? `${t.doneToday.total_sets} serie registrate oggi`
        : tree
          ? "Allenati liberamente: registro, timer e progressi"
          : "Nessuna scheda attiva: parti libero o creane una"
  const Icon = draft ? Dumbbell : t?.doneToday ? CheckCircle2 : t?.rest ? BedDouble : Dumbbell

  return (
    <div className={cn("glass-raised relative flex h-full items-center gap-3 overflow-hidden rounded-2xl border p-3.5 sm:rounded-[20px] sm:p-4", className)}>
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-neon/50 to-transparent" />
      <div aria-hidden className="absolute -left-10 -top-12 size-36 rounded-full bg-neon/10 blur-2xl" />
      <span className={cn("relative grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-inset", t?.doneToday && !draft ? "bg-gain/15 text-gain ring-gain/25" : "bg-neon/15 text-neon ring-neon/25")}>
        <Icon className="size-5" />
      </span>
      <div className="relative min-w-0 flex-1">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-neon/90 sm:text-[11px]">Allenamento rapido</p>
        <p className="truncate text-sm font-semibold sm:text-base">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{detail}</p>
      </div>
      <div className="relative flex shrink-0 items-center">
        <Button className="h-10 rounded-xl rounded-r-none px-3 text-xs shadow-[0_6px_20px_-8px_var(--neon)] sm:px-4 sm:text-sm" onClick={() => go(draft ? { kind: "today" } : target ? { kind: "day", day: target } : { kind: "day", day: null })}>
          <Play className="size-4" />
          <span>{draft ? "Riprendi" : "Inizia"}</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="h-10 rounded-xl rounded-l-none border-l border-background/30 px-2" aria-label="Altre opzioni di allenamento">
              <ChevronDown className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {draft && (
              <>
                <DropdownMenuItem onSelect={() => go({ kind: "today" })}>
                  <Play className="size-4" /> Riprendi “{draft.title}”
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-danger focus:text-danger"
                  onSelect={() => setConfirmDiscard(true)}
                >
                  <Trash2 className="size-4" /> Annulla allenamento in corso
                </DropdownMenuItem>
              </>
            )}
            {!draft && tree && tree.days.length > 0 && (
              <>
                <DropdownMenuLabel>{tree.plan.name}</DropdownMenuLabel>
                {tree.days.map((d) => (
                  <DropdownMenuItem key={d.id} onSelect={() => go({ kind: "day", day: d })}>
                    <Dumbbell className="size-4" />
                    <span className="min-w-0 flex-1 truncate">{d.label}</span>
                    <span className="text-[11px] text-muted-foreground">{d.exercises.length} es.</span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
              </>
            )}
            {!draft && lastWorkout && (
              <DropdownMenuItem onSelect={() => go({ kind: "repeat", id: lastWorkout.id, title: lastWorkout.title })}>
                <Repeat2 className="size-4" />
                <span className="min-w-0 flex-1 truncate">Ripeti “{lastWorkout.title}”</span>
                <span className="text-[11px] text-muted-foreground">{relativeDay(lastWorkout.workout_date)}</span>
              </DropdownMenuItem>
            )}
            {!draft && (
              <DropdownMenuItem onSelect={() => go({ kind: "day", day: null })}>
                <Sparkles className="size-4" /> Sessione libera
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title={`Annullare “${draft?.title ?? "allenamento"}”?`}
        description="Le serie registrate in questa sessione andranno perse."
        confirmLabel="Annulla allenamento"
        onConfirm={() => {
          writeDraftRaw(user.id, null)
          setConfirmDiscard(false)
          toast.info("Allenamento annullato")
        }}
      />
    </div>
  )
}
