"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import {
  Brain,
  CornerDownLeft,
  Dumbbell,
  FileDown,
  FlaskConical,
  Flower2,
  HeartPulse,
  Monitor,
  Moon,
  Palette,
  Pill,
  Plus,
  Salad,
  Search,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  Wind,
  X,
  type LucideIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"

import { ALL_NAV_ITEMS } from "@/config/nav"
import { useExperienceTier } from "@/core/experience/use-experience-tier"
import { useWorkoutSession } from "@/features/training/session/workout-session"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { PALETTES, useUiStore } from "@/stores/ui-store"

export const OPEN_PALETTE_EVENT = "vitruvian:open-palette"

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))
}

interface Command {
  id: string
  label: string
  hint?: string
  group: "Vai a" | "Azioni" | "Preferenze"
  icon: LucideIcon
  keywords?: string
  run: () => void
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")

/** Ricerca rapida di sezioni e azioni: Ctrl/⌘ + K ovunque nell'app. */
export function CommandPalette() {
  const router = useRouter()
  const { resolvedTheme, setTheme } = useTheme()
  const soundEnabled = useUiStore((s) => s.soundEnabled)
  const setSoundEnabled = useUiStore((s) => s.setSoundEnabled)
  const { mode: experienceMode, setMode: setExperienceMode } = useExperienceTier()
  const palette = useUiStore((s) => s.palette)
  const setPalette = useUiStore((s) => s.setPalette)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [index, setIndex] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen((o) => !o)
        return
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null
        const tag = target?.tagName
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return
        e.preventDefault()
        setOpen(true)
      }
    }
    const onOpen = () => setOpen(true)
    window.addEventListener("keydown", onKey)
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen)
    }
  }, [])

  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => router.push(href)
    return [
      ...ALL_NAV_ITEMS.map((n) => ({ id: n.href, label: n.label, hint: n.description, group: "Vai a" as const, icon: n.icon, run: go(n.href) })),
      { id: "new-visit", label: "Nuova visita", hint: "Inserisci peso, BIA e circonferenze", group: "Azioni", icon: Plus, keywords: "aggiungi misura bia", run: go("/checkups?new=1") },
      { id: "supplements-today", label: "Segna integratori di oggi", hint: "Checklist completa, allenamento e al bisogno con dosi reali", group: "Azioni", icon: Pill, keywords: "integratori creatina vitamine caffeina checklist oggi", run: go("/supplements") },
      { id: "mind-checkin", label: "Check-in mentale 15s", hint: "Registra umore, lucidità, ansia e rimuginio", group: "Azioni", icon: Brain, keywords: "mente ansia stress umore check-in", run: go("/mind?tab=checkin") },
      { id: "mind-meditation", label: "Meditazione guidata", hint: "Principiante, Intermedio ed Esperto con campane e ambienti sonori", group: "Azioni", icon: Flower2, keywords: "meditazione zen nsdr vipassana metta calma", run: go("/mind?tab=meditation") },
      { id: "mind-reset", label: "Reset respiro 90s", hint: "Sospiro fisiologico, Box Breathing o 4-7-8", group: "Azioni", icon: Wind, keywords: "respiro calma ansia breathing grounding", run: go("/mind?tab=reset") },
      { id: "log-workout", label: "Registra allenamento", hint: "Apre il registro con la seduta di oggi", group: "Azioni", icon: Dumbbell, keywords: "palestra sessione serie pesi", run: () => useWorkoutSession.getState().start({ kind: "today" }) },
      { id: "imp-training", label: "Importa scheda di allenamento", group: "Azioni", icon: Dumbbell, keywords: "ai palestra diario", run: go("/bridge?tab=training") },
      { id: "imp-labs", label: "Importa analisi del sangue", group: "Azioni", icon: FlaskConical, keywords: "ai referto laboratorio", run: go("/bridge?tab=labs") },
      { id: "imp-med", label: "Importa referto medico", hint: "ECG, visita sportiva, pressione…", group: "Azioni", icon: HeartPulse, keywords: "ecg elettrocardiogramma ai", run: go("/bridge?tab=medical") },
      { id: "imp-sup", label: "Importa integratori", group: "Azioni", icon: Pill, keywords: "ai etichetta", run: go("/bridge?tab=supplements") },
      { id: "imp-diet", label: "Importa dieta", group: "Azioni", icon: Salad, keywords: "ai piano alimentare nutrizionista", run: go("/bridge?tab=diet") },
      { id: "backup", label: "Scarica backup completo", group: "Azioni", icon: FileDown, keywords: "esporta salva json sicurezza", run: go("/settings#backup") },
      { id: "theme", label: resolvedTheme === "dark" ? "Tema chiaro" : "Tema scuro", group: "Preferenze", icon: resolvedTheme === "dark" ? Sun : Moon, keywords: "tema dark light", run: () => setTheme(resolvedTheme === "dark" ? "light" : "dark") },
      { id: "theme-system", label: "Tema automatico (Sistema)", hint: "Segue giorno e notte del dispositivo", group: "Preferenze", icon: Monitor, keywords: "tema auto sistema system", run: () => setTheme("system") },
      {
        id: "experience-mode",
        label: experienceMode === "guided" ? "Passa a modalità Esperta" : "Passa a modalità Guidata",
        hint: experienceMode === "guided" ? "Mostra tutti i pannelli e metriche tecniche" : "Attiva guide passo passo e layout essenziale",
        group: "Preferenze",
        icon: SlidersHorizontal,
        keywords: "modalita guidata esperta pro principiante interfaccia",
        run: () => setExperienceMode(experienceMode === "guided" ? "pro" : "guided"),
      },
      {
        id: "sound",
        label: soundEnabled ? "Disattiva suoni" : "Attiva suoni",
        group: "Preferenze",
        icon: soundEnabled ? VolumeX : Volume2,
        keywords: "audio",
        run: () => {
          setSoundEnabled(!soundEnabled)
          if (!soundEnabled) setTimeout(() => playSound("success"), 50)
        },
      },
      ...PALETTES.map((p) => ({
        id: `palette-${p.id}`,
        label: `Palette: ${p.label}${palette === p.id ? " (attiva)" : ""}`,
        hint: p.description,
        group: "Preferenze" as const,
        icon: Palette,
        keywords: `colori tema palette ${p.label}`,
        run: () => setPalette(p.id),
      })),
    ]
  }, [router, resolvedTheme, setTheme, soundEnabled, setSoundEnabled, experienceMode, setExperienceMode, palette, setPalette])

  const results = useMemo(() => {
    const q = norm(query.trim())
    if (!q) return commands
    const words = q.split(/\s+/)
    return commands
      .map((c) => {
        const hay = norm(`${c.label} ${c.hint ?? ""} ${c.keywords ?? ""}`)
        if (!words.every((w) => hay.includes(w))) return null
        const score = norm(c.label).startsWith(q) ? 0 : norm(c.label).includes(q) ? 1 : 2
        return { c, score }
      })
      .filter((x): x is { c: Command; score: number } => x !== null)
      .sort((a, b) => a.score - b.score)
      .map((x) => x.c)
  }, [commands, query])

  const safeIndex = Math.min(index, Math.max(0, results.length - 1))

  useEffect(() => {
    if (!open) {
      setQuery("")
      setIndex(0)
    }
  }, [open])
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${safeIndex}"]`)?.scrollIntoView({ block: "nearest" })
  }, [safeIndex])

  function run(c: Command | undefined) {
    if (!c) return
    setOpen(false)
    playSound("tap")
    c.run()
  }

  let lastGroup = ""

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="glass-raised fixed left-1/2 top-[calc(env(safe-area-inset-top)+0.75rem)] z-50 w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl text-popover-foreground outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 sm:top-[12vh]"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault()
              if (results.length > 0) setIndex((i) => (i + 1) % results.length)
            } else if (e.key === "ArrowUp") {
              e.preventDefault()
              if (results.length > 0) setIndex((i) => (i - 1 + results.length) % results.length)
            } else if (e.key === "Enter") {
              e.preventDefault()
              run(results[safeIndex])
            }
          }}
        >
          <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px card-hairline opacity-90" />
          <DialogPrimitive.Title className="sr-only">Cerca sezioni e azioni</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Digita per filtrare, frecce per scegliere, Invio per aprire</DialogPrimitive.Description>
          <div className="flex items-center gap-3 border-b border-border/70 px-4">
            <Search className="size-4 shrink-0 text-neon/80" />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setIndex(0)
              }}
              placeholder="Cerca sezioni e azioni…"
              aria-label="Cerca"
              aria-controls="palette-list"
              aria-activedescendant={results[safeIndex] ? `palette-${results[safeIndex].id}` : undefined}
              className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
            />
            {query.length > 0 && (
              <button
                type="button"
                aria-label="Cancella ricerca"
                onClick={() => {
                  setQuery("")
                  setIndex(0)
                }}
                className="grid size-7 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
            <kbd className="hidden rounded-md border border-border/70 bg-background/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">Esc</kbd>
          </div>
          <ul id="palette-list" ref={listRef} role="listbox" className="max-h-[min(56dvh,420px)] overflow-y-auto p-2">
            {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted-foreground">Nessun risultato</li>}
            {results.map((c, i) => {
              const header = c.group !== lastGroup ? c.group : null
              lastGroup = c.group
              const Icon = c.icon
              const isSelected = i === safeIndex
              return (
                <li key={c.id} role="presentation">
                  {header && <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/80">{header}</p>}
                  <button
                    type="button"
                    id={`palette-${c.id}`}
                    role="option"
                    aria-selected={isSelected}
                    data-index={i}
                    onMouseMove={() => setIndex(i)}
                    onClick={() => run(c)}
                    className={cn(
                      "relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none transition-colors",
                      isSelected ? "bg-neon/10 text-foreground" : "text-foreground/90",
                    )}
                  >
                    {isSelected && <span aria-hidden className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-neon" />}
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg ring-1 ring-inset transition-colors", isSelected ? "bg-neon/15 text-neon ring-neon/35" : "bg-muted/80 ring-border text-muted-foreground")}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{c.label}</span>
                      {c.hint && <span className="block truncate text-xs text-muted-foreground">{c.hint}</span>}
                    </span>
                    {isSelected && <CornerDownLeft className="size-3.5 text-neon/75" />}
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="hidden items-center justify-between border-t border-border/60 bg-background/35 px-4 py-2 text-[10.5px] text-muted-foreground sm:flex">
            <span className="flex items-center gap-3">
              <span><kbd className="rounded border border-border/70 bg-background/50 px-1 py-0.5 font-mono text-[10px]">↑↓</kbd> naviga</span>
              <span><kbd className="rounded border border-border/70 bg-background/50 px-1 py-0.5 font-mono text-[10px]">↵</kbd> apri</span>
              <span><kbd className="rounded border border-border/70 bg-background/50 px-1 py-0.5 font-mono text-[10px]">/</kbd> apri rapido</span>
              <span><kbd className="rounded border border-border/70 bg-background/50 px-1 py-0.5 font-mono text-[10px]">Esc</kbd> chiudi</span>
            </span>
            <span className="font-mono text-[10px] opacity-75">{results.length} comandi</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
