"use client"

import { ArrowRight, CheckCircle2, LoaderCircle, MessageSquarePlus } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"

import { useSaveDreamEntry } from "../../api/dreams"
import { useSaveThoughtEntry } from "../../api/mental"
import { autoTitleFromDream, defaultThoughtCategoryForEmotion, type DreamEntry } from "../../engine/dreams"
import { THOUGHT_CATEGORIES } from "../../engine/protocols"

interface DreamToCbtDialogProps {
  dream: DreamEntry | null
  onClose: () => void
  onJumpToThoughts: () => void
}

function buildInitialThoughtText(dream: DreamEntry): string {
  const firstAction = dream.action_items[0]?.trim()
  const baseTitle = dream.title?.trim() || autoTitleFromDream(dream.content)
  if (firstAction) {
    return `Dal sogno "${baseTitle}": ${firstAction}`.slice(0, 560)
  }
  const snippet = dream.content.replace(/\s+/g, " ").trim().slice(0, 220)
  return `Nodo emerso dal sogno "${baseTitle}": ${snippet}`.slice(0, 560)
}

export function DreamToCbtDialog({ dream, onClose, onJumpToThoughts }: DreamToCbtDialogProps) {
  const saveThought = useSaveThoughtEntry()
  const saveDream = useSaveDreamEntry()

  const [thoughtText, setThoughtText] = useState("")
  const [category, setCategory] = useState("personale")
  const [intensity, setIntensity] = useState(3)
  const [linkedOk, setLinkedOk] = useState(false)

  useEffect(() => {
    if (!dream) {
      setLinkedOk(false)
      return
    }
    setThoughtText(buildInitialThoughtText(dream))
    setCategory(defaultThoughtCategoryForEmotion(dream.waking_emotion))
    setIntensity(Math.max(1, Math.min(5, Math.round(dream.emotion_intensity))))
    setLinkedOk(false)
  }, [dream])

  const pending = saveThought.isPending || saveDream.isPending

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dream || !thoughtText.trim()) return

    try {
      const created = await saveThought.mutateAsync({
        thought_text: thoughtText.trim().slice(0, 600),
        category,
        intensity_before: intensity,
        status: "parked",
        linked_context: `dream:${dream.id}`,
      })

      await saveDream.mutateAsync({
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
        ai_analysis: dream.ai_analysis,
        action_items: dream.action_items,
        linked_thought_id: created.id,
      })

      playSound("check")
      setLinkedOk(true)
      toast.success("Pensiero CBT creato dal sogno")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossibile creare il pensiero CBT")
    }
  }

  return (
    <Dialog open={Boolean(dream)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-base">
            <span className="grid size-8 place-items-center rounded-xl bg-warn/15 text-warn">
              <MessageSquarePlus className="size-4" />
            </span>
            Trasforma in Pensiero CBT
          </DialogTitle>
          <DialogDescription className="text-xs">
            Rifinisci in 5 secondi il nodo o pensiero ricorrente emerso dal sogno. Il testo del sogno originale resta privato nel diario.
          </DialogDescription>
        </DialogHeader>

        {linkedOk ? (
          <div className="space-y-4 py-2">
            <div className="surface-inset flex items-start gap-3 rounded-2xl border border-gain/35 bg-gain/[0.06] p-4">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-gain" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">Collegamento salvato</p>
                <p className="text-xs text-muted-foreground">
                  Il pensiero è stato parcheggiato in <strong>Pensieri CBT</strong> e collegato a questo sogno.
                </p>
              </div>
            </div>

            <DialogFooter className="gap-2 sm:justify-between">
              <Button type="button" variant="outline" onClick={onClose} className="rounded-xl text-xs">
                Resta sui Sogni
              </Button>
              <Button
                type="button"
                onClick={() => {
                  onClose()
                  onJumpToThoughts()
                }}
                className="gap-1.5 rounded-xl text-xs"
              >
                Apri Pensieri CBT
                <ArrowRight className="size-3.5" />
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="dream-cbt-text" className="text-xs font-medium">
                Pensiero / nodo da ristrutturare
              </Label>
              <Textarea
                id="dream-cbt-text"
                value={thoughtText}
                onChange={(e) => setThoughtText(e.target.value)}
                rows={4}
                maxLength={600}
                className="resize-y rounded-xl border-border/70 bg-background/50 text-xs leading-relaxed"
              />
              <p className="text-right font-mono text-[10px] text-muted-foreground">{thoughtText.length}/600</p>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-muted-foreground">Categoria</span>
              <div className="flex flex-wrap gap-1.5">
                {THOUGHT_CATEGORIES.map((cat) => {
                  const active = category === cat.id
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategory(cat.id)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all active:scale-95",
                        active
                          ? "border-warn/55 bg-warn/15 text-warn"
                          : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {cat.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-muted-foreground">Intensità percepita (1–5)</span>
              <div className="inline-flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => {
                  const active = intensity === n
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setIntensity(n)}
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

            <DialogFooter className="gap-2">
              <Button type="button" variant="ghost" onClick={onClose} className="rounded-xl text-xs">
                Annulla
              </Button>
              <Button type="submit" disabled={pending || !thoughtText.trim()} className="gap-1.5 rounded-xl text-xs">
                {pending && <LoaderCircle className="size-3.5 animate-spin" />}
                Salva in Pensieri CBT
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
