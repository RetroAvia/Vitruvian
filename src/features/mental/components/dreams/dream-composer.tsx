"use client"

import { Calendar, ChevronDown, LoaderCircle, Moon, Plus, RotateCcw, Save, Tag } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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

function formatDatePill(dateStr: string, timeStr: string): string {
  const parts = dateStr.split("-")
  if (parts.length !== 3) return `${dateStr} · ${timeStr}`
  return `${parts[2]}/${parts[1]} · ${timeStr}`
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

/** Ritorna true se è presente una bozza di sogno non ancora salvata in sessionStorage. */
export function hasSavedDreamDraft(): boolean {
  const saved = readDraft()
  if (!saved) return false
  return saved.content.trim().length > 0 || saved.title.trim().length > 0 || saved.tags.length > 0
}

const EMOTION_STYLES: Record<string, { active: string; idle: string; dot: string }> = {
  gain: {
    active: "border-gain/55 bg-gain/15 text-gain",
    idle: "border-border/60 bg-background/40 text-muted-foreground hover:border-gain/35 hover:text-foreground",
    dot: "bg-gain",
  },
  neon: {
    active: "border-neon/55 bg-neon/15 text-neon",
    idle: "border-border/60 bg-background/40 text-muted-foreground hover:border-neon/35 hover:text-foreground",
    dot: "bg-neon",
  },
  warn: {
    active: "border-warn/55 bg-warn/15 text-warn",
    idle: "border-border/60 bg-background/40 text-muted-foreground hover:border-warn/35 hover:text-foreground",
    dot: "bg-warn",
  },
  danger: {
    active: "border-danger/55 bg-danger/15 text-danger",
    idle: "border-border/60 bg-background/40 text-muted-foreground hover:border-danger/35 hover:text-foreground",
    dot: "bg-danger",
  },
  muted: {
    active: "border-bia/50 bg-bia/15 text-bia",
    idle: "border-border/60 bg-background/40 text-muted-foreground hover:border-bia/35 hover:text-foreground",
    dot: "bg-bia",
  },
}

interface DreamComposerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  customTags: string[]
  editingDream?: DreamEntry | null
  onSaved?: (saved: DreamEntry) => void
}

