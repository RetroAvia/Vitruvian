"use client"

import { CalendarHeart, Trash2, TriangleAlert } from "lucide-react"

import { useSessionUser } from "@/components/layout/session-user-context"
import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { getActivePeriodContext } from "@/features/calendar/engine/holidays"
import { formatDate, todayISO } from "@/lib/format"

import { useCalendarPeriods, useCheckins, useDeleteCheckin } from "../api/checkin"
import { MOOD_TREND_LABELS } from "../engine/recalibration-prompt"
import { CheckinWizard } from "./checkin-wizard"
import { PeriodsCard } from "./periods-card"
import { RecalibrationCard } from "./recalibration-card"

export function CheckinView() {
  const user = useSessionUser()
  const checkinsQ = useCheckins()
  const periodsQ = useCalendarPeriods()
  const del = useDeleteCheckin()
  const today = todayISO()
  const checkins = checkinsQ.data ?? []
  const periods = periodsQ.data ?? []
  const periodCtx = getActivePeriodContext(today, periods)

  const header = (
    <PageHeader
      icon={CalendarHeart}
      eyebrow="Continuità & Equilibrio"
      title="Check-in e Periodi"
      description="Monitora come ti senti ogni 1–4 settimane, ricalibra con l'IA nei periodi intensi o d'oro e gestisci feste italiane, esami e vacanze."
    />
  )

  if (checkinsQ.isPending || periodsQ.isPending) {
    return (
      <>
        {header}
        <Skeleton className="h-96 rounded-2xl" />
      </>
    )
  }

  if (checkinsQ.error || periodsQ.error) {
    return (
      <>
        {header}
        <EmptyState icon={TriangleAlert} title="Impossibile caricare i check-in" description={(checkinsQ.error ?? periodsQ.error)?.message} />
      </>
    )
  }

  return (
    <>
      {header}
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <CheckinWizard />
          <div className="space-y-6">
            <RecalibrationCard latest={checkins[0] ?? null} periods={periodCtx} name={user.displayName} />
            <PeriodsCard periods={periods} />
          </div>
        </div>

        {checkins.length > 0 && (
          <GlassCard className="p-5">
            <h2 className="mb-3 text-sm font-semibold">Storico check-in</h2>
            <ul className="space-y-2">
              {checkins.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl surface-inset px-3.5 py-2.5 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold">
                      {formatDate(c.checkin_date, "long")} · <span className="text-neon">{MOOD_TREND_LABELS[c.mood_trend]}</span>
                    </p>
                    <p className="text-muted-foreground">
                      Dieta {c.diet_score ?? "—"}/5 · Palestra {c.training_score ?? "—"}/5 · Energia {c.energy_score ?? "—"}/5 · Sonno {c.sleep_score ?? "—"}/5 · Stress {c.stress_score ?? "—"}/5
                    </p>
                    {c.context_tags.length > 0 && (
                      <p className="text-[11px] text-bia">{c.context_tags.join(" · ")}</p>
                    )}
                    {c.notes && <p className="italic text-muted-foreground">{c.notes}</p>}
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-8 shrink-0 text-muted-foreground hover:text-danger"
                    aria-label="Elimina check-in"
                    onClick={() => void del.mutateAsync(c.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          </GlassCard>
        )}
      </div>
    </>
  )
}
