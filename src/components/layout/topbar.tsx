"use client"

import { CalendarHeart, Camera, ChevronRight, Dumbbell, Plus, Search, Sparkles } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"

import { LogoMark } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { findNavItem } from "@/config/nav"
import { useWorkoutSession } from "@/features/training/session/workout-session"
import { formatDate, todayISO } from "@/lib/format"

import { openCommandPalette } from "./command-palette"
import { ThemeToggle } from "./theme-toggle"
import { UserMenu } from "./user-menu"

export function Topbar() {
  const pathname = usePathname()
  const router = useRouter()
  const current = findNavItem(pathname)
  const today = formatDate(todayISO())

  return (
    <header className="no-print sticky top-0 z-30 shrink-0 border-b border-border/60 bg-background/80 px-3.5 pt-[env(safe-area-inset-top)] backdrop-blur-xl sm:px-4 md:px-8">
      <div className="flex h-14 items-center justify-between gap-2 sm:h-16 sm:gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/dashboard" className="lg:hidden" aria-label="Dashboard">
            <LogoMark className="size-8" />
          </Link>

          <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
            <span className="font-medium text-foreground/80">Vitruvian</span>
            <ChevronRight className="size-3.5 opacity-50" />
            <span className="font-medium text-foreground">{current?.label ?? "Panoramica"}</span>
          </div>

          <span className="truncate font-display text-base font-semibold sm:hidden">{current?.label ?? "Vitruvian"}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="hidden text-xs text-muted-foreground xl:inline">{today}</span>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openCommandPalette}
            aria-label="Cerca nell'app (Ctrl+K)"
            className="size-9 rounded-xl px-0 text-muted-foreground sm:h-8 sm:w-auto sm:rounded-md sm:px-2.5"
          >
            <Search className="size-4" />
            <span className="hidden md:inline">Cerca…</span>
            <kbd className="surface-inset hidden rounded px-1.5 py-0.5 font-mono text-[10px] md:inline">Ctrl K</kbd>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" aria-label="Azioni rapide" className="size-9 rounded-xl px-0 sm:h-8 sm:w-auto sm:rounded-md sm:px-3">
                <Plus className="size-4" />
                <span className="hidden sm:inline">Azioni rapide</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem
                className="py-2.5 sm:py-1.5"
                onSelect={() => {
                  useWorkoutSession.getState().start({ kind: "today" })
                }}
              >
                <Dumbbell className="size-4 text-neon" />
                Avvia allenamento di oggi
              </DropdownMenuItem>
              <DropdownMenuItem className="py-2.5 sm:py-1.5" onSelect={() => router.push("/checkin")}>
                <CalendarHeart className="size-4 text-primary" />
                Nuovo check-in
              </DropdownMenuItem>
              <DropdownMenuItem className="py-2.5 sm:py-1.5" onSelect={() => router.push("/photos")}>
                <Camera className="size-4 text-primary" />
                Aggiungi foto progressi
              </DropdownMenuItem>
              <DropdownMenuItem className="py-2.5 sm:py-1.5" onSelect={() => router.push("/checkups?new=1")}>
                <Plus className="size-4 text-primary" />
                Nuova visita / misure
              </DropdownMenuItem>
              <DropdownMenuItem className="py-2.5 sm:py-1.5" onSelect={() => router.push("/bridge")}>
                <Sparkles className="size-4 text-neon" />
                Importa con AI
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <span className="hidden sm:inline-flex">
            <ThemeToggle />
          </span>
          <UserMenu />
        </div>
      </div>
    </header>
  )
}
