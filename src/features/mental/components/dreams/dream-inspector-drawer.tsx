"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Lightbulb,
  LoaderCircle,
  MessageSquarePlus,
  Moon,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react"
import { useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Button } from "@/components/ui/button"
import { DialogOverlay } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { formatDate, relativeDay } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"

import { useDeleteDreamEntry, useSaveDreamEntry } from "../../api/dreams"
import {
  autoTitleFromDream,
  buildDreamAiPrompt,
  DREAM_EMOTION_MAP,
  DREAM_FLAGS,
  type DreamCheckinSnapshot,
  type DreamContext,
  type DreamEntry,
  extractActionSuggestions,
} from "../../engine/dreams"

export type DreamInspectorTab = "story" | "ai"

const EMOTION_BADGE_TONE: Record<string, string> = {
  gain: "border-gain/40 bg-gain/12 text-gain",
  neon: "border-neon/40 bg-neon/12 text-neon",
  warn: "border-warn/40 bg-warn/12 text-warn",
  danger: "border-danger/40 bg-danger/12 text-danger",
  muted: "border-border/70 bg-muted/60 text-muted-foreground",
}

function formatRecordedTime(iso: string): string | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement("textarea")
      ta.value = text
      ta.style.position = "fixed"
      ta.style.opacity = "0"
      document.body.appendChild(ta)
      ta.focus()
      ta.select()
      const ok = document.execCommand("copy")
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}

function CheckinRow({ label, snap }: { label: string; snap: DreamCheckinSnapshot }) {
  const items = [
    snap.mood != null ? { k: "Umore", v: `${snap.mood}/5` } : null,
    snap.stress != null ? { k: "Stress", v: `${snap.stress}/5` } : null,
    snap.anxiety != null ? { k: "Ansia", v: `${snap.anxiety}/5` } : null,
    snap.rumination != null ? { k: "Rimuginio", v: `${snap.rumination}/5` } : null,
    snap.clarity != null ? { k: "Lucidità", v: `${snap.clarity}/5` } : null,
  ].filter((x): x is { k: string; v: string } => x !== null)

  if (items.length === 0) return null

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/40 pt-2.5 text-xs">
      <span className="font-medium text-muted-foreground">{label}</span>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-foreground">
        {items.map((it) => (
          <span key={it.k}>
            <span className="text-muted-foreground">{it.k} </span>
            {it.v}
          </span>
        ))}
      </div>
    </div>
  )
}

interface DreamInspectorDrawerProps {
  dream: DreamEntry | null
  context: DreamContext | null
  initialTab: DreamInspectorTab
  onClose: () => void
  onEdit: (dream: DreamEntry) => void
  onOpenCbtDialog: (dream: DreamEntry) => void
  onJumpToThoughts: () => void
}

