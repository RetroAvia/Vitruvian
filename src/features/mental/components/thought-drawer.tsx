"use client"

import { Check, LoaderCircle, MessageSquarePlus, Sparkles, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

import { type ThoughtJournalEntry, useDeleteThoughtEntry, useSaveThoughtEntry } from "../api/mental"
import { COGNITIVE_DISTORTIONS, THOUGHT_CATEGORIES } from "../engine/protocols"

export function ThoughtDrawer({ entries }: { entries: ThoughtJournalEntry[] }) {
  const save = useSaveThoughtEntry()
  const remove = useDeleteThoughtEntry()

  const [thoughtText, setThoughtText] = useState("")
  const [category, setCategory] = useState("esame")
  const [intensityBefore, setIntensityBefore] = useState(3)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [distortion, setDistortion] = useState("")
  const [evidenceAgainst, setEvidenceAgainst] = useState("")
  const [reframe, setReframe] = useState("")
  const [microAction, setMicroAction] = useState("")
  const [intensityAfter, setIntensityAfter] = useState(2)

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
      toast.success("Pensiero parcheggiato", { description: "Fuori dalla testa, pronto da rivedere con calma." })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore")
    }
  }

  const startReframe = (entry: ThoughtJournalEntry) => {
    setActiveId(entry.id)
    setDistortion(entry.distortion_tag ?? "catastrofismo")
    setEvidenceAgainst(entry.evidence_against ?? "")
    setReframe(entry.balanced_reframe ?? "")
    setMicroAction(entry.next_micro_action ?? "")
    setIntensityAfter(Math.max(1, (entry.intensity_before ?? 3) - 1))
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
      toast.success("Pensiero ristrutturato")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore")
    }
  }

  const releaseThought = async (entry: ThoughtJournalEntry) => {
    try {
      await save.mutateAsync({ id: entry.id, thought_text: entry.thought_text, status: "released" })
      toast.success("Lasciato andare")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore")
    }
  }

  const parked = entries.filter((e) => e.status === "parked")
  const resolved = entries.filter((e) => e.status !== "parked").slice(0, 8)

  return (
    <GlassCard className="space-y-4">
      <div className="flex items-center gap-2">
        <MessageSquarePlus className="size-4 text-amber-400" />
        <div>
          <h2 className="font-display text-base font-semibold">Parcheggio Pensieri & Ristrutturazione CBT (60s)</h2>
          <p className="text-xs text-muted-foreground">Condiviso in tempo reale con ArachnoForge Focus Zen e Personal OS Hub.</p>
        </div>
      </div>

      <form onSubmit={(e) => void handlePark(e)} className="space-y-2.5">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            maxLength={600}
            placeholder="Scarica qui un pensiero che continua a tornare..."
            value={thoughtText}
            onChange={(e) => setThoughtText(e.target.value)}
            className="flex-1"
          />
          <Button type="submit" disabled={save.isPending || !thoughtText.trim()} className="gap-1.5 shrink-0">
            {save.isPending && <LoaderCircle className="size-4 animate-spin" />}
            Parcheggia
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {THOUGHT_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 transition-colors",
                category === c.id ? "border-amber-400/60 bg-amber-500/15 text-amber-200" : "border-border/50 text-muted-foreground",
              )}
            >
              {c.label}
            </button>
          ))}
          <span className="ml-auto text-muted-foreground">Intensità:</span>
          <select
            value={intensityBefore}
            onChange={(e) => setIntensityBefore(Number(e.target.value))}
            className="rounded-lg border border-border bg-background px-2 py-0.5 font-mono"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}/5
              </option>
            ))}
          </select>
        </div>
      </form>

      {activeEntry && (
        <form onSubmit={(e) => void saveReframe(e)} className="space-y-3 rounded-2xl border border-amber-400/30 bg-amber-500/[0.06] p-4">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-medium text-foreground">&ldquo;{activeEntry.thought_text}&rdquo;</p>
            <Button type="button" size="sm" variant="ghost" onClick={() => setActiveId(null)}>
              Chiudi
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {COGNITIVE_DISTORTIONS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDistortion(d.id)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                  distortion === d.id ? "border-primary bg-primary/20 text-foreground" : "border-border/50 text-muted-foreground",
                )}
              >
                {d.label}
              </button>
            ))}
          </div>
          {activeDistortion && (
            <p className="rounded-xl bg-background/50 p-2.5 text-xs text-muted-foreground">
              <strong className="text-foreground">Domanda chiave:</strong> {activeDistortion.prompt}
            </p>
          )}
          <div className="space-y-1">
            <Label className="text-xs">Prova oggettiva contraria (cosa dice la realtà?)</Label>
            <Textarea rows={2} value={evidenceAgainst} onChange={(e) => setEvidenceAgainst(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Riformulazione equilibrata</Label>
            <Textarea rows={2} value={reframe} onChange={(e) => setReframe(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Prossima micro-azione (5 minuti)</Label>
              <Input value={microAction} onChange={(e) => setMicroAction(e.target.value)} placeholder="es. Leggo solo 1 pagina" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Intensità dopo</Label>
              <select
                value={intensityAfter}
                onChange={(e) => setIntensityAfter(Number(e.target.value))}
                className="h-9 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}/5
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Button type="submit" size="sm" disabled={save.isPending} className="gap-1.5">
            <Sparkles className="size-3.5" /> Salva riformulazione
          </Button>
        </form>
      )}

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">In attesa ({parked.length})</p>
        {parked.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/60 p-4 text-center text-xs text-muted-foreground">
            Mente libera: nessun pensiero parcheggiato al momento.
          </p>
        ) : (
          parked.map((entry) => (
            <div key={entry.id} className="flex flex-col gap-2 rounded-xl border border-border/60 bg-background/40 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-medium text-foreground">{entry.thought_text}</p>
                <p className="text-[11px] text-muted-foreground">
                  {entry.category} · da {entry.source_app}
                  {entry.intensity_before != null ? ` · intensità ${entry.intensity_before}/5` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => startReframe(entry)}>
                  Ristruttura
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void releaseThought(entry)} title="Lascia andare">
                  <Check className="size-4 text-emerald-400" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void remove.mutateAsync(entry.id)} title="Elimina">
                  <Trash2 className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {resolved.length > 0 && (
        <details className="pt-1 text-xs">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
            Archivio ristrutturati / rilasciati ({resolved.length})
          </summary>
          <div className="mt-2 space-y-1.5">
            {resolved.map((entry) => (
              <div key={entry.id} className="rounded-xl bg-background/30 px-3 py-2 text-[11px] text-muted-foreground">
                <p className="font-medium text-foreground/85">{entry.thought_text}</p>
                {entry.balanced_reframe && <p className="mt-0.5 text-emerald-300/90">→ {entry.balanced_reframe}</p>}
              </div>
            ))}
          </div>
        </details>
      )}
    </GlassCard>
  )
}
