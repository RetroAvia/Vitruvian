"use client"

import { ArrowRight, Check, LoaderCircle, MessageSquarePlus, Sparkles, Trash2, X } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { relativeDay } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"

import { type ThoughtJournalEntry, useDeleteThoughtEntry, useSaveThoughtEntry } from "../api/mental"
import { COGNITIVE_DISTORTIONS, THOUGHT_CATEGORIES } from "../engine/protocols"

const SOURCE_LABELS: Record<string, string> = {
  vitruvian: "Vitruvian",
  arachnoforge: "ArachnoForge",
  hub: "Personal OS",
}

const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(THOUGHT_CATEGORIES.map((c) => [c.id, c.label]))
const DISTORTION_LABELS: Record<string, string> = Object.fromEntries(COGNITIVE_DISTORTIONS.map((d) => [d.id, d.label]))

function IntensityPills({
  value,
  onChange,
  compact = false,
}: {
  value: number
  onChange: (n: number) => void
  compact?: boolean
}) {
  return (
    <div className={cn("inline-flex items-center gap-1", compact ? "" : "grid w-full grid-cols-5")}>
      {[1, 2, 3, 4, 5].map((n) => {
        const active = value === n
        return (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-pressed={active}
            className={cn(
              "rounded-lg border font-mono font-semibold transition-all active:scale-95",
              compact ? "size-7 text-[11px]" : "h-9 text-xs",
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
  )
}

export function ThoughtDrawer({ entries }: { entries: ThoughtJournalEntry[] }) {
  const save = useSaveThoughtEntry()
  const remove = useDeleteThoughtEntry()
  const editorRef = useRef<HTMLFormElement | null>(null)

  const [thoughtText, setThoughtText] = useState("")
  const [category, setCategory] = useState("esame")
  const [intensityBefore, setIntensityBefore] = useState(3)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [distortion, setDistortion] = useState("catastrofismo")
  const [evidenceAgainst, setEvidenceAgainst] = useState("")
  const [reframe, setReframe] = useState("")
  const [microAction, setMicroAction] = useState("")
  const [intensityAfter, setIntensityAfter] = useState(2)
  const [pendingDelete, setPendingDelete] = useState<ThoughtJournalEntry | null>(null)

  const activeEntry = entries.find((e) => e.id === activeId) ?? null
  const activeDistortion = COGNITIVE_DISTORTIONS.find((d) => d.id === distortion)

  const handlePark = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!thoughtText.trim()) return
    try {
      await save.mutateAsync({
        thought_text: thoughtText.trim(),
        category,
        intensity_before: intensityBefore,
        status: "parked",
      })
      setThoughtText("")
      playSound("check")
      toast.success("Pensiero parcheggiato", { description: "Fuori dalla memoria di lavoro: pronto da rivedere con calma." })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore durante il salvataggio")
    }
  }

  const startReframe = (entry: ThoughtJournalEntry) => {
    setActiveId(entry.id)
    setDistortion(entry.distortion_tag ?? "catastrofismo")
    setEvidenceAgainst(entry.evidence_against ?? "")
    setReframe(entry.balanced_reframe ?? "")
    setMicroAction(entry.next_micro_action ?? "")
    setIntensityAfter(Math.max(1, (entry.intensity_before ?? 3) - 1))
    window.setTimeout(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60)
  }

  const saveReframe = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeEntry) return
    try {
      await save.mutateAsync({
        id: activeEntry.id,
        thought_text: activeEntry.thought_text,
        distortion_tag: distortion || null,
        evidence_against: evidenceAgainst.trim() || null,
        balanced_reframe: reframe.trim() || null,
        next_micro_action: microAction.trim() || null,
        intensity_after: intensityAfter,
        status: "reframed",
      })
      setActiveId(null)
      playSound("success")
      toast.success("Pensiero ristrutturato")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore durante il salvataggio")
    }
  }

  const releaseThought = async (entry: ThoughtJournalEntry) => {
    try {
      await save.mutateAsync({ id: entry.id, thought_text: entry.thought_text, status: "released" })
      playSound("check")
      toast.success("Lasciato andare")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore")
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    const target = pendingDelete
    setPendingDelete(null)
    try {
      await remove.mutateAsync(target.id)
      if (activeId === target.id) setActiveId(null)
      toast.success("Voce eliminata")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossibile eliminare")
    }
  }

  const parked = entries.filter((e) => e.status === "parked")
  const resolved = entries.filter((e) => e.status !== "parked").slice(0, 12)

  return (
    <GlassCard accent="warn" className="space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warn/15 text-warn ring-1 ring-inset ring-warn/25">
            <MessageSquarePlus className="size-4" />
          </span>
          <div>
            <h2 className="flex items-center gap-1.5 font-display text-base font-semibold tracking-tight">
              Parcheggio Pensieri &amp; Ristrutturazione CBT
              <InfoTip term="cbt_reframe" />
            </h2>
            <p className="text-xs text-muted-foreground">Scarica ciò che gira in testa in 5 secondi. Condiviso con ArachnoForge e Personal OS Hub.</p>
          </div>
        </div>
        <span className="rounded-full border border-border/70 bg-background/50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
          {parked.length} in attesa
        </span>
      </div>

      {/* Quick Park Form */}
      <form onSubmit={(e) => void handlePark(e)} className="surface-inset space-y-3 rounded-2xl p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            maxLength={600}
            placeholder="Scrivi il pensiero che continua a tornare (es. «Non finirò mai questo capitolo»)..."
            value={thoughtText}
            onChange={(e) => setThoughtText(e.target.value)}
            className="h-10 flex-1"
          />
          <Button type="submit" disabled={save.isPending || !thoughtText.trim()} className="h-10 shrink-0 gap-1.5">
            {save.isPending && <LoaderCircle className="size-4 animate-spin" />}
            Parcheggia
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {THOUGHT_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all active:scale-95",
                  category === c.id
                    ? "border-warn/55 bg-warn/15 text-warn"
                    : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">Intensità:</span>
            <IntensityPills compact value={intensityBefore} onChange={setIntensityBefore} />
          </div>
        </div>
      </form>

      {/* 3-Step CBT Guided Restructuring Workspace */}
      {activeEntry && (
        <form
          ref={editorRef}
          onSubmit={(e) => void saveReframe(e)}
          className="space-y-4 rounded-2xl border border-warn/40 bg-warn/[0.06] p-4 sm:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-warn">
                Ristrutturazione CBT guidata · 3 passi
              </p>
              <p className="text-sm font-medium leading-snug text-foreground">&ldquo;{activeEntry.thought_text}&rdquo;</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveId(null)}
              aria-label="Chiudi editor CBT"
              className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Step 1: Cognitive Distortion */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">
              <span className="mr-1.5 inline-grid size-5 place-items-center rounded-full bg-warn/20 font-mono text-[10px] text-warn">1</span>
              Quale trappola mentale sta agendo?
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {COGNITIVE_DISTORTIONS.map((d) => {
                const selected = distortion === d.id
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDistortion(d.id)}
                    className={cn(
                      "rounded-xl border p-2.5 text-left transition-all",
                      selected
                        ? "border-neon/55 bg-neon/12 shadow-[0_0_16px_-10px_var(--neon)]"
                        : "border-border/60 bg-background/45 hover:border-foreground/20",
                    )}
                  >
                    <p className={cn("text-xs font-semibold", selected ? "text-neon" : "text-foreground")}>{d.label}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{d.description}</p>
                  </button>
                )
              })}
            </div>
            {activeDistortion && (
              <div className="rounded-xl border border-neon/25 bg-neon/[0.06] px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-neon">Domanda chiave: </span>
                <span className="text-foreground/90">{activeDistortion.prompt}</span>
              </div>
            )}
          </div>

          {/* Step 2: Evidence & Reframe */}
          <div className="space-y-3">
            <p className="text-xs font-semibold text-foreground">
              <span className="mr-1.5 inline-grid size-5 place-items-center rounded-full bg-warn/20 font-mono text-[10px] text-warn">2</span>
              Verifica la realtà e riformula
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cbt-evidence" className="text-xs">Prova oggettiva contraria</Label>
                <Textarea
                  id="cbt-evidence"
                  rows={2}
                  placeholder="es. Anche l'altra volta mi sentivo indietro ma poi ho chiuso l'esame bene."
                  value={evidenceAgainst}
                  onChange={(e) => setEvidenceAgainst(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cbt-reframe" className="text-xs">Pensiero equilibrato</Label>
                <Textarea
                  id="cbt-reframe"
                  rows={2}
                  placeholder="es. Non devo finirlo perfetto oggi: mi basta un blocco lucido da 30 min."
                  value={reframe}
                  onChange={(e) => setReframe(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Step 3: Micro-action & Intensity after */}
          <div className="space-y-3">
            <p className="text-xs font-semibold text-foreground">
              <span className="mr-1.5 inline-grid size-5 place-items-center rounded-full bg-warn/20 font-mono text-[10px] text-warn">3</span>
              Scegli la micro-azione e misura il sollievo
            </p>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <div className="space-y-1.5">
                <Label htmlFor="cbt-micro" className="text-xs">Prossima micro-azione (5 minuti)</Label>
                <Input
                  id="cbt-micro"
                  value={microAction}
                  onChange={(e) => setMicroAction(e.target.value)}
                  placeholder="es. Apro il PDF e leggo solo la prima pagina"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="flex items-center justify-between text-xs">
                  <span>Intensità dopo</span>
                  {activeEntry.intensity_before != null && (
                    <span className={cn("font-mono text-[11px]", intensityAfter < activeEntry.intensity_before ? "text-gain" : "text-muted-foreground")}>
                      {activeEntry.intensity_before}/5 → {intensityAfter}/5
                    </span>
                  )}
                </Label>
                <IntensityPills value={intensityAfter} onChange={setIntensityAfter} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="ghost" onClick={() => setActiveId(null)}>
              Annulla
            </Button>
            <Button type="submit" size="sm" disabled={save.isPending} className="gap-1.5">
              {save.isPending ? <LoaderCircle className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
              Salva riformulazione
            </Button>
          </div>
        </form>
      )}

      {/* Parked thoughts list */}
      <div className="space-y-2">
        {parked.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/70 bg-background/25 px-4 py-6 text-center">
            <p className="text-sm font-medium text-foreground/85">Mente libera</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Nessun pensiero parcheggiato al momento. Se ne arriva uno intrusivo, scaricalo qui sopra.</p>
          </div>
        ) : (
          parked.map((entry) => {
            const isEditing = entry.id === activeId
            return (
              <div
                key={entry.id}
                className={cn(
                  "flex flex-col gap-3 rounded-2xl border p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between",
                  isEditing ? "border-warn/50 bg-warn/10" : "surface-inset hover:border-foreground/15",
                )}
              >
                <div className="min-w-0 space-y-1.5">
                  <p className="text-[13px] font-medium leading-snug text-foreground">{entry.thought_text}</p>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                    <span className="rounded-full border border-border/70 bg-background/50 px-2 py-0.5 font-medium text-muted-foreground">
                      {CATEGORY_LABELS[entry.category] ?? entry.category}
                    </span>
                    <span className="rounded-full border border-border/70 bg-background/50 px-2 py-0.5 text-muted-foreground">
                      {SOURCE_LABELS[entry.source_app] ?? entry.source_app}
                    </span>
                    {entry.intensity_before != null && (
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 font-mono font-semibold",
                          entry.intensity_before >= 4
                            ? "border-warn/40 bg-warn/12 text-warn"
                            : "border-border/70 bg-background/50 text-muted-foreground",
                        )}
                      >
                        {entry.intensity_before}/5
                      </span>
                    )}
                    <span className="text-muted-foreground/80">{relativeDay(entry.created_at.slice(0, 10))}</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button size="sm" variant="secondary" className="flex-1 rounded-xl sm:flex-none" onClick={() => startReframe(entry)}>
                    Ristruttura
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 rounded-xl"
                    onClick={() => void releaseThought(entry)}
                    title="Lascia andare"
                    aria-label="Lascia andare pensiero"
                  >
                    <Check className="size-4 text-gain" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 rounded-xl"
                    onClick={() => setPendingDelete(entry)}
                    title="Elimina"
                    aria-label="Elimina pensiero"
                  >
                    <Trash2 className="size-3.5 text-muted-foreground hover:text-danger" />
                  </Button>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Resolved / Reframed Archive */}
      {resolved.length > 0 && (
        <details className="group pt-1 text-xs">
          <summary className="cursor-pointer select-none font-medium text-muted-foreground transition-colors hover:text-foreground">
            Archivio ristrutturati &amp; rilasciati ({resolved.length})
          </summary>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {resolved.map((entry) => (
              <div key={entry.id} className="surface-inset relative space-y-1.5 rounded-xl p-3 text-[11px]">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium leading-snug text-foreground/90">{entry.thought_text}</p>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(entry)}
                    aria-label="Elimina voce archiviata"
                    className="shrink-0 rounded-md p-1 text-muted-foreground/70 transition-colors hover:bg-background/60 hover:text-danger"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className={cn("rounded-full border px-1.5 py-0.5 font-medium", entry.status === "reframed" ? "border-gain/35 bg-gain/10 text-gain" : "border-border/70 bg-background/40 text-muted-foreground")}>
                    {entry.status === "reframed" ? "Ristrutturato" : "Rilasciato"}
                  </span>
                  {entry.distortion_tag && (
                    <span className="rounded-full border border-border/60 bg-background/40 px-1.5 py-0.5 text-muted-foreground">
                      {DISTORTION_LABELS[entry.distortion_tag] ?? entry.distortion_tag}
                    </span>
                  )}
                  {entry.intensity_before != null && entry.intensity_after != null && (
                    <span className="inline-flex items-center gap-0.5 font-mono font-semibold text-gain">
                      {entry.intensity_before} <ArrowRight className="size-2.5" /> {entry.intensity_after}
                    </span>
                  )}
                </div>
                {entry.balanced_reframe && (
                  <p className="text-[11px] leading-snug text-gain/95">&ldquo;{entry.balanced_reframe}&rdquo;</p>
                )}
                {entry.next_micro_action && (
                  <p className="text-[10.5px] text-muted-foreground">Micro-azione: {entry.next_micro_action}</p>
                )}
              </div>
            ))}
          </div>
        </details>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title="Eliminare questo pensiero?"
        description="Verrà rimosso dallo storico locale e aggiornato al prossimo sync."
        confirmLabel="Elimina"
        onConfirm={() => void confirmDelete()}
      />
    </GlassCard>
  )
}
