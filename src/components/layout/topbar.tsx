"use client"

import { Brain, CalendarHeart, Camera, ChevronRight, Dumbbell, Flower2, Pill, Plus, Search, Sparkles, Wind } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"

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
  const [isMac, setIsMac] = useState(false)

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent))
  }, [])

  return (
    <header className="no-print sticky top-0 z-30 shrink-0 border-b border-border/70 bg-background/75 px-3.5 pt-[env(safe-area-inset-top)] backdrop-blur-2xl sm:px-6 lg:px-10">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px card-hairline opacity-45" />
      <div className="flex h-14 items-center justify-between gap-2 sm:h-16 sm:gap-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <Link href="/dashboard" className="lg:hidden" aria-label="Dashboard">
            <LogoMark className="size-8" />
          </Link>

          <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
            <span className="font-medium text-foreground/75">Vitruvian</span>
            <ChevronRight className="size-3.5 opacity-45" />
            <span className="font-semibold text-foreground">{current?.label ?? "Panoramica"}</span>
          </div>

          <span className="truncate font-display text-[15px] font-semibold tracking-tight sm:hidden">{current?.label ?? "Vitruvian"}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-border/65 bg-card/55 px-2.5 py-1 text-[11px] font-medium text-muted-foreground xl:inline-flex">
            <span aria-hidden className="size-1.5 rounded-full bg-neon/80 shadow-[0_0_6px_var(--neon)]" />
            {today}
          </span>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openCommandPalette}
            aria-label="Cerca nell'app (Ctrl+K)"
            className="size-9 rounded-xl border-border/70 bg-card/55 px-0 text-muted-foreground hover:bg-accent/70 hover:text-foreground sm:h-9 sm:w-auto sm:px-3"
          >
            <Search className="size-4" />
            <span className="hidden md:inline">Cerca…</span>
            <kbd className="surface-inset hidden rounded-md px-1.5 py-0.5 font-mono text-[10px] md:inline">{isMac ? "⌘ K" : "Ctrl K"}</kbd>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" aria-label="Azioni rapide" className="size-9 rounded-xl px-0 shadow-[0_0_20px_-6px_var(--neon)] sm:h-9 sm:w-auto sm:px-3.5">
                <Plus className="size-4" />
                <span className="hidden sm:inline">Azioni rapide</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 rounded-2xl p-1.5">
              <DropdownMenuItem
                className="rounded-xl py-2.5 sm:py-2"
                onSelect={() => {
                  useWorkoutSession.getState().start({ kind: "today" })
                }}
              >
                <Dumbbell className="size-4 text-neon" />
                Avvia allenamento di oggi
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-xl py-2.5 sm:py-2" onSelect={() => router.push("/supplements")}>
                <Pill className="size-4 text-gain" />
                Segna integratori di oggi
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-xl py-2.5 sm:py-2" onSelect={() => router.push("/mind?tab=checkin")}>
                <Brain className="size-4 text-bia" />
                Check-in mentale (15s)
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-xl py-2.5 sm:py-2" onSelect={() => router.push("/mind?tab=meditation")}>
                <Flower2 className="size-4 text-bia" />
                Meditazione guidata
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-xl py-2.5 sm:py-2" onSelect={() => router.push("/mind?tab=reset")}>
                <Wind className="size-4 text-gain" />
                Reset respiro (90s)
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-xl py-2.5 sm:py-2" onSelect={() => router.push("/checkin")}>
                <CalendarHeart className="size-4 text-warn" />
                Nuovo check-in benessere
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-xl py-2.5 sm:py-2" onSelect={() => router.push("/photos")}>
                <Camera className="size-4 text-primary" />
                Aggiungi foto progressi
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-xl py-2.5 sm:py-2" onSelect={() => router.push("/checkups?new=1")}>
                <Plus className="size-4 text-primary" />
                Nuova visita / misure
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-xl py-2.5 sm:py-2" onSelect={() => router.push("/bridge")}>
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
