"use client"

import { Brain, Check, LoaderCircle } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

import { useSaveThoughtEntry } from "../api/mental"
import { COGNITIVE_DISTORTIONS } from "../engine/protocols"

export function QuickCbtCard() {
  const save = useSaveThoughtEntry()
  const [automatic, setAutomatic] = useState("")
  const [distortion, setDistortion] = useState(COGNITIVE_DISTORTIONS[0]!.id)
  const [reframe, setReframe] = useState("")

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!automatic.trim() || !reframe.trim()) return
    try {
      await save.mutateAsync({
        thought_text: automatic.trim(),
        category: "generale",
        distortion_tag: distortion,
        balanced_reframe: reframe.trim(),
      })
      setAutomatic("")
      setReframe("")
      toast.success("Riformulazione CBT salvata nel diario pensieri")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore salvataggio")
    }
  }

  const activeDef = COGNITIVE_DISTORTIONS.find((d) => d.id === distortion)

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="mb-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Brain className="size-4 text-primary" />
          Riformulazione CBT Rapida (15s)
        </h2>
        <p className="text-xs text-muted-foreground">3 passaggi essenziali per spegnere un pensiero automatico intrusivo</p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground" htmlFor="cbt-auto">
            1. Pensiero automatico
          </label>
          <Input
            id="cbt-auto"
            value={automatic}
            onChange={(e) => setAutomatic(e.target.value)}
            placeholder="Es. Non riuscirò mai a finire in tempo..."
            className="rounded-xl text-xs"
            required
          />
        </div>

        <div>
          <p className="mb-1 text-[11px] font-medium text-muted-foreground">2. Trappola cognitiva</p>
          <div className="flex flex-wrap gap-1.5">
            {COGNITIVE_DISTORTIONS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDistortion(d.id)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  distortion === d.id
                    ? "border-primary/45 bg-primary/12 text-primary"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
          {activeDef && <p className="mt-1.5 text-[11px] italic text-muted-foreground">{activeDef.prompt}</p>}
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground" htmlFor="cbt-reframe">
            3. Risposta realistica e concreta
          </label>
          <Textarea
            id="cbt-reframe"
            value={reframe}
            onChange={(e) => setReframe(e.target.value)}
            rows={2}
            placeholder="Es. Posso chiudere il capitolo chiave in 45 minuti oggi e rivedere il resto domani."
            className="rounded-xl text-xs"
            required
          />
        </div>

        <Button type="submit" size="sm" className="rounded-xl" disabled={save.isPending || !automatic.trim() || !reframe.trim()}>
          {save.isPending ? <LoaderCircle className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          Salva nel diario
        </Button>
      </form>
    </GlassCard>
  )
}
