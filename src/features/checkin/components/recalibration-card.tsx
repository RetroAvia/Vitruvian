"use client"

import { Bot, Check, ClipboardCopy } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { useBridgeSnapshot } from "@/features/ai-bridge/lib/use-bridge-snapshot"
import type { ActivePeriodContext } from "@/features/calendar/engine/holidays"
import { playSound } from "@/lib/sound"
import type { WellbeingCheckin } from "@/types/domain"

import { buildRecalibrationPrompt } from "../engine/recalibration-prompt"

export function RecalibrationCard({
  latest,
  periods,
  name,
}: {
  latest: WellbeingCheckin | null
  periods: ActivePeriodContext
  name: string | null
}) {
  const snapshot = useBridgeSnapshot()
  const [copied, setCopied] = useState(false)
  const [show, setShow] = useState(false)

  const prompt = useMemo(
    () => buildRecalibrationPrompt({ latest, periods, snapshot, name }),
    [latest, periods, snapshot, name],
  )

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
      playSound("success")
      toast.success("Prompt di ricalibrazione copiato", { description: "Incollalo in Gemini, ChatGPT o Claude e rispondi alle sue domande." })
      setTimeout(() => setCopied(false), 2500)
    } catch {
      toast.error("Copia non riuscita")
    }
  }

  return (
    <GlassCard className="p-5 space-y-3">
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-xl bg-neon/10 text-neon ring-1 ring-inset ring-neon/25">
          <Bot className="size-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold">Prompt IA di Ricalibrazione Adattiva</h2>
          <p className="text-xs text-muted-foreground">
            {latest && (latest.mood_trend === "tough" || latest.mood_trend === "overwhelmed")
              ? "Tarato per alleggerire temporaneamente il carico e non farti mollare nei momenti difficili."
              : "Sfrutta i dati del check-in e le feste imminenti per motivarti o calibrare le prossime 2 settimane."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button className="rounded-xl" onClick={() => void copy()}>
          {copied ? <Check className="size-4" /> : <ClipboardCopy className="size-4" />}
          {copied ? "Copiato" : "Copia prompt ricalibrazione"}
        </Button>
        <Button variant="ghost" className="rounded-xl text-xs" onClick={() => setShow((v) => !v)} aria-expanded={show}>
          {show ? "Nascondi" : "Mostra"} testo
        </Button>
      </div>

      {show && (
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-xl border bg-background/50 p-3 font-mono text-[11px] leading-relaxed">
          {prompt}
        </pre>
      )}
    </GlassCard>
  )
}
