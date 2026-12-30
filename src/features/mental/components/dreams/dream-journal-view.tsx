"use client"

import { Database, Filter, Moon, Search, Sparkles, X } from "lucide-react"
import { useMemo, useRef, useState } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

import type { MentalDailyLog } from "../../api/mental"
import {
  buildDreamContext,
  collectCustomTags,
  DREAM_FLAGS,
  DREAM_TAG_PRESETS,
  type DreamEntry,
  type DreamFlagKey,
  type DreamHealthLite,
} from "../../engine/dreams"
import { DreamCard } from "./dream-card"
import { DreamComposer } from "./dream-composer"
import { DreamToCbtDialog } from "./dream-to-cbt-dialog"

interface DreamJournalViewProps {
  dreams: DreamEntry[]
  usingLocalFallback: boolean
  healthDays: DreamHealthLite[]
  mentalLogs: MentalDailyLog[]
  onJumpToThoughts: () => void
}

export function DreamJournalView({
  dreams,
  usingLocalFallback,
  healthDays,
  mentalLogs,
  onJumpToThoughts,
}: DreamJournalViewProps) {
  const composerAnchorRef = useRef<HTMLDivElement | null>(null)
  const [editingDream, setEditingDream] = useState<DreamEntry | null>(null)
  const [cbtTarget, setCbtTarget] = useState<DreamEntry | null>(null)

  const [query, setQuery] = useState("")
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [onlyWithoutAi, setOnlyWithoutAi] = useState(false)
  const [flagFilter, setFlagFilter] = useState<DreamFlagKey | null>(null)

  const customTags = useMemo(() => collectCustomTags(dreams), [dreams])

  const availableFilterTags = useMemo(() => {
    const seen = new Set<string>()
    const out: string[] = []
    for (const t of [...DREAM_TAG_PRESETS, ...customTags]) {
      const k = t.toLowerCase()
      if (seen.has(k)) continue
      seen.add(k)
      out.push(t)
    }
    return out
  }, [customTags])

  const filteredDreams = useMemo(() => {
    const q = query.trim().toLowerCase()
    return dreams.filter((d) => {
      if (onlyWithoutAi && d.ai_analysis && d.ai_analysis.trim().length > 0) return false
      if (flagFilter && !d[flagFilter]) return false
      if (selectedTag && !d.tags.some((t) => t.toLowerCase() === selectedTag.toLowerCase())) return false
      if (q) {
        const hay = [d.title ?? "", d.content, d.ai_analysis ?? "", d.tags.join(" "), d.action_items.join(" ")]
          .join(" ")
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [dreams, query, selectedTag, onlyWithoutAi, flagFilter])

  const hasFilters = Boolean(query.trim() || selectedTag || onlyWithoutAi || flagFilter)

  const clearFilters = () => {
    setQuery("")
    setSelectedTag(null)
    setOnlyWithoutAi(false)
    setFlagFilter(null)
  }

  const handleEdit = (dream: DreamEntry) => {
    setEditingDream(dream)
    window.setTimeout(() => composerAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 40)
  }

  return (
    <div className="space-y-5">
      {usingLocalFallback && (
        <GlassCard accent="warn" className="flex items-start gap-3 border-warn/40 bg-warn/[0.06] p-3.5 text-xs">
          <Database className="mt-0.5 size-4 shrink-0 text-warn" />
          <div>
            <p className="font-semibold text-foreground">Salvataggio locale attivo su questo dispositivo</p>
            <p className="mt-0.5 text-muted-foreground">
              Puoi già registrare e analizzare i sogni senza interruzioni. Per la sincronizzazione cloud su Supabase, applica{" "}
              <code className="rounded bg-background/60 px-1 py-0.5 font-mono text-[10.5px]">
                supabase/migrations/20261231000001_dream_journal.sql
              </code>
              .
            </p>
          </div>
        </GlassCard>
      )}

      <div ref={composerAnchorRef}>
        <DreamComposer
          customTags={customTags}
          editingDream={editingDream}
          onCancelEdit={() => setEditingDream(null)}
        />
      </div>

      {/* Barra filtri rapidi */}
      {dreams.length > 0 && (
        <GlassCard className="space-y-3 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cerca nel racconto, titolo, analisi AI o tag…"
                aria-label="Cerca nei sogni"
                className="h-9 rounded-xl border-border/70 bg-background/50 pl-8 text-xs"
              />
            </div>

            <button
              type="button"
              aria-pressed={onlyWithoutAi}
              onClick={() => setOnlyWithoutAi((v) => !v)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-all active:scale-95",
                onlyWithoutAi
                  ? "border-bia/55 bg-bia/15 text-bia"
                  : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
              )}
            >
              <Sparkles className="size-3.5" />
              Senza analisi AI
            </button>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-border/60 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
                Reset
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
              <Filter className="size-3" />
              Filtri:
            </span>
            {DREAM_FLAGS.filter((f) => f.key !== "is_lucid").map((f) => {
              const active = flagFilter === f.key
              return (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFlagFilter((prev) => (prev === f.key ? null : f.key))}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-all",
                    active
                      ? "border-warn/55 bg-warn/15 text-warn"
                      : "border-border/50 bg-background/40 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {f.shortLabel}
                </button>
              )
            })}
            <span className="mx-1 h-3 w-px bg-border/60" aria-hidden />
            {availableFilterTags.map((tag) => {
              const active = selectedTag?.toLowerCase() === tag.toLowerCase()
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedTag((prev) => (prev?.toLowerCase() === tag.toLowerCase() ? null : tag))}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-all",
                    active
                      ? "border-neon/55 bg-neon/15 text-neon"
                      : "border-border/50 bg-background/40 text-muted-foreground hover:text-foreground",
                  )}
                >
                  #{tag}
                </button>
              )
            })}
          </div>
        </GlassCard>
      )}

      {/* Feed cronologico sogni */}
      {dreams.length === 0 ? (
        <GlassCard className="flex flex-col items-center justify-center gap-2 py-12 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-neon/12 text-neon ring-1 ring-inset ring-neon/25">
            <Moon className="size-6" />
          </span>
          <h3 className="mt-1 font-display text-sm font-semibold text-foreground">Nessun sogno ancora registrato</h3>
          <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
            Appena ti svegli bastano 30–60 secondi per fissare il racconto e l&apos;emozione. Vitruvian collega in automatico sonno, HRV e check-in mentale per generare prompt pronti per Gemini.
          </p>
        </GlassCard>
      ) : filteredDreams.length === 0 ? (
        <GlassCard className="py-10 text-center text-xs text-muted-foreground">
          Nessun sogno corrisponde ai filtri attuali.
        </GlassCard>
      ) : (
        <div className="space-y-4">
          {filteredDreams.map((dream) => (
            <DreamCard
              key={dream.id}
              dream={dream}
              context={buildDreamContext(dream, {
                healthDays,
                mentalLogs,
                recentDreams: dreams,
              })}
              onEdit={handleEdit}
              onOpenCbtDialog={setCbtTarget}
              onJumpToThoughts={onJumpToThoughts}
            />
          ))}
        </div>
      )}

      <DreamToCbtDialog
        dream={cbtTarget}
        onClose={() => setCbtTarget(null)}
        onJumpToThoughts={onJumpToThoughts}
      />
    </div>
  )
}