export function DreamComposerDialog({
  open,
  onOpenChange,
  customTags,
  editingDream = null,
  onSaved,
}: DreamComposerDialogProps) {
  const save = useSaveDreamEntry()
  const isEditing = Boolean(editingDream)
  const contentRef = useRef<HTMLTextAreaElement | null>(null)

  const [form, setForm] = useState<DreamDraft>(defaultDraft)
  const [dateEditOpen, setDateEditOpen] = useState(false)
  const [newTag, setNewTag] = useState("")
  const [draftRestored, setDraftRestored] = useState(false)
  const [shouldOpenDetails, setShouldOpenDetails] = useState(false)

  // Inizializza il form ad ogni apertura della modale
  useEffect(() => {
    if (!open) return
    setDateEditOpen(false)
    setNewTag("")
    if (editingDream) {
      const hasDetails =
        editingDream.tags.length > 0 ||
        editingDream.is_lucid ||
        editingDream.has_multiple_awakenings ||
        editingDream.is_nightmare ||
        editingDream.is_recurring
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
      setShouldOpenDetails(hasDetails)
      setDraftRestored(false)
      return
    }

    const saved = readDraft()
    if (saved && (saved.content.trim().length > 0 || saved.title.trim().length > 0 || saved.tags.length > 0)) {
      setForm(saved)
      setDraftRestored(true)
      setShouldOpenDetails(
        saved.tags.length > 0 ||
          saved.is_lucid ||
          saved.has_multiple_awakenings ||
          saved.is_nightmare ||
          saved.is_recurring,
      )
    } else {
      setForm(defaultDraft())
      setDraftRestored(false)
      setShouldOpenDetails(false)
    }
  }, [open, editingDream])

  // Focus fluido sulla textarea appena si apre la modale
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      contentRef.current?.focus()
    }, 60)
    return () => window.clearTimeout(timer)
  }, [open])

  // Auto-salvataggio bozza in creazione
  useEffect(() => {
    if (!open || isEditing) return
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
  }, [form, open, isEditing])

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

  const optionalCount = useMemo(() => {
    let n = form.tags.length
    if (form.is_lucid) n += 1
    if (form.has_multiple_awakenings) n += 1
    if (form.is_nightmare) n += 1
    if (form.is_recurring) n += 1
    return n
  }, [form])

  const hasDraftContent =
    form.content.trim().length > 0 ||
    form.title.trim().length > 0 ||
    form.tags.length > 0 ||
    form.is_lucid ||
    form.has_multiple_awakenings ||
    form.is_nightmare ||
    form.is_recurring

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

  const handleClearDraft = () => {
    clearDraft()
    setForm(defaultDraft())
    setDraftRestored(false)
    setNewTag("")
    setDateEditOpen(false)
    contentRef.current?.focus()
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
      } else {
        clearDraft()
        setDraftRestored(false)
        toast.success("Sogno salvato", {
          description: "Apri lo Studio AI dal drawer per generare l'analisi con Gemini.",
        })
      }
      onOpenChange(false)
      onSaved?.(saved)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore durante il salvataggio del sogno")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl">
        <form onSubmit={handleSubmit} className="flex max-h-[88dvh] flex-col">
          {/* Header pulito con pill Data/Ora espandibile al clic */}
          <DialogHeader className="border-b border-border/50 px-5 pb-3.5 pt-5 pr-12">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-neon/12 text-neon ring-1 ring-inset ring-neon/25">
                  <Moon className="size-4" />
                </span>
                <div>
                  <DialogTitle className="text-base font-semibold">
                    {isEditing ? "Modifica sogno" : "Nuovo sogno"}
                  </DialogTitle>
                  <DialogDescription className="mt-0.5 text-[11px]">
                    {isEditing
                      ? "Aggiorna racconto, emozione o dettagli."
                      : draftRestored
                        ? "Bozza recuperata automaticamente."
                        : "Cattura rapida al risveglio in 30 secondi."}
                  </DialogDescription>
                </div>
              </div>

              <button
                type="button"
                aria-expanded={dateEditOpen}
                onClick={() => setDateEditOpen((v) => !v)}
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-background/50 px-2.5 font-mono text-[11px] text-muted-foreground transition hover:border-neon/45 hover:text-foreground"
              >
                <Calendar className="size-3" />
                {formatDatePill(form.dream_date, form.time)}
              </button>
            </div>

            {dateEditOpen && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="date"
                  aria-label="Data del sogno"
                  value={form.dream_date}
                  onChange={(e) => setForm((p) => ({ ...p, dream_date: e.target.value }))}
                  className="h-8 rounded-lg border border-border/70 bg-background/60 px-2.5 font-mono text-[11px] text-foreground focus:border-neon/60 focus:outline-none"
                />
                <input
                  type="time"
                  aria-label="Ora di registrazione"
                  value={form.time}
                  onChange={(e) => setForm((p) => ({ ...p, time: e.target.value }))}
                  className="h-8 rounded-lg border border-border/70 bg-background/60 px-2.5 font-mono text-[11px] text-foreground focus:border-neon/60 focus:outline-none"
                />
              </div>
            )}
          </DialogHeader>

          {/* Body scorrevole */}
          <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
            {/* Titolo breve opzionale */}
            <div>
              <Label htmlFor="dream-modal-title" className="sr-only">
                Titolo breve
              </Label>
              <Input
                id="dream-modal-title"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Titolo breve (opzionale — auto-generato se vuoto)"
                maxLength={90}
                className="h-9 rounded-xl border-border/60 bg-background/40 text-sm font-medium placeholder:text-muted-foreground/70"
              />
            </div>

            {/* Racconto principale */}
            <div className="space-y-1.5">
              <Label htmlFor="dream-modal-content" className="sr-only">
                Racconto del sogno
              </Label>
              <Textarea
                ref={contentRef}
                id="dream-modal-content"
                value={form.content}
                onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
                placeholder="Scrivi liberamente o per punti cosa ricordi, anche frammenti sparsi…"
                className="min-h-[140px] resize-y rounded-xl border-border/70 bg-background/50 text-sm leading-relaxed"
              />
            </div>

            {/* Emozione al risveglio */}
            <div className="space-y-2">
              <span className="block text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                Emozione al risveglio
              </span>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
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
                        "flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-all active:scale-95",
                        active ? styles.active : styles.idle,
                      )}
                    >
                      <span aria-hidden className={cn("size-2 rounded-full", styles.dot)} />
                      {em.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Intensità 1-5 segmentata */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium uppercase tracking-[0.1em] text-muted-foreground">
                  Intensità
                </span>
                <span className="font-mono font-semibold text-foreground">{form.emotion_intensity}/5</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => {
                  const active = form.emotion_intensity === n
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setForm((p) => ({ ...p, emotion_intensity: n }))}
                      className={cn(
                        "h-9 rounded-xl border font-mono text-xs font-semibold transition-all active:scale-95",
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

            {/* Dettagli opzionali con disclosure nativo <details> */}
            <details
              key={`${open ? "open" : "closed"}-${editingDream?.id ?? "new"}-${shouldOpenDetails ? "d1" : "d0"}`}
              open={shouldOpenDetails}
              className="group surface-inset rounded-xl border border-border/50"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium text-foreground select-none [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2">
                  <Tag className="size-3.5 text-muted-foreground" />
                  Dettagli opzionali (Qualità &amp; Tag)
                  {optionalCount > 0 && (
                    <span className="rounded-full bg-neon/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neon">
                      {optionalCount}
                    </span>
                  )}
                </span>
                <ChevronDown className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
              </summary>

              <div className="space-y-4 border-t border-border/50 px-3.5 pb-3.5 pt-3">
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Qualità / Frammentazione
                  </span>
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
                      placeholder="Aggiungi tag personalizzato…"
                      maxLength={32}
                      className="h-8 max-w-[230px] rounded-lg border-border/70 bg-background/50 text-xs"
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
            </details>
          </div>

          {/* Footer fisso */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 px-5 py-3.5">
            <div>
              {!isEditing && hasDraftContent && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleClearDraft}
                  className="h-9 gap-1.5 rounded-xl px-2.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="size-3.5" />
                  Svuota bozza
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                className="h-9 rounded-xl px-3 text-xs text-muted-foreground"
              >
                Annulla
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={save.isPending || !form.content.trim()}
                className="h-9 gap-1.5 rounded-xl bg-neon px-4 text-xs font-semibold text-background hover:bg-neon/90"
              >
                {save.isPending ? <LoaderCircle className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                {isEditing ? "Salva modifiche" : "Salva sogno"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
