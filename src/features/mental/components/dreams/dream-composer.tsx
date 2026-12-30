"use client"

import { ChevronDown, ChevronUp, LoaderCircle, Moon, Plus, RotateCcw, Save, Tag, X } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"

import { useSaveDreamEntry } from "../../api/dreams"
import {
  DREAM_EMOTIONS,
  DREAM_FLAGS,
  DREAM_TAG_PRESETS,
  type DreamEmotionId,
  type DreamEntry,
  type DreamFlagKey,
} from "../../engine/dreams"

const DRAFT_KEY = "vitruvian:dream-draft"

interface DreamDraft {
  dream_date: string
  time: string
  title: string
  content: string
  waking_emotion: DreamEmotionId
  emotion_intensity: number
  is_lucid: boolean
  has_multiple_awakenings: boolean
  is_nightmare: boolean
  is_recurring: boolean
  tags: string[]
}

function currentTimeHHMM(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function isoTimeHHMM(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return currentTimeHHMM()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function buildRecordedAt(dateStr: string, timeStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number)
  const [hh, mm] = timeStr.split(":").map(Number)
  const dt = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, hh ?? 7, mm ?? 0, 0, 0)
  return Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString()
}

function defaultDraft(): DreamDraft {
  return {
    dream_date: todayISO(),
    time: currentTimeHHMM(),
    title: "",
    content: "",
    waking_emotion: "calma",
    emotion_intensity: 3,
    is_lucid: false,
    has_multiple_awakenings: false,
    is_nightmare: false,
    is_recurring: false,
    tags: [],
  }
}

function readDraft(): DreamDraft | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<DreamDraft>
    if (!parsed || typeof parsed !== "object") return null
    const base = defaultDraft()
    return {
      ...base,
      ...parsed,
      tags: Array.isArray(parsed.tags) ? parsed.tags.filter((t): t is string => typeof t === "string") : [],
    }
  } catch {
    return null
  }
}

function writeDraft(draft: DreamDraft) {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // ignore storage errors
  }
}

function clearDraft() {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    // ignore storage errors
  }
}

const EMOTION_STYLES: Record<string, { active: string; idle: string }> = {
  gain: {
    active: "border-gain/55 bg-gain/15 text-gain",
    idle: "border-border/60 bg-background/40 text-muted-foreground hover:border-gain/35 hover:text-foreground",
  },
  neon: {
    active: "border-neon/55 bg-neon/15 text-neon",
    idle: "border-border/60 bg-background/40 text-muted-foreground hover:border-neon/35 hover:text-foreground",
  },
  warn: {
    active: "border-warn/55 bg-warn/15 text-warn",
    idle: "border-border/60 bg-background/40 text-muted-foreground hover:border-warn/35 hover:text-foreground",
  },
  danger: {
    active: "border-danger/55 bg-danger/15 text-danger",
    idle: "border-border/60 bg-background/40 text-muted-foreground hover:border-danger/35 hover:text-foreground",
  },
  muted: {
    active: "border-bia/50 bg-bia/15 text-bia",
    idle: "border-border/60 bg-background/40 text-muted-foreground hover:border-bia/35 hover:text-foreground",
  },
}

interface DreamComposerProps {
  customTags: string[]
  editingDream?: DreamEntry | null
  onCancelEdit?: () => void
  onSaved?: (dream: DreamEntry) => void
}