export function DreamInspectorDrawer({
  dream,
  context,
  initialTab,
  onClose,
  onEdit,
  onOpenCbtDialog,
  onJumpToThoughts,
}: DreamInspectorDrawerProps) {
  return (
    <DialogPrimitive.Root open={Boolean(dream)} onOpenChange={(next) => !next && onClose()}>
      <DialogPrimitive.Portal>
        <DialogOverlay />
        <DialogPrimitive.Content
          data-slot="dream-inspector-drawer"
          className={cn(
            "fixed inset-x-0 bottom-0 top-auto z-50 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-border/70 bg-card text-card-foreground shadow-2xl outline-none overscroll-contain",
            "sm:inset-y-0 sm:left-auto sm:right-0 sm:h-dvh sm:max-h-dvh sm:max-w-xl sm:rounded-none sm:border-l sm:border-t-0",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-8 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=open]:slide-in-from-right-full sm:data-[state=open]:duration-300",
            "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-bottom-8 sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=closed]:slide-out-to-right-full sm:data-[state=closed]:duration-200",
          )}
        >
          <span
            aria-hidden
            className="pointer-events-none mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30 sm:hidden"
          />
          {dream && context && (
            <DrawerInner
              key={`${dream.id}-${initialTab}`}
              dream={dream}
              context={context}
              initialTab={initialTab}
              onClose={onClose}
              onEdit={onEdit}
              onOpenCbtDialog={onOpenCbtDialog}
              onJumpToThoughts={onJumpToThoughts}
            />
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function DrawerInner({
  dream,
  context,
  initialTab,
  onClose,
  onEdit,
  onOpenCbtDialog,
  onJumpToThoughts,
}: {
  dream: DreamEntry
  context: DreamContext
  initialTab: DreamInspectorTab
  onClose: () => void
  onEdit: (dream: DreamEntry) => void
  onOpenCbtDialog: (dream: DreamEntry) => void
  onJumpToThoughts: () => void
}) {
  const save = useSaveDreamEntry()
  const remove = useDeleteDreamEntry()

  const storyTabRef = useRef<HTMLButtonElement | null>(null)
  const aiTabRef = useRef<HTMLButtonElement | null>(null)

  const [activeTab, setActiveTab] = useState<DreamInspectorTab>(initialTab)
  const [includeBiometrics, setIncludeBiometrics] = useState(true)
  const [copied, setCopied] = useState(false)
  const [editingAnalysis, setEditingAnalysis] = useState(!dream.ai_analysis?.trim())
  const [analysisDraft, setAnalysisDraft] = useState(dream.ai_analysis ?? "")
  const [actionsDraft, setActionsDraft] = useState<string[]>(dream.action_items)
  const [newAction, setNewAction] = useState("")
  const [confirmDelete, setConfirmDelete] = useState(false)

  const emotionMeta = DREAM_EMOTION_MAP[dream.waking_emotion] ?? DREAM_EMOTION_MAP.confusione
  const activeFlags = DREAM_FLAGS.filter((f) => dream[f.key])
  const title = dream.title?.trim() || autoTitleFromDream(dream.content)
  const timeStr = formatRecordedTime(dream.recorded_at)
  const hasSavedAnalysis = Boolean(dream.ai_analysis?.trim())
  const hasAnalysisChanges = analysisDraft.trim() !== (dream.ai_analysis ?? "").trim()

  const hasBiometrics = Boolean(
    context.sleepHours != null ||
      context.sleepRecoveryScore != null ||
      context.hrvMs != null ||
      context.restingHr != null ||
      context.dayCheckin ||
      context.prevEveningCheckin,
  )

  const livePrompt = useMemo(
    () => buildDreamAiPrompt(dream, context, { includeBiometrics }),
    [dream, context, includeBiometrics],
  )

  const detectedSuggestions = useMemo(() => {
    if (!analysisDraft.trim()) return []
    const existing = new Set(actionsDraft.map((a) => a.trim().toLowerCase()))
    return extractActionSuggestions(analysisDraft).filter((s) => !existing.has(s.trim().toLowerCase()))
  }, [analysisDraft, actionsDraft])

  const handleTabKeyDown = (e: React.KeyboardEvent, current: DreamInspectorTab) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault()
      const next: DreamInspectorTab = current === "story" ? "ai" : "story"
      setActiveTab(next)
      if (next === "story") storyTabRef.current?.focus()
      else aiTabRef.current?.focus()
    }
  }

  const handleCopyPrompt = async () => {
    const ok = await copyText(livePrompt)
    if (ok) {
      setCopied(true)
      playSound("check")
      toast.success("Prompt copiato per Gemini", {
        description: includeBiometrics && hasBiometrics
          ? "Include racconto, sonno/HRV, check-in mentale e tag ricorrenti."
          : "Include racconto, emozione al risveglio ed eventuali tag ricorrenti.",
      })
      window.setTimeout(() => setCopied(false), 2500)
    } else {
      toast.error("Impossibile copiare negli appunti su questo browser.")
    }
  }

  const persistAnalysis = async (nextAnalysis: string, nextActions: string[], successMsg: string) => {
    try {
      await save.mutateAsync({
        id: dream.id,
        dream_date: dream.dream_date,
        recorded_at: dream.recorded_at,
        title: dream.title,
        content: dream.content,
        waking_emotion: dream.waking_emotion,
        emotion_intensity: dream.emotion_intensity,
        is_lucid: dream.is_lucid,
        has_multiple_awakenings: dream.has_multiple_awakenings,
        is_nightmare: dream.is_nightmare,
        is_recurring: dream.is_recurring,
        tags: dream.tags,
        ai_analysis: nextAnalysis.trim() || null,
        action_items: nextActions,
        linked_thought_id: dream.linked_thought_id,
      })
      playSound("check")
      toast.success(successMsg)
      if (nextAnalysis.trim()) setEditingAnalysis(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore durante il salvataggio")
    }
  }

  const handleAddAction = (text: string) => {
    const clean = text.trim().slice(0, 160)
    if (!clean) return
    if (actionsDraft.some((a) => a.toLowerCase() === clean.toLowerCase())) return
    if (actionsDraft.length >= 5) {
      toast.error("Puoi salvare fino a 5 spunti pratici per sogno.")
      return
    }
    const next = [...actionsDraft, clean]
    setActionsDraft(next)
    setNewAction("")
    void persistAnalysis(analysisDraft, next, "Spunto salvato")
  }

  const handleImportAllSuggestions = () => {
    const remaining = Math.max(0, 5 - actionsDraft.length)
    if (remaining === 0) {
      toast.error("Limite di 5 spunti già raggiunto.")
      return
    }
    const toAdd = detectedSuggestions.slice(0, remaining)
    if (toAdd.length === 0) return
    const next = [...actionsDraft, ...toAdd]
    setActionsDraft(next)
    void persistAnalysis(
      analysisDraft,
      next,
      toAdd.length === 1 ? "1 spunto importato" : `${toAdd.length} spunti importati`,
    )
  }

  const handleRemoveAction = (index: number) => {
    const next = actionsDraft.filter((_, i) => i !== index)
    setActionsDraft(next)
    void persistAnalysis(analysisDraft, next, "Spunto rimosso")
  }

  const handleDeleteConfirm = async () => {
    try {
      await remove.mutateAsync(dream.id)
      setConfirmDelete(false)
      onClose()
      toast.success("Sogno eliminato")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore durante l'eliminazione")
    }
  }

  return (
    <>
      {/* Header fisso */}
      <div className="shrink-0 border-b border-border/50 px-5 pb-3 pt-4 sm:pt-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                  EMOTION_BADGE_TONE[emotionMeta.tone] ?? EMOTION_BADGE_TONE.muted,
                )}
              >
                {emotionMeta.label} · {dream.emotion_intensity}/5
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                <Clock className="size-3" />
                {relativeDay(dream.dream_date)} ({formatDate(dream.dream_date)})
                {timeStr ? ` · ${timeStr}` : ""}
              </span>
            </div>

            <DialogPrimitive.Title className="font-display text-lg font-semibold leading-snug text-foreground">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Dettaglio completo del sogno, contesto biometrico e studio di analisi AI guidato in due step.
            </DialogPrimitive.Description>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(dream)}
              aria-label="Modifica sogno"
              className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Elimina sogno"
              className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-danger/15 hover:text-danger"
            >
              <Trash2 className="size-3.5" />
            </button>
            <DialogPrimitive.Close
              aria-label="Chiudi pannello"
              className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" />
            </DialogPrimitive.Close>
          </div>
        </div>

        {/* Tablist accessibile con indicatore underline (non solo colore) */}
        <div
          role="tablist"
          aria-label="Sezioni del sogno"
          className="mt-4 -mb-3 flex items-center gap-5 overflow-x-auto"
        >
          <button
            ref={storyTabRef}
            id="dream-tab-story"
            type="button"
            role="tab"
            aria-selected={activeTab === "story"}
            tabIndex={activeTab === "story" ? 0 : -1}
            onClick={() => setActiveTab("story")}
            onKeyDown={(e) => handleTabKeyDown(e, "story")}
            className={cn(
              "relative inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-3 text-xs font-semibold transition-colors focus-visible:outline-none",
              activeTab === "story"
                ? "border-neon text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <BookOpen className="size-3.5" />
            Racconto &amp; Biometria
          </button>

          <button
            ref={aiTabRef}
            id="dream-tab-ai"
            type="button"
            role="tab"
            aria-selected={activeTab === "ai"}
            tabIndex={activeTab === "ai" ? 0 : -1}
            onClick={() => setActiveTab("ai")}
            onKeyDown={(e) => handleTabKeyDown(e, "ai")}
            className={cn(
              "relative inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-3 text-xs font-semibold transition-colors focus-visible:outline-none",
              activeTab === "ai"
                ? "border-neon text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <Sparkles className="size-3.5" />
            Studio AI
            <span
              className={cn(
                "rounded-full border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold",
                hasSavedAnalysis
                  ? "border-gain/40 bg-gain/12 text-gain"
                  : "border-neon/40 bg-neon/12 text-neon",
              )}
            >
              {hasSavedAnalysis ? "Salvata" : "2 step"}
            </span>
          </button>
        </div>
      </div>

      {/* Body scorrevole */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        {/* TAB 1: Racconto & Biometria */}
        <div
          role="tabpanel"
          aria-labelledby="dream-tab-story"
          hidden={activeTab !== "story"}
          className="space-y-5"
        >
          {/* Racconto editoriale */}
          <section className="space-y-3">
            <p className="whitespace-pre-wrap text-sm leading-7 text-foreground/95">{dream.content}</p>

            {(activeFlags.length > 0 || dream.tags.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {activeFlags.map((flag) => (
                  <span
                    key={flag.key}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium",
                      flag.key === "is_nightmare"
                        ? "border-danger/40 bg-danger/10 text-danger"
                        : flag.key === "is_lucid"
                          ? "border-bia/40 bg-bia/10 text-bia"
                          : "border-warn/40 bg-warn/10 text-warn",
                    )}
                  >
                    {flag.shortLabel}
                  </span>
                ))}
                {dream.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-border/60 bg-background/50 px-2.5 py-0.5 text-[10.5px] font-medium text-muted-foreground"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Contesto biometrico notturno */}
          <section className="surface-inset space-y-3 rounded-2xl border border-border/50 p-4">
            <div className="flex items-center gap-2">
              <Activity className="size-3.5 text-neon" />
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Contesto Biometrico Notturno
              </h3>
            </div>

            {!hasBiometrics ? (
              <p className="text-xs text-muted-foreground">
                Nessun dato sonno o check-in registrato per questa data.
              </p>
            ) : (
              <>
                {(context.sleepHours != null ||
                  context.sleepRecoveryScore != null ||
                  context.hrvMs != null ||
                  context.restingHr != null) && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {context.sleepHours != null && (
                      <div className="rounded-xl border border-border/45 bg-background/45 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Sonno</p>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular text-foreground">
                          {context.sleepHours.toFixed(1)} h
                        </p>
                      </div>
                    )}
                    {context.sleepRecoveryScore != null && (
                      <div className="rounded-xl border border-border/45 bg-background/45 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Recupero</p>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular text-foreground">
                          {context.sleepRecoveryScore}/100
                        </p>
                      </div>
                    )}
                    {context.hrvMs != null && (
                      <div className="rounded-xl border border-border/45 bg-background/45 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">HRV</p>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular text-foreground">
                          {context.hrvMs} ms
                        </p>
                      </div>
                    )}
                    {context.restingHr != null && (
                      <div className="rounded-xl border border-border/45 bg-background/45 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">FC riposo</p>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular text-foreground">
                          {context.restingHr} bpm
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {context.dayCheckin && <CheckinRow label="Check-in del giorno" snap={context.dayCheckin} />}
                {context.prevEveningCheckin && (
                  <CheckinRow label="Sera precedente" snap={context.prevEveningCheckin} />
                )}
              </>
            )}

            {context.recurringTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-border/40 pt-2.5 text-[11px]">
                <Moon className="size-3 text-muted-foreground" />
                <span className="text-muted-foreground">Ricorrenti 30gg:</span>
                {context.recurringTags.map((t) => (
                  <span key={t} className="font-mono text-foreground">
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Ponte operativo */}
          <section className="grid gap-2.5 sm:grid-cols-2">
            <Button
              type="button"
              variant={hasSavedAnalysis ? "outline" : "default"}
              onClick={() => setActiveTab("ai")}
              className={cn(
                "h-10 justify-center gap-2 rounded-xl text-xs font-semibold",
                !hasSavedAnalysis && "bg-neon text-background hover:bg-neon/90",
              )}
            >
              <Sparkles className="size-3.5" />
              {hasSavedAnalysis ? "Apri analisi AI salvata" : "Avvia Studio AI"}
            </Button>

            {dream.linked_thought_id ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onClose()
                  onJumpToThoughts()
                }}
                className="h-10 justify-center gap-2 rounded-xl border-gain/40 bg-gain/10 text-xs font-semibold text-gain hover:bg-gain/15"
              >
                Vedi in Pensieri CBT
                <ArrowUpRight className="size-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenCbtDialog(dream)}
                className="h-10 justify-center gap-2 rounded-xl text-xs font-semibold"
              >
                <MessageSquarePlus className="size-3.5" />
                Trasforma in Pensiero CBT
              </Button>
            )}
          </section>
        </div>

        {/* TAB 2: Studio AI (2 step guidati) */}
        <div
          role="tabpanel"
          aria-labelledby="dream-tab-ai"
          hidden={activeTab !== "ai"}
          className="space-y-4"
        >
          {/* Step 1: Copia Prompt per Gemini */}
          <section className="surface-inset space-y-3.5 rounded-2xl border border-border/55 p-4">
            <div className="flex items-start gap-2.5">
              <span className="grid size-6 shrink-0 place-items-center rounded-full border border-neon/40 bg-neon/15 font-mono text-[11px] font-bold text-neon">
                1
              </span>
              <div>
                <h3 className="text-sm font-semibold text-foreground">Copia il prompt per Gemini</h3>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Prompt strutturato con approccio psicologico concreto e richiesta di 2–3 spunti operativi.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/45 bg-background/45 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-foreground">Includi sonno, HRV e check-in mentale</p>
                <p className="text-[10.5px] text-muted-foreground">
                  {hasBiometrics
                    ? "Dati biometrici del giorno pronti da allegare."
                    : "Nessun dato biometrico registrato per questa data."}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeBiometrics}
                aria-label="Includi sonno, HRV e check-in mentale nel prompt"
                onClick={() => setIncludeBiometrics((v) => !v)}
                className={cn(
                  "relative h-5 w-9 shrink-0 rounded-full border transition-colors",
                  includeBiometrics
                    ? "border-neon/60 bg-neon/25"
                    : "border-border/80 bg-muted",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-0.5 block size-3.5 rounded-full transition-transform",
                    includeBiometrics ? "left-4.5 bg-neon" : "left-0.5 bg-muted-foreground",
                  )}
                />
              </button>
            </div>

            <details className="group rounded-xl border border-border/45 bg-background/35">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-[11px] font-medium text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
                <span>Anteprima prompt</span>
                <ChevronDown className="size-3.5 transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap border-t border-border/40 bg-background/60 p-3 font-mono text-[10.5px] leading-relaxed text-muted-foreground">
                {livePrompt}
              </pre>
            </details>

            <Button
              type="button"
              onClick={handleCopyPrompt}
              className="h-10 w-full gap-2 rounded-xl bg-neon text-xs font-semibold text-background hover:bg-neon/90"
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Prompt copiato — incollalo in Gemini" : "Copia Prompt per Gemini"}
            </Button>
          </section>

          {/* Step 2: Incolla risposta e salva spunti */}
          <section className="surface-inset space-y-3.5 rounded-2xl border border-border/55 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-full border border-neon/40 bg-neon/15 font-mono text-[11px] font-bold text-neon">
                  2
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Incolla l&apos;interpretazione e salva gli spunti</h3>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Separata dal racconto grezzo, con estrazione rapida delle azioni pratiche.
                  </p>
                </div>
              </div>

              {hasSavedAnalysis && !editingAnalysis && (
                <button
                  type="button"
                  onClick={() => setEditingAnalysis(true)}
                  className="shrink-0 rounded-lg border border-border/60 bg-background/40 px-2.5 py-1 text-[10.5px] font-medium text-muted-foreground transition hover:text-foreground"
                >
                  Modifica testo
                </button>
              )}
            </div>

            {hasSavedAnalysis && !editingAnalysis ? (
              <div className="rounded-xl border border-border/45 bg-background/45 p-3.5">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                  {dream.ai_analysis}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <Textarea
                  value={analysisDraft}
                  onChange={(e) => setAnalysisDraft(e.target.value)}
                  placeholder="Incolla qui la risposta ricevuta da Gemini…"
                  aria-label="Testo dell'analisi AI"
                  className="min-h-[150px] resize-y rounded-xl border-border/70 bg-background/50 text-xs leading-relaxed"
                />
                <div className="flex items-center justify-end gap-2">
                  {hasSavedAnalysis && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setAnalysisDraft(dream.ai_analysis ?? "")
                        setEditingAnalysis(false)
                      }}
                      className="h-8 rounded-xl text-xs text-muted-foreground"
                    >
                      Annulla
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    disabled={save.isPending || !hasAnalysisChanges}
                    onClick={() => persistAnalysis(analysisDraft, actionsDraft, "Analisi AI salvata")}
                    className="h-8 gap-1.5 rounded-xl bg-neon px-3.5 text-xs font-semibold text-background hover:bg-neon/90"
                  >
                    {save.isPending ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <Check className="size-3.5" />
                    )}
                    Salva analisi
                  </Button>
                </div>
              </div>
            )}

            {/* Banner estrazione 1-clic spunti pratici */}
            {detectedSuggestions.length > 0 && (
              <div className="space-y-2 rounded-xl border border-neon/35 bg-neon/[0.07] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neon">
                    <Sparkles className="size-3.5" />
                    {detectedSuggestions.length === 1
                      ? "1 spunto pratico rilevato"
                      : `${detectedSuggestions.length} spunti pratici rilevati`}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleImportAllSuggestions}
                    disabled={save.isPending || actionsDraft.length >= 5}
                    className="h-7 gap-1 rounded-lg bg-neon px-2.5 text-[10.5px] font-semibold text-background hover:bg-neon/90"
                  >
                    <Plus className="size-3" />
                    Importa tutti
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {detectedSuggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleAddAction(s)}
                      className="inline-flex max-w-full items-center gap-1 rounded-lg border border-neon/30 bg-background/60 px-2.5 py-1 text-left text-[11px] text-foreground transition hover:border-neon/60 hover:bg-neon/10"
                    >
                      <Plus className="size-3 shrink-0 text-neon" />
                      <span className="truncate">{s}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Lista spunti & azioni pratiche salvate */}
            <div className="space-y-2 border-t border-border/40 pt-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  <Lightbulb className="size-3.5 text-warn" />
                  Spunti &amp; Azioni pratiche
                </span>
                <span className="font-mono text-muted-foreground">{actionsDraft.length}/5</span>
              </div>

              {actionsDraft.length > 0 && (
                <ul className="space-y-1.5">
                  {actionsDraft.map((item, idx) => (
                    <li
                      key={`${idx}-${item}`}
                      className="flex items-start justify-between gap-2 rounded-xl border border-border/45 bg-background/45 px-3 py-2 text-xs text-foreground"
                    >
                      <span className="leading-snug">{item}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAction(idx)}
                        aria-label="Rimuovi spunto"
                        className="mt-0.5 shrink-0 text-muted-foreground transition hover:text-danger"
                      >
                        <X className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex items-center gap-2 pt-0.5">
                <Input
                  value={newAction}
                  onChange={(e) => setNewAction(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleAddAction(newAction)
                    }
                  }}
                  placeholder="Aggiungi spunto manuale…"
                  disabled={actionsDraft.length >= 5}
                  maxLength={160}
                  className="h-8 rounded-lg border-border/60 bg-background/45 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!newAction.trim() || actionsDraft.length >= 5 || save.isPending}
                  onClick={() => handleAddAction(newAction)}
                  className="h-8 gap-1 rounded-lg px-2.5 text-xs"
                >
                  <Plus className="size-3.5" />
                  Salva
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Eliminare questo sogno?"
        description="Il racconto, l'analisi AI e gli spunti collegati verranno rimossi definitivamente."
        confirmLabel="Elimina"
        destructive
        onConfirm={handleDeleteConfirm}
      />
    </>
  )
}
