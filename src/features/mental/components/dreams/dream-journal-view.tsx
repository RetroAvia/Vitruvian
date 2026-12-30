"use client"

import { Activity, Database, Filter, Moon, Plus, Search, Sparkles, X } from "lucide-react"
import { useEffect, useMemo, useState } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

import type { MentalDailyLog } from "../../api/mental"
import {
  buildDreamContext,
  collectCustomTags,
  DREAM_FLAGS,
  type DreamEntry,
  type DreamFlagKey,
  type DreamHealthLite,
  summarizeDreamStudioKpis,
} from "../../engine/dreams"
import { DreamCard } from "./dream-card"
import { DreamComposerDialog, hasSavedDreamDraft } from "./dream-composer"
import { DreamInspectorDrawer, type DreamInspectorTab } from "./dream-inspector-drawer"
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
  const [composerOpen, setComposerOpen] = useState(false)
  const [editingDream, setEditingDream] = useState<DreamEntry | null>(null)
  const [hasDraft, setHasDraft] = useState(false)

  const [selectedDreamId, setSelectedDreamId] = useState<string | null>(null)
  const [inspectorTab, setInspectorTab] = useState<DreamInspectorTab>("story")
  const [cbtTarget, setCbtTarget] = useState<DreamEntry | null>(null)

  const [query, setQuery] = useState("")
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [onlyWithoutAi, setOnlyWithoutAi] = useState(false)
  const [flagFilter, setFlagFilter] = useState<DreamFlagKey | null>(null)

  useEffect(() => {
    setHasDraft(hasSavedDreamDraft())
  }, [])

  const customTags = useMemo(() => collectCustomTags(dreams), [dreams])
  const kpis = useMemo(() => summarizeDreamStudioKpis(dreams), [dreams])

  // Mostra nei filtri solo i tag realmente usati nei sogni registrati
  const usedTags = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>()
    for (const d of dreams) {
      for (const raw of d.tags ?? []) {
        const label = raw.trim()
        if (!label) continue
        const key = label.toLowerCase()
        const prev = counts.get(key)
        if (prev) prev.count += 1
        else counts.set(key, { label, count: 1 })
      }
    }
    return Array.from(counts.values())
      .toSorted((a, b) => b.count - a.count || a.label.localeCompare(b.label, "it"))
      .map((entry) => entry.label)
  }, [dreams])

  const contextById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof buildDreamContext>>()
    for (const d of dreams) {
      map.set(
        d.id,
        buildDreamContext(d, {
          healthDays,
          mentalLogs,
          recentDreams: dreams,
        }),
      )
    }
    return map
  }, [dreams, healthDays, mentalLogs])

  const selectedDream = useMemo(
    () => (selectedDreamId ? dreams.find((d) => d.id === selectedDreamId) ?? null : null),
    [dreams, selectedDreamId],
  )
  const selectedContext = selectedDream ? contextById.get(selectedDream.id) ?? null : null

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

  const structuredFilterCount = (onlyWithoutAi ? 1 : 0) + (flagFilter ? 1 : 0) + (selectedTag ? 1 : 0)
  const hasFilters = Boolean(query.trim()) || structuredFilterCount > 0

  const clearFilters = () => {
    setQuery("")
    setSelectedTag(null)
    setOnlyWithoutAi(false)
    setFlagFilter(null)
  }

  const handleOpenNew = () => {
    setEditingDream(null)
    setComposerOpen(true)
  }

  const handleOpenDream = (dream: DreamEntry, tab: DreamInspectorTab = "story") => {
    setSelectedDreamId(dream.id)
    setInspectorTab(tab)
  }

  const handleEditFromDrawer = (dream: DreamEntry) => {
    setEditingDream(dream)
    setComposerOpen(true)
  }

  const activeFlagMeta = flagFilter ? DREAM_FLAGS.find((f) => f.key === flagFilter) : null

  return (
    <div className="space-y-4">
      {usingLocalFallback && (
        <GlassCard accent="warn" className="flex items-start gap-3 border-warn/40 bg-warn/[0.06] p-3 text-xs">
          <Database className="mt-0.5 size-4 shrink-0 text-warn" />
          <p className="text-muted-foreground">
            <span className="font-semibold text-foreground">Salvataggio locale attivo.</span>{" "}
            Per il sync cloud su Supabase applica{" "}
            <code className="rounded bg-background/60 px-1 py-0.5 font-mono text-[10.5px]">
              supabase/migrations/20261231000001_dream_journal.sql
            </code>
            .
          </p>
        </GlassCard>
      )}

      {/* Hero Biometric Dream Studio + KPI Strip */}
      <GlassCard accent="neon" className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-neon/12 text-neon ring-1 ring-inset ring-neon/25">
              <Moon className="size-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-semibold text-foreground sm:text-lg">
                Diario dei Sogni
              </h2>
              <p className="text-xs text-muted-foreground">
                Cattura rapida al risveglio, contesto Sonno/HRV e studio AI guidato.
              </p>
            </div>
          </div>

          <Button
            type="button"
            onClick={handleOpenNew}
            className="h-9 gap-2 rounded-xl bg-neon px-3.5 text-xs font-semibold text-background hover:bg-neon/90"
          >
            <Plus className="size-4" />
            <span>{hasDraft ? "Riprendi bozza" : "Registra sogno"}</span>
            {!hasDraft && (
              <span className="rounded-md bg-background/20 px-1.5 py-0.5 font-mono text-[10px]">
                30s
              </span>
            )}
          </Button>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          <div className="surface-inset rounded-xl border border-border/45 p-3">
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Sogni</p>
            <p className="mt-1 font-display text-lg font-bold tabular text-foreground sm:text-xl">
              {kpis.total}
            </p>
            <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground sm:text-[10.5px]">
              {kpis.last14Days} negli ultimi 14gg
            </p>
          </div>

          <button
            type="button"
            aria-pressed={onlyWithoutAi}
            onClick={() => setOnlyWithoutAi((v) => !v)}
            className={cn(
              "surface-inset rounded-xl border p-3 text-left transition-all hover:border-neon/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon/50",
              onlyWithoutAi ? "border-neon/60 bg-neon/[0.08]" : "border-border/45",
            )}
          >
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Da analizzare
            </p>
            <p
              className={cn(
                "mt-1 font-display text-lg font-bold tabular sm:text-xl",
                kpis.pendingAiCount > 0 ? "text-neon" : "text-gain",
              )}
            >
              {kpis.pendingAiCount}
            </p>
            <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground sm:text-[10.5px]">
              {kpis.pendingAiCount === 0 ? "Tutto aggiornato" : "Pronti per Studio AI"}
            </p>
          </button>

          <div className="surface-inset rounded-xl border border-border/45 p-3">
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Tema / Tensione
            </p>
            <p className="mt-1 truncate font-display text-base font-bold text-foreground sm:text-xl">
              {kpis.topTag ? `#${kpis.topTag}` : "—"}
            </p>
            <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground sm:text-[10.5px]">
              {kpis.agitatedSharePct != null ? `${kpis.agitatedSharePct}% alta tensione` : "Nessun pattern"}
            </p>
          </div>
        </div>
      </GlassCard>

      {/* Utility bar singola riga con filtri collassati */}
      {dreams.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cerca nel diario…"
                aria-label="Cerca nei sogni"
                className="h-9 rounded-xl border-border/65 bg-card/70 pl-8 text-xs"
              />
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((v) => !v)}
              className={cn(
                "h-9 shrink-0 gap-1.5 rounded-xl text-xs",
                (filtersOpen || structuredFilterCount > 0) && "border-neon/50 bg-neon/10 text-neon",
              )}
            >
              <Filter className="size-3.5" />
              Filtra
              {structuredFilterCount > 0 && (
                <span className="rounded-full bg-neon/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-neon">
                  {structuredFilterCount}
                </span>
              )}
            </Button>
          </div>

          {/* Chip dei filtri attivi */}
          {hasFilters && (
            <div className="flex flex-wrap items-center gap-1.5">
              {onlyWithoutAi && (
                <button
                  type="button"
                  onClick={() => setOnlyWithoutAi(false)}
                  className="inline-flex items-center gap-1 rounded-full border border-neon/45 bg-neon/12 px-2.5 py-0.5 text-[11px] font-medium text-neon"
                >
                  Senza analisi AI
                  <X className="size-3" />
                </button>
              )}
              {activeFlagMeta && (
                <button
                  type="button"
                  onClick={() => setFlagFilter(null)}
                  className="inline-flex items-center gap-1 rounded-full border border-warn/45 bg-warn/12 px-2.5 py-0.5 text-[11px] font-medium text-warn"
                >
                  {activeFlagMeta.shortLabel}
                  <X className="size-3" />
                </button>
              )}
              {selectedTag && (
                <button
                  type="button"
                  onClick={() => setSelectedTag(null)}
                  className="inline-flex items-center gap-1 rounded-full border border-neon/45 bg-neon/12 px-2.5 py-0.5 text-[11px] font-medium text-neon"
                >
                  #{selectedTag}
                  <X className="size-3" />
                </button>
              )}
              <button
                type="button"
                onClick={clearFilters}
                className="px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition hover:text-foreground"
              >
                Reset
              </button>
            </div>
          )}

          {/* Pannello filtri collassabile */}
          {filtersOpen && (
            <GlassCard className="space-y-3 p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Stato
                </span>
                <button
                  type="button"
                  aria-pressed={onlyWithoutAi}
                  onClick={() => setOnlyWithoutAi((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                    onlyWithoutAi
                      ? "border-neon/55 bg-neon/15 text-neon"
                      : "border-border/55 bg-background/40 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Sparkles className="size-3" />
                  Solo senza analisi AI
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Qualità
                </span>
                {DREAM_FLAGS.map((flag) => {
                  const active = flagFilter === flag.key
                  return (
                    <button
                      key={flag.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFlagFilter((prev) => (prev === flag.key ? null : flag.key))}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                        active
                          ? "border-warn/55 bg-warn/15 text-warn"
                          : "border-border/55 bg-background/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {flag.shortLabel}
                    </button>
                  )
                })}
              </div>

              {usedTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Tag
                  </span>
                  {usedTags.map((tag) => {
                    const active = selectedTag?.toLowerCase() === tag.toLowerCase()
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedTag((prev) => (prev?.toLowerCase() === tag.toLowerCase() ? null : tag))}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                          active
                            ? "border-neon/55 bg-neon/15 text-neon"
                            : "border-border/55 bg-background/40 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        #{tag}
                      </button>
                    )
                  })}
                </div>
              )}
            </GlassCard>
          )}
        </div>
      )}

      {/* Timeline editoriale */}
      {dreams.length === 0 ? (
        <GlassCard className="flex flex-col items-center justify-center gap-5 px-5 py-10 text-center sm:py-12">
          <span className="grid size-12 place-items-center rounded-2xl bg-neon/12 text-neon ring-1 ring-inset ring-neon/25">
            <Moon className="size-6" />
          </span>

          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold text-foreground">
              Il tuo spazio notturno è pronto
            </h3>
            <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
              Nessun modulo pesante: registra il sogno appena sveglio e lascia che Vitruvian lo incroci con i tuoi dati di recupero.
            </p>
          </div>

          <div className="grid w-full max-w-xl gap-2 text-left sm:grid-cols-3">
            <div className="surface-inset rounded-xl border border-border/45 p-3">
              <Moon className="size-4 text-neon" />
              <p className="mt-2 text-xs font-semibold text-foreground">1. Registra in 30s</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Racconto ed emozione al risveglio.</p>
            </div>
            <div className="surface-inset rounded-xl border border-border/45 p-3">
              <Activity className="size-4 text-neon" />
              <p className="mt-2 text-xs font-semibold text-foreground">2. Contesto Sonno/HRV</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Abbinamento automatico con la notte.</p>
            </div>
            <div className="surface-inset rounded-xl border border-border/45 p-3">
              <Sparkles className="size-4 text-neon" />
              <p className="mt-2 text-xs font-semibold text-foreground">3. Studio AI</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Prompt Gemini e spunti in 1 clic.</p>
            </div>
          </div>

          <Button
            type="button"
            onClick={handleOpenNew}
            className="h-10 gap-2 rounded-xl bg-neon px-5 text-xs font-semibold text-background hover:bg-neon/90"
          >
            <Plus className="size-4" />
            Registra il primo sogno
          </Button>
        </GlassCard>
      ) : filteredDreams.length === 0 ? (
        <GlassCard className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="text-xs text-muted-foreground">Nessun sogno corrisponde ai filtri attuali.</p>
          <Button type="button" size="sm" variant="outline" onClick={clearFilters} className="h-8 rounded-xl text-xs">
            Rimuovi filtri
          </Button>
        </GlassCard>
      ) : (
        <div className="space-y-2.5">
          {filteredDreams.map((dream) => (
            <DreamCard
              key={dream.id}
              dream={dream}
              context={
                contextById.get(dream.id) ??
                buildDreamContext(dream, { healthDays, mentalLogs, recentDreams: dreams })
              }
              isSelected={selectedDreamId === dream.id}
              onOpen={handleOpenDream}
            />
          ))}
        </div>
      )}

      {/* Modale cattura rapida / modifica */}
      <DreamComposerDialog
        open={composerOpen}
        onOpenChange={(next) => {
          setComposerOpen(next)
          if (!next) {
            setEditingDream(null)
            setHasDraft(hasSavedDreamDraft())
          }
        }}
        customTags={customTags}
        editingDream={editingDream}
      />

      {/* Drawer Ispettore laterale + Studio AI */}
      <DreamInspectorDrawer
        dream={selectedDream}
        context={selectedContext}
        initialTab={inspectorTab}
        onClose={() => setSelectedDreamId(null)}
        onEdit={handleEditFromDrawer}
        onOpenCbtDialog={(dream) => setCbtTarget(dream)}
        onJumpToThoughts={onJumpToThoughts}
      />

      {/* Dialog Ponte CBT */}
      <DreamToCbtDialog
        dream={cbtTarget}
        onClose={() => setCbtTarget(null)}
        onJumpToThoughts={onJumpToThoughts}
      />
    </div>
  )
}
