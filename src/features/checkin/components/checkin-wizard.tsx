"use client"

import { Check, LoaderCircle, Sparkles } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import type { WellbeingCheckin } from "@/types/domain"

import { useAddCheckin } from "../api/checkin"
import { MOOD_TREND_LABELS } from "../engine/recalibration-prompt"

const DIMENSIONS = [
  { key: "diet_score", label: "Dieta & fame", hint: "Quanto è sostenibile adesso" },
  { key: "training_score", label: "Allenamento", hint: "Energia e resa in palestra" },
  { key: "energy_score", label: "Energia quotidiana", hint: "Vitalità durante la giornata" },
  { key: "sleep_score", label: "Qualità del sonno", hint: "Riposo percepito" },
  { key: "stress_score", label: "Stress mentale", hint: "1 = calmo · 5 = molto alto" },
] as const

const TAGS = ["Esami", "Lavoro intenso", "Viaggio", "Ciclo", "Poco tempo", "Carico alto", "Periodo d'oro", "Ottima aderenza"]

export function CheckinWizard({ onSaved }: { onSaved?: () => void }) {
  const add = useAddCheckin()
  const [scores, setScores] = useState<Record<(typeof DIMENSIONS)[number]["key"], number>>({
    diet_score: 3,
    training_score: 3,
    energy_score: 3,
    sleep_score: 3,
    stress_score: 2,
  })
  const [mood, setMood] = useState<WellbeingCheckin["mood_trend"]>("steady")
  const [tags, setTags] = useState<string[]>([])
  const [notes, setNotes] = useState("")

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    try {
      await add.mutateAsync({
        checkin_date: todayISO(),
        ...scores,
        mood_trend: mood,
        context_tags: tags,
        notes: notes.trim() || null,
      })
      playSound("success")
      toast.success("Check-in salvato", { description: "Ora puoi usare il prompt di ricalibrazione o aggiornare i tuoi periodi." })
      setNotes("")
      onSaved?.()
    } catch (err) {
      playSound("error")
      toast.error("Salvataggio non riuscito", { description: err instanceof Error ? err.message : undefined })
    }
  }

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-xl bg-neon/10 text-neon ring-1 ring-inset ring-neon/25">
          <Sparkles className="size-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold">Nuovo check-in rapido</h2>
          <p className="text-xs text-muted-foreground">30 secondi per fotografare come vanno dieta, palestra e vita reale.</p>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-5">
        <div className="space-y-3.5">
          {DIMENSIONS.map((d) => (
            <div key={d.key} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold">{d.label}</p>
                <p className="text-[11px] text-muted-foreground">{d.hint}</p>
              </div>
              <div className="grid grid-cols-5 gap-2 sm:flex sm:gap-1.5" role="group" aria-label={d.label}>
                {[1, 2, 3, 4, 5].map((n) => {
                  const active = scores[d.key] === n
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setScores((s) => ({ ...s, [d.key]: n }))}
                      className={cn(
                        "grid h-10 w-full place-items-center rounded-xl text-xs font-semibold ring-1 ring-inset transition-all active:scale-95 sm:size-9",
                        active ? "bg-neon text-background ring-neon" : "text-muted-foreground ring-border hover:bg-accent/50",
                      )}
                    >
                      {n}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold">Come descriveresti questo momento?</p>
          <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-3">
            {(Object.keys(MOOD_TREND_LABELS) as Array<WellbeingCheckin["mood_trend"]>).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={mood === k}
                onClick={() => setMood(k)}
                className={cn(
                  "min-h-10 rounded-xl px-3 py-2 text-left text-xs font-medium ring-1 ring-inset transition-all active:scale-[0.98]",
                  mood === k ? "bg-neon/10 text-neon ring-neon/50" : "text-muted-foreground ring-border hover:text-foreground",
                )}
              >
                {MOOD_TREND_LABELS[k]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold">Contesto (facoltativo)</p>
          <div className="flex flex-wrap gap-1.5">
            {TAGS.map((t) => {
              const on = tags.includes(t)
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}
                  className={cn(
                    "h-8 rounded-full px-3 text-xs ring-1 ring-inset transition-all active:scale-95",
                    on ? "bg-bia/15 text-bia ring-bia/40" : "text-muted-foreground ring-border hover:text-foreground",
                  )}
                >
                  {t}
                </button>
              )
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="checkin-notes" className="text-xs font-semibold">
            Note libere per il Coach / futuro te (facoltativo)
          </label>
          <Textarea
            id="checkin-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Es. settimana di esami, poca fame a colazione, spalla un po' stanca..."
            className="rounded-xl text-base sm:text-sm"
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" className="h-11 w-full rounded-xl sm:h-9 sm:w-auto" disabled={add.isPending}>
            {add.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
            Salva check-in
          </Button>
        </div>
      </form>
    </GlassCard>
  )
}
