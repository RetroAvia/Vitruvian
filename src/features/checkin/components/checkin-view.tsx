"use client"

import { CalendarHeart, Droplets, Trash2, TriangleAlert } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { useSessionUser } from "@/components/layout/session-user-context"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { analyzeCyclePhase } from "@/features/biometrics/engine/cycle"
import { getActivePeriodContext } from "@/features/calendar/engine/holidays"
import { useProfile, useUpdateProfile } from "@/features/profile/api/profile"
import { formatDate, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Profile, WellbeingCheckin } from "@/types/domain"

import { useCalendarPeriods, useCheckins, useDeleteCheckin } from "../api/checkin"
import { MOOD_TREND_LABELS } from "../engine/recalibration-prompt"
import { CheckinWizard } from "./checkin-wizard"
import { PeriodsCard } from "./periods-card"
import { RecalibrationCard } from "./recalibration-card"

export function CheckinView() {
  const user = useSessionUser()
  const checkinsQ = useCheckins()
  const periodsQ = useCalendarPeriods()
  const profileQ = useProfile()
  const updateProfile = useUpdateProfile()
  const del = useDeleteCheckin()
  const [confirmCheckin, setConfirmCheckin] = useState<WellbeingCheckin | null>(null)
  const today = todayISO()
  const checkins = checkinsQ.data ?? []
  const periods = periodsQ.data ?? []
  const periodCtx = getActivePeriodContext(today, periods)
  const pExt = profileQ.data as
    | (Profile & { cycle_tracking_enabled?: boolean | null; cycle_last_start?: string | null; cycle_length_days?: number | null })
    | null
    | undefined
  const cycleInfo =
    pExt?.sex === "female"
      ? analyzeCyclePhase({
          enabled: pExt.cycle_tracking_enabled,
          lastStart: pExt.cycle_last_start,
          lengthDays: pExt.cycle_length_days,
          today,
        })
      : null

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
        {pExt?.sex === "female" && pExt.cycle_tracking_enabled && (
          <GlassCard className="flex flex-wrap items-center justify-between gap-3 border-bia/30 bg-bia/[0.06] p-4">
            <div className="flex items-start gap-2.5 text-sm">
              <Droplets className="mt-0.5 size-4 shrink-0 text-bia" />
              <div>
                <p className="font-semibold">
                  {cycleInfo ? cycleInfo.label : "Tracciamento ciclo attivo"}
                  {cycleInfo?.retentionExpected && (
                    <span className="ml-2 rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-medium text-warn">
                      ritenzione idrica attesa
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {cycleInfo
                    ? cycleInfo.guidance
                    : "Premi il pulsante qui a fianco il primo giorno di ciclo per sincronizzare le analisi."}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={updateProfile.isPending}
              onClick={async () => {
                try {
                  await updateProfile.mutateAsync({ cycle_last_start: today })
                  toast.success("Data inizio ciclo aggiornata ad oggi")
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Errore aggiornamento")
                }
              }}
              className="rounded-lg"
            >
              <Droplets className="size-3.5 text-bia" />
              Inizio ciclo oggi
            </Button>
          </GlassCard>
        )}
        <div className="grid gap-6 lg:grid-cols-2">
          <CheckinWizard />
          <div className="min-w-0 space-y-6">
            <RecalibrationCard latest={checkins[0] ?? null} periods={periodCtx} name={user.displayName} />
            <PeriodsCard periods={periods} />
          </div>
        </div>

        {checkins.length > 0 && (
          <GlassCard className="p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-semibold">Storico check-in</h2>
            <ul className="space-y-2">
              {checkins.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 rounded-xl surface-inset px-3.5 py-2.5 text-xs">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-semibold">
                      {formatDate(c.checkin_date, "long")} · <span className="text-neon">{MOOD_TREND_LABELS[c.mood_trend]}</span>
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {(
                        [
                          { label: "Dieta", val: c.diet_score, invert: false },
                          { label: "Palestra", val: c.training_score, invert: false },
                          { label: "Energia", val: c.energy_score, invert: false },
                          { label: "Sonno", val: c.sleep_score, invert: false },
                          { label: "Stress", val: c.stress_score, invert: true },
                        ] as const
                      ).map((m) => {
                        const good = m.val != null && (m.invert ? m.val <= 2 : m.val >= 4)
                        const bad = m.val != null && (m.invert ? m.val >= 4 : m.val <= 2)
                        return (
                          <span
                            key={m.label}
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10.5px] font-medium tabular ring-1 ring-inset",
                              good
                                ? "bg-gain/12 text-gain ring-gain/25"
                                : bad
                                  ? "bg-warn/12 text-warn ring-warn/25"
                                  : "bg-muted/70 text-muted-foreground ring-border",
                            )}
                          >
                            {m.label} {m.val ?? "—"}/5
                          </span>
                        )
                      })}
                    </div>
                    {c.context_tags.length > 0 && (
                      <p className="text-[11px] text-bia">{c.context_tags.join(" · ")}</p>
                    )}
                    {c.notes && <p className="italic text-muted-foreground">{c.notes}</p>}
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-9 shrink-0 text-muted-foreground hover:text-danger"
                    aria-label="Elimina check-in"
                    disabled={del.isPending}
                    onClick={() => setConfirmCheckin(c)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          </GlassCard>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmCheckin)}
        onOpenChange={(o) => {
          if (!o) setConfirmCheckin(null)
        }}
        title="Eliminare questo check-in?"
        description={
          confirmCheckin
            ? `Il check-in del ${formatDate(confirmCheckin.checkin_date, "long")} verrà eliminato definitivamente.`
            : ""
        }
        pending={del.isPending}
        onConfirm={async () => {
          if (!confirmCheckin) return
          try {
            await del.mutateAsync(confirmCheckin.id)
            setConfirmCheckin(null)
            toast.success("Check-in eliminato")
          } catch (err) {
            toast.error("Eliminazione non riuscita", { description: err instanceof Error ? err.message : undefined })
          }
        }}
      />
    </>
  )
}
