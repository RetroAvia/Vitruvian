"use client"

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import { ArrowLeftRight, Download } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { formatDate, formatNumber, formatSigned, isNum } from "@/lib/format"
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
  const draggingRef = useRef(false)
  const frameRef = useRef<HTMLDivElement>(null)

  const updatePosFromPointer = (clientX: number) => {
    const rect = frameRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return
    const next = Math.round(Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)))
    setPos(next)
  }

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return
    draggingRef.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    updatePosFromPointer(e.clientX)
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    updatePosFromPointer(e.clientX)
  }

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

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

      <div
        ref={frameRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative mx-auto aspect-[3/4] max-h-[540px] w-full max-w-md cursor-ew-resize overflow-hidden rounded-2xl border border-border/70 bg-muted/40 select-none [touch-action:pan-y]"
      >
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

      {cBefore && cAfter && (
        <div className="mx-auto grid max-w-md grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            {
              label: "Δ Peso",
              val: isNum(cBefore.weight_kg) && isNum(cAfter.weight_kg) ? cAfter.weight_kg - cBefore.weight_kg : null,
              unit: "kg",
              digits: 1,
            },
            {
              label: "Δ MG%",
              val: isNum(cBefore.fat_mass_pct) && isNum(cAfter.fat_mass_pct) ? cAfter.fat_mass_pct - cBefore.fat_mass_pct : null,
              unit: "%",
              digits: 1,
            },
            {
              label: "Δ FFM",
              val: isNum(cBefore.ffm_kg) && isNum(cAfter.ffm_kg) ? cAfter.ffm_kg - cBefore.ffm_kg : null,
              unit: "kg",
              digits: 1,
            },
            {
              label: "Δ Vita",
              val:
                isNum(cBefore.waist_cm) && isNum(cAfter.waist_cm)
                  ? cAfter.waist_cm - cBefore.waist_cm
                  : null,
              unit: "cm",
              digits: 1,
            },
          ].map((d) => (
            <div key={d.label} className="surface-inset rounded-xl px-2.5 py-2 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{d.label}</p>
              <p className="mt-0.5 text-xs font-semibold tabular">
                {d.val !== null ? `${formatSigned(d.val, d.digits)} ${d.unit}` : "—"}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Posizioni rapide confronto">
        {(
          [
            { label: "Prima 100%", val: 100 },
            { label: "50 / 50", val: 50 },
            { label: "Dopo 100%", val: 0 },
          ] as const
        ).map((snap) => (
          <button
            key={snap.label}
            type="button"
            aria-pressed={pos === snap.val}
            onClick={() => setPos(snap.val)}
            className={cn(
              "h-8 rounded-full border px-3 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              pos === snap.val ? "border-neon/45 bg-neon/12 text-neon" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {snap.label}
          </button>
        ))}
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
