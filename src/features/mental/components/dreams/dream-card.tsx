"use client"

import {
  Activity,
  ArrowUpRight,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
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
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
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
  type DreamContext,
  type DreamEntry,
  extractActionSuggestions,
} from "../../engine/dreams"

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

interface DreamCardProps {
  dream: DreamEntry
  context: DreamContext
  onEdit: (dream: DreamEntry) => void
  onOpenCbtDialog: (dream: DreamEntry) => void
  onJumpToThoughts: () => void
}

export function DreamCard({ dream, context, onEdit, onOpenCbtDialog, onJumpToThoughts }: DreamCardProps) {
  const save = useSaveDreamEntry()
  const remove = useDeleteDreamEntry()

  const [expandedText, setExpandedText] = useState(false)
  const [analysisOpen, setAnalysisOpen] = useState(Boolean(dream.ai_analysis || dream.action_items.length > 0))
  const [analysisDraft, setAnalysisDraft] = useState(dream.ai_analysis ?? "")
  const [actionsDraft, setActionsDraft] = useState<string[]>(dream.action_items)
  const [newAction, setNewAction] = useState("")
  const [copied, setCopied] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const emotionMeta = DREAM_EMOTION_MAP[dream.waking_emotion] ?? DREAM_EMOTION_MAP.confusione
  const activeFlags = DREAM_FLAGS.filter((f) => dream[f.key])
  const title = dream.title?.trim() || autoTitleFromDream(dream.content)
  const timeStr = formatRecordedTime(dream.recorded_at)
  const isLong = dream.content.length > 260
  const hasAnalysisChanges = analysisDraft.trim() !== (dream.ai_analysis ?? "").trim()

  const detectedSuggestions = useMemo(() => {
    if (!analysisDraft.trim()) return []
    const existing = new Set(actionsDraft.map((a) => a.trim().toLowerCase()))
    return extractActionSuggestions(analysisDraft).filter((s) => !existing.has(s.trim().toLowerCase()))
  }, [analysisDraft, actionsDraft])

  const handleCopyPrompt = async () => {
    const prompt = buildDreamAiPrompt(dream, context)
    const ok = await copyText(prompt)
    if (ok) {
      setCopied(true)
      playSound("check")
      toast.success("Prompt copiato per l'analisi AI", {
        description: "Include sogno, sonno/HRV, check-in mentale e tag ricorrenti. Incollalo in Gemini.",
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
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore durante il salvataggio")
    }
  }

  const handleImportSuggestions = async () => {
    if (detectedSuggestions.length === 0) return
    const merged = [...actionsDraft, ...detectedSuggestions].slice(0, 5)
    setActionsDraft(merged)
    await persistAnalysis(analysisDraft, merged, `Importati ${detectedSuggestions.length} spunti pratici`)
  }

  const handleAddAction = async () => {
    const clean = newAction.trim()
    if (!clean) return
    const next = [...actionsDraft, clean].slice(0, 5)
    setActionsDraft(next)
    setNewAction("")
    await persistAnalysis(analysisDraft, next, "Spunto pratico aggiunto")
  }

  const handleRemoveAction = async (idx: number) => {
    const next = actionsDraft.filter((_, i) => i !== idx)
    setActionsDraft(next)
    await persistAnalysis(analysisDraft, next, "Spunto rimosso")
  }

  const handleDelete = async () => {
    try {
      await remove.mutateAsync(dream.id)
      setConfirmDelete(false)
      toast.success("Sogno eliminato")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore durante l'eliminazione")
    }
  }

  const hasContext =
    context.sleepHours != null ||
    context.hrvMs != null ||
    context.restingHr != null ||
    context.dayCheckin != null ||
    context.prevEveningCheckin != null

  return (
    <GlassCard className="space-y-3.5 p-4 sm:p-5">
      {/* Header: Titolo, Data/Ora, Emozione + Azioni Modifica/Elimina */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-semibold leading-snug text-foreground sm:text-base">{title}</h3>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                EMOTION_BADGE_TONE[emotionMeta.tone] ?? EMOTION_BADGE_TONE.muted,
              )}
            >
              {emotionMeta.label} · {dream.emotion_intensity}/5
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-mono">
              <Clock className="size-3" />
              {relativeDay(dream.dream_date)} ({formatDate(dream.dream_date, "short")})
              {timeStr ? ` · ${timeStr}` : ""}
            </span>
            {activeFlags.map((flag) => (
              <span
                key={flag.key}
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                  flag.key === "is_nightmare"
                    ? "border-danger/35 bg-danger/10 text-danger"
                    : flag.key === "is_lucid"
                      ? "border-bia/35 bg-bia/10 text-bia"
                      : "border-warn/35 bg-warn/10 text-warn",
                )}
              >
                {flag.label}
              </span>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(dream)}
            aria-label="Modifica sogno"
            className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            aria-label="Elimina sogno"
            className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-danger/12 hover:text-danger"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Racconto grezzo del sogno */}
      <div className="space-y-1.5">
        <p className={cn("whitespace-pre-line text-sm leading-relaxed text-foreground/95", !expandedText && isLong && "line-clamp-4")}>
          {dream.content}
        </p>
        {isLong && (
          <button
            type="button"
            onClick={() => setExpandedText((v) => !v)}
            className="text-[11px] font-medium text-neon hover:underline"
          >
            {expandedText ? "Mostra meno" : "Mostra tutto"}
          </button>
        )}
      </div>

      {/* Tag tematici */}
      {dream.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {dream.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-border/60 bg-muted/50 px-2.5 py-0.5 text-[10.5px] font-medium text-muted-foreground"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      {/* Striscia Contesto Vitruvian (live join per data) */}
      {hasContext && (
        <div className="surface-inset flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-3 py-2 text-[11px] text-muted-foreground">
          {(context.sleepHours != null || context.hrvMs != null || context.restingHr != null) && (
            <span className="inline-flex items-center gap-1.5">
              <Moon className="size-3 text-neon" />
              <span className="font-mono text-foreground/90">
                {context.sleepHours != null ? `${context.sleepHours.toFixed(1)}h` : "—"}
                {context.hrvMs != null ? ` · HRV ${context.hrvMs}ms` : ""}
                {context.restingHr != null ? ` · FC ${context.restingHr}` : ""}
              </span>
            </span>
          )}
          {context.dayCheckin && (
            <span className="inline-flex items-center gap-1.5">
              <Brain className="size-3 text-bia" />
              <span>
                Check-in giorno:{" "}
                <strong className="font-mono font-medium text-foreground/90">
                  {[
                    context.dayCheckin.stress != null ? `Stress ${context.dayCheckin.stress}/5` : null,
                    context.dayCheckin.anxiety != null ? `Ansia ${context.dayCheckin.anxiety}/5` : null,
                    context.dayCheckin.rumination != null ? `Rim. ${context.dayCheckin.rumination}/5` : null,
                    context.dayCheckin.mood != null && context.dayCheckin.stress == null && context.dayCheckin.anxiety == null
                      ? `Umore ${context.dayCheckin.mood}/5`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Registrato"}
                </strong>
              </span>
            </span>
          )}
          {context.prevEveningCheckin && (
            <span className="inline-flex items-center gap-1.5">
              <Activity className="size-3 text-warn" />
              <span>
                Sera prima:{" "}
                <strong className="font-mono font-medium text-foreground/90">
                  {[
                    context.prevEveningCheckin.stress != null ? `Stress ${context.prevEveningCheckin.stress}/5` : null,
                    context.prevEveningCheckin.rumination != null ? `Rim. ${context.prevEveningCheckin.rumination}/5` : null,
                    context.prevEveningCheckin.mood != null &&
                    context.prevEveningCheckin.stress == null &&
                    context.prevEveningCheckin.rumination == null
                      ? `Umore ${context.prevEveningCheckin.mood}/5`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Registrato"}
                </strong>
              </span>
            </span>
          )}
        </div>
      )}

      {/* Barra azioni primarie */}
      <div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-3">
        <Button
          type="button"
          size="sm"
          onClick={() => void handleCopyPrompt()}
          className={cn(
            "h-9 gap-1.5 rounded-xl text-xs font-semibold",
            copied ? "bg-gain/20 text-gain hover:bg-gain/25 border border-gain/40" : "",
          )}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Prompt copiato" : "Copia Prompt per Analisi AI"}
        </Button>

        {dream.linked_thought_id ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onJumpToThoughts}
            className="h-9 gap-1.5 rounded-xl border-gain/35 bg-gain/10 text-xs font-medium text-gain hover:bg-gain/15"
          >
            <Check className="size-3.5" />
            Collegato a Pensiero CBT
            <ArrowUpRight className="size-3.5" />
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onOpenCbtDialog(dream)}
            className="h-9 gap-1.5 rounded-xl text-xs font-medium"
          >
            <MessageSquarePlus className="size-3.5 text-warn" />
            Trasforma in Pensiero CBT
          </Button>
        )}

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setAnalysisOpen((o) => !o)}
          aria-expanded={analysisOpen}
          className="ml-auto h-9 gap-1.5 rounded-xl text-xs text-muted-foreground hover:text-foreground"
        >
          <Sparkles className="size-3.5 text-bia" />
          Analisi &amp; Insight
          {actionsDraft.length > 0 && (
            <span className="rounded-full bg-bia/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-bia">
              {actionsDraft.length}
            </span>
          )}
          {analysisOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </Button>
      </div>

      {/* Sezione separata Analisi & Insight */}
      {analysisOpen && (
        <div className="surface-inset space-y-3.5 rounded-2xl border border-border/55 p-3.5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-bia">
                <Sparkles className="size-3" />
                Interpretazione AI (separata dal racconto)
              </span>
              {hasAnalysisChanges && (
                <Button
                  type="button"
                  size="sm"
                  disabled={save.isPending}
                  onClick={() => void persistAnalysis(analysisDraft, actionsDraft, "Analisi salvata")}
                  className="h-7 gap-1 rounded-lg px-2.5 text-[11px]"
                >
                  {save.isPending && <LoaderCircle className="size-3 animate-spin" />}
                  Salva analisi
                </Button>
              )}
            </div>
            <Textarea
              value={analysisDraft}
              onChange={(e) => setAnalysisDraft(e.target.value)}
              placeholder="Incolla qui l'analisi ricevuta da Gemini per conservarla separata dal racconto grezzo…"
              rows={4}
              className="min-h-[88px] resize-y rounded-xl border-border/60 bg-background/50 text-xs leading-relaxed"
            />
          </div>

          {/* Euristica 1-clic per importare spunti */}
          {detectedSuggestions.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neon/30 bg-neon/8 px-3 py-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-foreground">
                <Lightbulb className="size-3.5 text-neon" />
                Rilevati <strong>{detectedSuggestions.length}</strong> spunti pratici nell&apos;analisi.
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={save.isPending}
                onClick={() => void handleImportSuggestions()}
                className="h-7 rounded-lg border-neon/40 bg-background/60 px-2.5 text-[11px] text-neon hover:bg-neon/15"
              >
                Importa spunti rilevati ({detectedSuggestions.length})
              </Button>
            </div>
          )}

          {/* Lista Azioni pratiche / Spunti */}
          <div className="space-y-2 border-t border-border/40 pt-3">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Azioni pratiche / Spunti ({actionsDraft.length})
            </span>

            {actionsDraft.length > 0 && (
              <ul className="space-y-1.5">
                {actionsDraft.map((item, idx) => (
                  <li
                    key={`${dream.id}-act-${idx}`}
                    className="flex items-start justify-between gap-2 rounded-xl border border-border/50 bg-background/40 px-3 py-2 text-xs text-foreground"
                  >
                    <span className="leading-snug">{item}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveAction(idx)}
                      aria-label="Rimuovi spunto"
                      className="mt-0.5 shrink-0 rounded p-0.5 text-muted-foreground hover:bg-danger/12 hover:text-danger"
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {actionsDraft.length < 5 && (
              <div className="flex items-center gap-2">
                <Input
                  value={newAction}
                  onChange={(e) => setNewAction(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      void handleAddAction()
                    }
                  }}
                  placeholder="Aggiungi 1 azione concreta da fare oggi…"
                  maxLength={160}
                  className="h-8 rounded-lg border-border/60 bg-background/50 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!newAction.trim() || save.isPending}
                  onClick={() => void handleAddAction()}
                  className="h-8 gap-1 rounded-lg px-2.5 text-xs"
                >
                  <Plus className="size-3.5" />
                  Aggiungi
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Eliminare questo sogno?"
        description="Il racconto, l'eventuale analisi AI e gli spunti salvati saranno rimossi definitivamente."
        confirmLabel="Elimina sogno"
        pending={remove.isPending}
        onConfirm={handleDelete}
      />
    </GlassCard>
  )
}
