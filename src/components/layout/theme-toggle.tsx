"use client"

import { Check, Moon, Palette, SlidersHorizontal, Sun, Volume2, VolumeX } from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { COACH_TONES, PALETTES, useUiStore } from "@/stores/ui-store"

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const palette = useUiStore((s) => s.palette)
  const setPalette = useUiStore((s) => s.setPalette)
  const experienceMode = useUiStore((s) => s.experienceMode)
  const setExperienceMode = useUiStore((s) => s.setExperienceMode)
  const coachTone = useUiStore((s) => s.coachTone)
  const setCoachTone = useUiStore((s) => s.setCoachTone)
  const soundEnabled = useUiStore((s) => s.soundEnabled)
  const setSoundEnabled = useUiStore((s) => s.setSoundEnabled)

  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const isDark = !mounted || resolvedTheme === "dark"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="size-9 rounded-xl border-border/70 bg-card/55"
          aria-label="Aspetto, palette e modalità"
        >
          <SlidersHorizontal className="size-[17px]" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-72 rounded-2xl p-2.5">
        <DropdownMenuLabel className="px-1.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Tema
        </DropdownMenuLabel>
        <div className="grid grid-cols-2 gap-1.5 px-1">
          <button
            type="button"
            aria-pressed={!isDark}
            onClick={() => {
              setTheme("light")
              playSound("tap")
            }}
            className={cn(
              "flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors",
              !isDark ? "border-neon/50 bg-neon/12 text-foreground" : "border-border/60 text-muted-foreground hover:text-foreground",
            )}
          >
            <Sun className="size-3.5" /> Chiaro
          </button>
          <button
            type="button"
            aria-pressed={isDark}
            onClick={() => {
              setTheme("dark")
              playSound("tap")
            }}
            className={cn(
              "flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors",
              isDark ? "border-neon/50 bg-neon/12 text-foreground" : "border-border/60 text-muted-foreground hover:text-foreground",
            )}
          >
            <Moon className="size-3.5" /> Scuro
          </button>
        </div>

        <DropdownMenuSeparator className="my-2.5" />

        <DropdownMenuLabel className="flex items-center gap-1.5 px-1.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          <Palette className="size-3" /> Palette colori
        </DropdownMenuLabel>
        <div className="space-y-1 px-1">
          {PALETTES.map((p) => {
            const active = palette === p.id
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setPalette(p.id)
                  playSound("tap")
                }}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-colors",
                  active ? "bg-neon/12 font-semibold text-foreground ring-1 ring-inset ring-neon/35" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span className="flex items-center -space-x-1">
                    {p.swatches.slice(0, 2).map((c) => (
                      <span key={c} className="size-3.5 rounded-full ring-1 ring-background" style={{ backgroundColor: c }} />
                    ))}
                  </span>
                  {p.label}
                </span>
                {active && <Check className="size-3.5 text-neon" />}
              </button>
            )
          })}
        </div>

        <DropdownMenuSeparator className="my-2.5" />

        <DropdownMenuLabel className="px-1.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Livello interfaccia
        </DropdownMenuLabel>
        <div className="grid grid-cols-2 gap-1.5 px-1">
          <button
            type="button"
            aria-pressed={experienceMode === "guided"}
            onClick={() => {
              setExperienceMode("guided")
              playSound("tap")
            }}
            className={cn(
              "rounded-xl border px-2.5 py-2 text-left text-[11px] transition-colors",
              experienceMode === "guided"
                ? "border-gain/50 bg-gain/12 text-foreground"
                : "border-border/60 text-muted-foreground hover:text-foreground",
            )}
          >
            <p className="font-semibold">Guidata</p>
            <p className="text-[10px] opacity-80">Principianti</p>
          </button>
          <button
            type="button"
            aria-pressed={experienceMode === "pro"}
            onClick={() => {
              setExperienceMode("pro")
              playSound("tap")
            }}
            className={cn(
              "rounded-xl border px-2.5 py-2 text-left text-[11px] transition-colors",
              experienceMode === "pro"
                ? "border-neon/50 bg-neon/12 text-foreground"
                : "border-border/60 text-muted-foreground hover:text-foreground",
            )}
          >
            <p className="font-semibold">Esperta</p>
            <p className="text-[10px] opacity-80">Tutti i dati</p>
          </button>
        </div>

        <DropdownMenuSeparator className="my-2.5" />

        <DropdownMenuLabel className="px-1.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Tono Coach
        </DropdownMenuLabel>
        <div className="grid grid-cols-3 gap-1 px-1">
          {COACH_TONES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={coachTone === t.id}
              onClick={() => {
                setCoachTone(t.id)
                playSound("tap")
              }}
              className={cn(
                "rounded-lg border py-1.5 text-[11px] font-medium transition-colors",
                coachTone === t.id
                  ? "border-neon/50 bg-neon/12 text-foreground"
                  : "border-border/60 text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <DropdownMenuSeparator className="my-2.5" />

        <div className="px-1">
          <button
            type="button"
            aria-pressed={soundEnabled}
            onClick={() => {
              const next = !soundEnabled
              setSoundEnabled(next)
              if (next) setTimeout(() => playSound("tap"), 40)
            }}
            className={cn(
              "flex h-9 w-full items-center justify-between rounded-xl border px-2.5 text-xs font-medium transition-colors",
              soundEnabled ? "border-gain/45 bg-gain/10 text-foreground" : "border-border/60 text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="flex items-center gap-2">
              {soundEnabled ? <Volume2 className="size-3.5 text-gain" /> : <VolumeX className="size-3.5" />}
              Suoni interfaccia
            </span>
            <span className={cn("text-[10.5px] font-semibold", soundEnabled ? "text-gain" : "text-muted-foreground")}>
              {soundEnabled ? "Attivi" : "Muti"}
            </span>
          </button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
