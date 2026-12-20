"use client"

import { ChevronDown, ChevronUp, Compass, Gauge } from "lucide-react"
import { useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

import { GlassCard } from "./glass-card"

/**
 * Scheda introduttiva visibile solo in modalità "Guidata" (principianti).
 * Spiega lo scopo della pagina in italiano semplice e permette di passare a "Esperta" con 1 tocco.
 */
export function GuidedIntro({
  title,
  description,
  steps,
  className,
}: {
  title: string
  description: string
  steps?: string[]
  className?: string
}) {
  const experienceMode = useUiStore((s) => s.experienceMode)
  const setExperienceMode = useUiStore((s) => s.setExperienceMode)

  if (experienceMode !== "guided") return null

  return (
    <GlassCard accent="gain" className={cn("space-y-3 p-4 sm:p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-gain/15 text-gain ring-1 ring-inset ring-gain/25">
            <Compass className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-gain">Modalità Guidata</p>
            <h2 className="mt-0.5 font-display text-sm font-semibold text-foreground sm:text-base">{title}</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExperienceMode("pro")}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-border/70 bg-background/50 px-2.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-neon/40 hover:text-foreground"
        >
          <Gauge className="size-3.5 text-neon" /> Passa a Esperta
        </button>
      </div>
      {steps && steps.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-3">
          {steps.map((step, idx) => (
            <div key={step} className="surface-inset flex items-start gap-2 rounded-xl px-3 py-2 text-[11.5px] text-foreground/90">
              <span className="mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full bg-gain/18 font-mono text-[10px] font-bold text-gain">
                {idx + 1}
              </span>
              <span>{step}</span>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  )
}

/**
 * In modalità "Esperta" mostra sempre i contenuti direttamente senza ostacoli.
 * In modalità "Guidata" li racchiude in un pannello apribile con 1 tocco (zero funzioni rimosse).
 */
export function AdvancedDisclosure({
  title,
  subtitle,
  children,
  defaultOpen = false,
  className,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  defaultOpen?: boolean
  className?: string
}) {
  const experienceMode = useUiStore((s) => s.experienceMode)
  const [open, setOpen] = useState(defaultOpen)

  if (experienceMode === "pro") return <>{children}</>

  return (
    <div className={cn("space-y-3", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="glass flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:border-neon/35"
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          {subtitle && <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/70 bg-background/50 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
          {open ? "Nascondi" : "Mostra dettagli"}
          {open ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </span>
      </button>
      {open && <div className="animate-page-in space-y-4">{children}</div>}
    </div>
  )
}
