"use client"

import { useState } from "react"
import { ArrowLeftRight, Download } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { formatDate, formatNumber } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Checkup, ProgressPhoto } from "@/types/domain"

import { exportBeforeAfterCollage } from "../lib/collage"

interface Props {
  before: ProgressPhoto
  after: ProgressPhoto
  beforeUrl: string | undefined
  afterUrl: string | undefined
  blurred: boolean
  checkups: Checkup[]
}

function closestCheckup(dateISO: string, checkups: Checkup[]): Checkup | null {
  if (checkups.length === 0) return null
  const target = new Date(`${dateISO}T00:00:00Z`).getTime()
  let best: Checkup | null = null
  let bestDiff = Infinity
  for (const c of checkups) {
    const t = new Date(`${c.checkup_date}T00:00:00Z`).getTime()
    const diff = Math.abs(t - target)
    if (diff < bestDiff && diff <= 14 * 86_400_000) {
      best = c
      bestDiff = diff
    }
  }
  return best
}

export function BeforeAfterSlider({ before, after, beforeUrl, afterUrl, blurred, checkups }: Props) {
  const [pos, setPos] = useState(50)
  const [exporting, setExporting] = useState(false)

  const cBefore = before.category === "physique" ? closestCheckup(before.photo_date, checkups) : null
  const cAfter = after.category === "physique" ? closestCheckup(after.photo_date, checkups) : null

  const beforeMeta =
    cBefore?.weight_kg != null
      ? `${formatNumber(cBefore.weight_kg, 1)} kg${cBefore.fat_mass_pct != null ? ` · ${formatNumber(cBefore.fat_mass_pct, 1)}% MG` : ""}`
      : undefined
  const afterMeta =
    cAfter?.weight_kg != null
      ? `${formatNumber(cAfter.weight_kg, 1)} kg${cAfter.fat_mass_pct != null ? ` · ${formatNumber(cAfter.fat_mass_pct, 1)}% MG` : ""}`
      : undefined

  async function handleDownloadCollage() {
    if (!beforeUrl || !afterUrl || exporting) return
    setExporting(true)
    try {
      await exportBeforeAfterCollage({
        beforeUrl,
        afterUrl,
        beforeLabel: formatDate(before.photo_date),
        afterLabel: formatDate(after.photo_date),
        beforeMeta,
        afterMeta,
        filename: `vitruvian-${before.category}-${before.photo_date}-vs-${after.photo_date}.png`,
      })
      toast.success("Collage Prima/Dopo scaricato (EXIF/GPS rimossi)")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Impossibile generare il collage")
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-border/70 px-2.5 py-0.5 font-medium">
            Prima: {formatDate(before.photo_date)}
          </span>
          {beforeMeta && <span className="text-muted-foreground">{beforeMeta}</span>}
        </div>
        <div className="flex items-center gap-2">
          {afterMeta && <span className="text-muted-foreground">{afterMeta}</span>}
          <span className="rounded-full bg-primary/15 px-2.5 py-0.5 font-medium text-primary">
            Dopo: {formatDate(after.photo_date)}
          </span>
        </div>
      </div>

      <div className="relative mx-auto aspect-[3/4] max-h-[540px] w-full max-w-md overflow-hidden rounded-2xl border border-border/70 bg-muted/40 select-none">
        {afterUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={afterUrl}
            alt={`Foto dopo (${after.photo_date})`}
            className={cn("h-full w-full object-cover transition duration-200", blurred && "blur-xl")}
          />
        )}

        {beforeUrl && (
          <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={beforeUrl}
              alt={`Foto prima (${before.photo_date})`}
              className={cn("h-full w-full object-cover transition duration-200", blurred && "blur-xl")}
            />
          </div>
        )}

        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.6)]"
          style={{ left: `${pos}%` }}
        >
          <div className="absolute top-1/2 -left-4 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white text-black shadow-md">
            <ArrowLeftRight className="size-4" />
          </div>
        </div>
      </div>

      <div className="mx-auto flex max-w-md items-center gap-3">
        <span className="text-[11px] text-muted-foreground">Prima</span>
        <input
          type="range"
          min={0}
          max={100}
          value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          aria-label="Cursore confronto prima e dopo"
          className="h-2 w-full cursor-pointer accent-primary"
        />
        <span className="text-[11px] text-muted-foreground">Dopo</span>
      </div>

      <div className="flex justify-center">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!beforeUrl || !afterUrl || exporting}
          onClick={() => void handleDownloadCollage()}
          className="rounded-xl"
        >
          <Download className="size-3.5" />
          {exporting ? "Generazione collage..." : "Scarica collage Prima/Dopo (zero EXIF)"}
        </Button>
      </div>
    </div>
  )
}
