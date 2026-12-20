"use client"

import { BatteryCharging, Sparkles } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { daysBetween, formatDate, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"

import { useTraining } from "../hooks/use-training"

/** Banner discreto in Dashboard quando lo scarico è attivo, consigliato (≥60/100) o programmato entro 7 giorni. */
export function DeloadDashboardBanner() {
  const { report, isPending } = useTraining()
  if (isPending || !report) return null

  const deload = report.deload
  const today = todayISO()

  if (deload.activePeriod) {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bia/35 bg-bia/[0.08] px-4 py-3 text-sm shadow-[var(--shadow-card)]"
      >
        <span className="flex items-center gap-2">
          <BatteryCharging className="size-4 shrink-0 text-bia" />
          <span>Settimana di scarico attiva · Progressi e streak protetti</span>
        </span>
        <Button asChild size="sm" variant="outline" className="rounded-lg">
          <Link href="/training">Gestisci</Link>
        </Button>
      </div>
    )
  }

  if (deload.level === "recommended" || deload.level === "urgent") {
    const urgent = deload.level === "urgent"
    return (
      <div
        role="status"
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-[var(--shadow-card)]",
          urgent ? "border-warn/40 bg-warn/[0.08]" : "border-neon/30 bg-neon/[0.06]",
        )}
      >
        <span className="flex items-center gap-2">
          <Sparkles className={cn("size-4 shrink-0", urgent ? "text-warn" : "text-neon")} />
          <span>
            {deload.headline} (Fatica {deload.score}/100)
          </span>
        </span>
        <Button asChild size="sm" className="rounded-lg">
          <Link href="/training">Attiva scarico</Link>
        </Button>
      </div>
    )
  }

  if (deload.upcomingPeriod && daysBetween(today, deload.upcomingPeriod.start_date) <= 7) {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bia/25 bg-bia/[0.05] px-4 py-3 text-sm shadow-[var(--shadow-card)]"
      >
        <span className="flex items-center gap-2">
          <BatteryCharging className="size-4 shrink-0 text-bia" />
          <span>Scarico programmato dal {formatDate(deload.upcomingPeriod.start_date, "medium")}</span>
        </span>
        <Button asChild size="sm" variant="outline" className="rounded-lg">
          <Link href="/training">Vedi</Link>
        </Button>
      </div>
    )
  }

  return null
}
