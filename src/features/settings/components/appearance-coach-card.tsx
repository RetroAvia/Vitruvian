"use client"

import { Check, Compass, Flame, Gauge, Moon, Palette, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect, useState } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { COACH_TONES, PALETTES, useUiStore } from "@/stores/ui-store"

export function AppearanceCoachCard() {
  const { resolvedTheme, setTheme } = useTheme()
  const palette = useUiStore((s) => s.palette)
  const setPalette = useUiStore((s) => s.setPalette)
  const experienceMode = useUiStore((s) => s.experienceMode)
  const setExperienceMode = useUiStore((s) => s.setExperienceMode)
  const coachTone = useUiStore((s) => s.coachTone)
  const setCoachTone = useUiStore((s) => s.setCoachTone)
  const autoCoachEnabled = useUiStore((s) => s.autoCoachEnabled)
  const setAutoCoachEnabled = useUiStore((s) => s.setAutoCoachEnabled)

  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const isDark = !mounted || resolvedTheme === "dark"

  return (
    <GlassCard accent="neon" className="space-y-5 p-4 sm:p-6">
      <div className="flex items-start gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-neon/15 text-neon ring-1 ring-inset ring-neon/25">
          <Palette className="size-4" />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold tracking-tight">Aspetto, Livello &amp; Auto-Coach</h2>
          <p className="text-xs text-muted-foreground">Personalizza colori, complessità dell&apos;interfaccia e carattere del tuo coach.</p>
        </div>
      </div>

      {/* Chiaro / Scuro */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Luminosità</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={!isDark}
            onClick={() => {
              setTheme("light")
              playSound("tap")
            }}
            className={cn(
              "flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-medium transition-all",
              !isDark ? "border-neon/50 bg-neon/12 text-foreground" : "border-border/70 text-muted-foreground hover:text-foreground",
            )}
          >
            <Sun className="size-4" /> Tema Chiaro
          </button>
          <button
            type="button"
            aria-pressed={isDark}
            onClick={() => {
              setTheme("dark")
              playSound("tap")
            }}
            className={cn(
              "flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-medium transition-all",
              isDark ? "border-neon/50 bg-neon/12 text-foreground" : "border-border/70 text-muted-foreground hover:text-foreground",
            )}
          >
            <Moon className="size-4" /> Tema Scuro
          </button>
        </div>
      </div>

      {/* 5 Palette */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Palette colori</p>
        <div className="grid gap-2 sm:grid-cols-2">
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
                  "flex flex-col gap-1.5 rounded-2xl border p-3 text-left transition-all active:scale-[0.99]",
                  active
                    ? "border-neon/55 bg-neon/10 shadow-[0_0_20px_-12px_var(--neon)]"
                    : "surface-inset hover:border-foreground/20",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {p.swatches.map((c) => (
                      <span key={c} className="size-3.5 rounded-full ring-1 ring-background/80" style={{ backgroundColor: c }} />
                    ))}
                  </div>
                  {active && <Check className="size-3.5 text-neon" />}
                </div>
                <p className="text-xs font-semibold text-foreground">{p.label}</p>
                <p className="text-[11px] leading-snug text-muted-foreground">{p.description}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Livello esperienza */}
      <div className="space-y-2">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          <Compass className="size-3.5" /> Livello dell&apos;interfaccia
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={experienceMode === "guided"}
            onClick={() => {
              setExperienceMode("guided")
              playSound("tap")
            }}
            className={cn(
              "rounded-2xl border p-3 text-left transition-all",
              experienceMode === "guided" ? "border-gain/50 bg-gain/12 text-foreground" : "surface-inset text-muted-foreground hover:text-foreground",
            )}
          >
            <p className="text-xs font-semibold">Guidata · Principianti</p>
            <p className="mt-0.5 text-[11px] leading-snug opacity-85">Guide semplici, schermate pulite e dettagli tecnici apribili con un tocco.</p>
          </button>
          <button
            type="button"
            aria-pressed={experienceMode === "pro"}
            onClick={() => {
              setExperienceMode("pro")
              playSound("tap")
            }}
            className={cn(
              "rounded-2xl border p-3 text-left transition-all",
              experienceMode === "pro" ? "border-neon/50 bg-neon/12 text-foreground" : "surface-inset text-muted-foreground hover:text-foreground",
            )}
          >
            <p className="flex items-center gap-1 text-xs font-semibold">
              <Gauge className="size-3.5 text-neon" /> Esperta · Pro
            </p>
            <p className="mt-0.5 text-[11px] leading-snug opacity-85">Tutti i grafici espansi e strisce di telemetria live (FFMI, g/kg, tonnellaggio, e1RM).</p>
          </button>
        </div>
      </div>

      {/* Auto-Coach */}
      <div className="space-y-2.5 border-t border-border/60 pt-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Flame className="size-4 text-warn" /> Coach Automatico Live
            </p>
            <p className="text-[11px] text-muted-foreground">Suggerimenti, spinta e supporto su Dashboard, Allenamento e Dieta.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="Attiva Coach Automatico Live"
            aria-checked={autoCoachEnabled}
            onClick={() => {
              setAutoCoachEnabled(!autoCoachEnabled)
              playSound("tap")
            }}
            className={cn(
              "relative h-6 w-11 shrink-0 rounded-full border transition-colors",
              autoCoachEnabled ? "border-neon/60 bg-neon/30" : "border-border bg-muted",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 size-4.5 rounded-full bg-foreground transition-transform",
                autoCoachEnabled ? "translate-x-5 bg-neon" : "translate-x-0.5 bg-muted-foreground",
              )}
            />
          </button>
        </div>
        {autoCoachEnabled && (
          <div className="grid grid-cols-3 gap-2">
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
                  "rounded-xl border p-2.5 text-left transition-colors",
                  coachTone === t.id ? "border-neon/50 bg-neon/12 text-foreground" : "surface-inset text-muted-foreground hover:text-foreground",
                )}
              >
                <p className="text-xs font-semibold">{t.label}</p>
                <p className="mt-0.5 text-[10px] leading-tight opacity-80">{t.hint}</p>
              </button>
            ))}
          </div>
        )}
      </div>
    </GlassCard>
  )
}