export function DreamComposer({ customTags, editingDream = null, onCancelEdit, onSaved }: DreamComposerProps) {
  const save = useSaveDreamEntry()
  const isEditing = Boolean(editingDream)

  const [form, setForm] = useState<DreamDraft>(defaultDraft)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [newTag, setNewTag] = useState("")
  const [draftRestored, setDraftRestored] = useState(false)

  // Carica sogno in modifica oppure ripristina bozza sessionStorage al mount
  useEffect(() => {
    if (editingDream) {
      setForm({
        dream_date: editingDream.dream_date,
        time: isoTimeHHMM(editingDream.recorded_at),
        title: editingDream.title ?? "",
        content: editingDream.content,
        waking_emotion: editingDream.waking_emotion,
        emotion_intensity: editingDream.emotion_intensity,
        is_lucid: editingDream.is_lucid,
        has_multiple_awakenings: editingDream.has_multiple_awakenings,
        is_nightmare: editingDream.is_nightmare,
        is_recurring: editingDream.is_recurring,
        tags: [...editingDream.tags],
      })
      setDetailsOpen(true)
      setDraftRestored(false)
      return
    }
    const saved = readDraft()
    if (saved && (saved.content.trim().length > 0 || saved.title.trim().length > 0 || saved.tags.length > 0)) {
      setForm(saved)
      setDraftRestored(true)
      if (saved.title.trim() || saved.tags.length > 0 || saved.is_lucid || saved.has_multiple_awakenings || saved.is_nightmare || saved.is_recurring) {
        setDetailsOpen(true)
      }
    } else {
      setForm(defaultDraft())
      setDraftRestored(false)
    }
  }, [editingDream])

  // Auto-salvataggio bozza (solo modalità creazione)
  useEffect(() => {
    if (isEditing) return
    const hasContent =
      form.content.trim().length > 0 ||
      form.title.trim().length > 0 ||
      form.tags.length > 0 ||
      form.is_lucid ||
      form.has_multiple_awakenings ||
      form.is_nightmare ||
      form.is_recurring
    if (hasContent) {
      writeDraft(form)
    } else {
      clearDraft()
    }
  }, [form, isEditing])

  const allQuickTags = useMemo(() => {
    const seen = new Set<string>()
    const list: string[] = []
    for (const t of [...DREAM_TAG_PRESETS, ...customTags, ...form.tags]) {
      const clean = t.trim()
      if (!clean) continue
      const key = clean.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      list.push(clean)
    }
    return list
  }, [customTags, form.tags])

  const activeDetailsCount = useMemo(() => {
    let n = 0
    if (form.title.trim()) n += 1
    if (form.is_lucid) n += 1
    if (form.has_multiple_awakenings) n += 1
    if (form.is_nightmare) n += 1
    if (form.is_recurring) n += 1
    n += form.tags.length
    return n
  }, [form])

  const toggleFlag = (key: DreamFlagKey) => {
    setForm((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const toggleTag = (tag: string) => {
    const lower = tag.toLowerCase()
    setForm((prev) => {
      const exists = prev.tags.some((t) => t.toLowerCase() === lower)
      return {
        ...prev,
        tags: exists ? prev.tags.filter((t) => t.toLowerCase() !== lower) : [...prev.tags, tag],
      }
    })
  }

  const handleAddCustomTag = () => {
    const clean = newTag.trim().slice(0, 32)
    if (!clean) return
    setForm((prev) => {
      if (prev.tags.some((t) => t.toLowerCase() === clean.toLowerCase())) return prev
      return { ...prev, tags: [...prev.tags, clean] }
    })
    setNewTag("")
  }

  const handleReset = () => {
    if (isEditing) {
      onCancelEdit?.()
      return
    }
    clearDraft()
    setForm(defaultDraft())
    setDraftRestored(false)
    setNewTag("")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.content.trim()) {
      toast.error("Scrivi almeno qualche parola del sogno prima di salvare.")
      return
    }
    try {
      const saved = await save.mutateAsync({
        id: editingDream?.id,
        dream_date: form.dream_date,
        recorded_at: buildRecordedAt(form.dream_date, form.time),
        title: form.title.trim() || null,
        content: form.content.trim(),
        waking_emotion: form.waking_emotion,
        emotion_intensity: form.emotion_intensity,
        is_lucid: form.is_lucid,
        has_multiple_awakenings: form.has_multiple_awakenings,
        is_nightmare: form.is_nightmare,
        is_recurring: form.is_recurring,
        tags: form.tags,
        ...(editingDream
          ? {
              ai_analysis: editingDream.ai_analysis,
              action_items: editingDream.action_items,
              linked_thought_id: editingDream.linked_thought_id,
            }
          : {}),
      })
      playSound("check")
      if (isEditing) {
        toast.success("Sogno aggiornato")
        onCancelEdit?.()
      } else {
        clearDraft()
        setForm(defaultDraft())
        setDraftRestored(false)
        setDetailsOpen(false)
        toast.success("Sogno salvato", {
          description: "Puoi subito copiare il prompt per l'analisi AI dalla scheda sotto.",
        })
      }
      onSaved?.(saved)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore durante il salvataggio del sogno")
    }
  }

  return (
    <GlassCard accent={isEditing ? "warn" : "neon"} className="p-4 sm:p-5">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Header: titolo + data/ora precompilate */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-neon/12 text-neon ring-1 ring-inset ring-neon/25">
              <Moon className="size-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-semibold text-foreground sm:text-base">
                {isEditing ? "Modifica sogno" : "Registra al risveglio"}
              </h2>
              <p className="text-[11px] text-muted-foreground">
                {isEditing
                  ? "Aggiorna racconto, emozione o tag tematici."
                  : draftRestored
                    ? "Bozza recuperata automaticamente: continua o salva."
                    : "Cattura rapida 30–60s: racconto, emozione e salva."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Data del sogno"
              value={form.dream_date}
              onChange={(e) => setForm((p) => ({ ...p, dream_date: e.target.value }))}
              className="h-8 rounded-lg border border-border/70 bg-background/60 px-2 font-mono text-[11px] text-foreground focus:border-neon/60 focus:outline-none"
            />
            <input
              type="time"
              aria-label="Ora di registrazione"
              value={form.time}
              onChange={(e) => setForm((p) => ({ ...p, time: e.target.value }))}
              className="h-8 rounded-lg border border-border/70 bg-background/60 px-2 font-mono text-[11px] text-foreground focus:border-neon/60 focus:outline-none"
            />
          </div>
        </div>

        {/* Racconto del sogno */}
        <div className="space-y-1.5">
          <Label htmlFor="dream-content" className="text-xs font-medium text-foreground">
            Racconto del sogno
          </Label>
          <Textarea
            id="dream-content"
            value={form.content}
            onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
            placeholder="Scrivi liberamente o per punti cosa ricordi, anche frammenti sparsi…"
            rows={4}
            className="min-h-[104px] resize-y rounded-xl border-border/70 bg-background/50 text-sm leading-relaxed"
          />
        </div>

        {/* Emozione al risveglio + Intensità 1-5 */}
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-muted-foreground">Emozione dominante al risveglio</span>
            <div className="flex flex-wrap gap-1.5">
              {DREAM_EMOTIONS.map((em) => {
                const active = form.waking_emotion === em.id
                const styles = EMOTION_STYLES[em.tone] ?? EMOTION_STYLES.muted!
                return (
                  <button
                    key={em.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setForm((p) => ({ ...p, waking_emotion: em.id }))}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-medium transition-all active:scale-95",
                      active ? styles.active : styles.idle,
                    )}
                  >
                    {em.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-muted-foreground">Intensità (1–5)</span>
            <div className="inline-flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => {
                const active = form.emotion_intensity === n
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setForm((p) => ({ ...p, emotion_intensity: n }))}
                    className={cn(
                      "size-8 rounded-lg border font-mono text-xs font-semibold transition-all active:scale-95",
                      active
                        ? n <= 2
                          ? "border-gain/55 bg-gain/18 text-gain"
                          : n >= 4
                            ? "border-warn/55 bg-warn/18 text-warn"
                            : "border-neon/55 bg-neon/18 text-neon"
                        : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {n}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Dettagli opzionali espandibili */}
        <div className="surface-inset rounded-xl border border-border/50">
          <button
            type="button"
            onClick={() => setDetailsOpen((o) => !o)}
            aria-expanded={detailsOpen}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-foreground"
          >
            <span className="flex items-center gap-2">
              <Tag className="size-3.5 text-muted-foreground" />
              Dettagli opzionali (Titolo, Qualità, Tag)
              {activeDetailsCount > 0 && (
                <span className="rounded-full bg-neon/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neon">
                  {activeDetailsCount}
                </span>
              )}
            </span>
            {detailsOpen ? (
              <ChevronUp className="size-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="size-4 text-muted-foreground" />
            )}
          </button>

          {detailsOpen && (
            <div className="space-y-4 border-t border-border/50 px-3.5 pb-3.5 pt-3">
              {/* Titolo breve opzionale */}
              <div className="space-y-1.5">
                <Label htmlFor="dream-title" className="text-[11px] font-medium text-muted-foreground">
                  Titolo breve
                </Label>
                <Input
                  id="dream-title"
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Opzionale — generato dalle prime parole"
                  maxLength={90}
                  className="h-9 rounded-xl border-border/70 bg-background/50 text-xs"
                />
              </div>

              {/* Flag di qualità / frammentazione */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-muted-foreground">Qualità / Frammentazione</span>
                <div className="flex flex-wrap gap-1.5">
                  {DREAM_FLAGS.map((flag) => {
                    const active = form[flag.key]
                    return (
                      <button
                        key={flag.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleFlag(flag.key)}
                        className={cn(
                          "rounded-full border px-3 py-1.5 text-xs font-medium transition-all active:scale-95",
                          active
                            ? flag.key === "is_nightmare"
                              ? "border-danger/55 bg-danger/15 text-danger"
                              : flag.key === "is_lucid"
                                ? "border-bia/55 bg-bia/15 text-bia"
                                : "border-warn/55 bg-warn/15 text-warn"
                            : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {flag.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Tag tematici preset + custom memorizzati + inline add */}
              <div className="space-y-2">
                <span className="block text-[11px] font-medium text-muted-foreground">Tag tematici</span>
                <div className="flex flex-wrap gap-1.5">
                  {allQuickTags.map((tag) => {
                    const active = form.tags.some((t) => t.toLowerCase() === tag.toLowerCase())
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTag(tag)}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all active:scale-95",
                          active
                            ? "border-neon/55 bg-neon/15 text-neon"
                            : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        #{tag}
                      </button>
                    )
                  })}
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <Input
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleAddCustomTag()
                      }
                    }}
                    placeholder="Nuovo tag personalizzato…"
                    maxLength={32}
                    className="h-8 max-w-[240px] rounded-lg border-border/70 bg-background/50 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleAddCustomTag}
                    disabled={!newTag.trim()}
                    className="h-8 gap-1 rounded-lg px-2.5 text-xs"
                  >
                    <Plus className="size-3.5" />
                    Aggiungi
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer azioni */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            {(isEditing || form.content.trim().length > 0 || form.title.trim().length > 0 || form.tags.length > 0) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleReset}
                className="h-9 gap-1.5 rounded-xl text-xs text-muted-foreground"
              >
                {isEditing ? <X className="size-3.5" /> : <RotateCcw className="size-3.5" />}
                {isEditing ? "Annulla modifica" : "Svuota bozza"}
              </Button>
            )}
          </div>

          <Button
            type="submit"
            size="sm"
            disabled={save.isPending || !form.content.trim()}
            className="h-9 gap-1.5 rounded-xl px-4 text-xs font-semibold"
          >
            {save.isPending ? <LoaderCircle className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            {isEditing ? "Salva modifiche" : "Salva sogno"}
          </Button>
        </div>
      </form>
    </GlassCard>
  )
}
