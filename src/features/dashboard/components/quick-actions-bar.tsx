"use client"

import { Brain, Dumbbell, Pill, Plus, Salad } from "lucide-react"
import Link from "next/link"

import { useWorkoutSession } from "@/features/training/session/workout-session"
import { cn } from "@/lib/utils"

interface QuickActionTileProps {
  label: string
  hint: string
  icon: typeof Dumbbell
  tint: string
}

const TILE_BASE =
  "glass card-interactive group flex min-h-[68px] shrink-0 items-center gap-3 rounded-[18px] px-3.5 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[72px] sm:rounded-[20px] sm:px-4"

function TileInner({ label, hint, icon: Icon, tint }: QuickActionTileProps) {
  return (
    <>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-[13px] transition-transform duration-200 group-hover:scale-105", tint)}>
        <Icon className="size-[19px]" strokeWidth={2} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[13.5px] font-semibold tracking-tight text-foreground">{label}</span>
        <span className="block truncate text-[11.5px] text-muted-foreground">{hint}</span>
      </span>
    </>
  )
}

/** Barra 1-tap stile Apple Salute per le 5 azioni quotidiane più frequenti. */
export function QuickActionsBar() {
  return (
    <section aria-label="Azioni rapide quotidiane" className="mb-5 sm:mb-6">
      <div className="no-scrollbar -mx-3.5 flex gap-2.5 overflow-x-auto px-3.5 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-3 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-3 xl:grid-cols-5">
        <button
          type="button"
          onClick={() => useWorkoutSession.getState().start({ kind: "today" })}
          className={cn(TILE_BASE, "w-[210px] sm:w-auto")}
        >
          <TileInner
            label="Allenamento"
            hint="Avvia seduta di oggi"
            icon={Dumbbell}
            tint="bg-primary/12 text-primary"
          />
        </button>

        <Link href="/mind?tab=checkin" className={cn(TILE_BASE, "w-[210px] sm:w-auto")}>
          <TileInner
            label="Check-in mente"
            hint="Umore ed energia in 15s"
            icon={Brain}
            tint="bg-bia/12 text-bia"
          />
        </Link>

        <Link href="/nutrition" className={cn(TILE_BASE, "w-[210px] sm:w-auto")}>
          <TileInner
            label="Pasti & Dieta"
            hint="Piano e checklist di oggi"
            icon={Salad}
            tint="bg-gain/12 text-gain"
          />
        </Link>

        <Link href="/supplements" className={cn(TILE_BASE, "w-[210px] sm:w-auto")}>
          <TileInner
            label="Integratori"
            hint="Segna le assunzioni"
            icon={Pill}
            tint="bg-warn/14 text-warn"
          />
        </Link>

        <Link href="/checkups?new=1" className={cn(TILE_BASE, "w-[210px] sm:w-auto md:col-span-2 xl:col-span-1")}>
          <TileInner
            label="Nuova misura"
            hint="Peso, BIA o circonferenze"
            icon={Plus}
            tint="bg-foreground/[0.08] text-foreground dark:bg-white/[0.11]"
          />
        </Link>
      </div>
    </section>
  )
}
