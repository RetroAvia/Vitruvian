"use client"

import { CalendarHeart, ShieldCheck, Sparkles } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { getActivePeriodContext } from "@/features/calendar/engine/holidays"
import { useProfile } from "@/features/profile/api/profile"
import { daysBetween, todayISO } from "@/lib/format"

import { useCalendarPeriods, useCheckins } from "../api/checkin"

/** Banner discreto in Dashboard per check-in periodico o festività/periodi attivi. */
export function CheckinBanner() {
  const profileQ = useProfile()
  const checkinsQ = useCheckins()
  const periodsQ = useCalendarPeriods()

  if (checkinsQ.isPending || periodsQ.isPending) return null

  const today = todayISO()
  const periodCtx = getActivePeriodContext(today, periodsQ.data ?? [])
  const latest = (checkinsQ.data ?? [])[0] ?? null
  const cadence = (profileQ.data as { checkin_cadence_days?: number } | null | undefined)?.checkin_cadence_days ?? 14
  const daysSince = latest ? daysBetween(latest.checkin_date, today) : null
  const due = daysSince === null || daysSince >= cadence

  if (!periodCtx.bannerText && !due) return null

  return (
    <div className="space-y-2.5">
      {periodCtx.bannerText && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bia/30 bg-bia/[0.08] px-4 py-3 text-sm shadow-[var(--shadow-card)]"
        >
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-4 shrink-0 text-bia" />
            <span>{periodCtx.bannerText}</span>
          </span>
          <Button asChild size="sm" variant="outline" className="rounded-lg">
            <Link href="/checkin">Gestisci periodo</Link>
          </Button>
        </div>
      )}
      {due && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neon/25 bg-neon/[0.06] px-4 py-3 text-sm shadow-[var(--shadow-card)]">
          <span className="flex items-center gap-2">
            <CalendarHeart className="size-4 shrink-0 text-neon" />
            <span>
              {daysSince === null
                ? "Fai il tuo primo check-in rapido (30 sec): l'app adatta tono, consigli e carico al tuo momento."
                : `Sono passati ${daysSince} giorni dall'ultimo check-in: come stanno andando dieta, palestra ed energia?`}
            </span>
          </span>
          <Button asChild size="sm" className="rounded-lg">
            <Link href="/checkin">
              <Sparkles className="size-3.5" /> Check-in ora
            </Link>
          </Button>
        </div>
      )}
    </div>
  )
}
