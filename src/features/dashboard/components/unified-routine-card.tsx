"use client"

import {
  AlertTriangle,
  Brain,
  Check,
  Dumbbell,
  Moon,
  Package,
  Pill,
  Sparkles,
  Sun,
  Wind,
} from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { useSessionUser } from "@/components/layout/session-user-context"
import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { useMentalDailyLogs, useUpsertMentalDailyLog } from "@/features/mental/api/mental"
import { useSkincareLogs, useSkincareProducts, useSkincareRoutines, useUpsertSkincareLog } from "@/features/skincare/api/skincare"
import { analyzeSkincare } from "@/features/skincare/engine/conflicts"
import { useSupplementStock } from "@/features/supplements/api/stock-store"
import { useSupplementLogs, useSupplements, useToggleSupplementLog } from "@/features/supplements/api/supplements"
import { isActiveOn, isScheduled, primaryTiming } from "@/features/supplements/engine/analysis"
import { computeLowStockAlerts } from "@/features/supplements/engine/stock"
import { useTraining } from "@/features/training/hooks/use-training"
import { shiftISO, todayISO } from "@/lib/format"
import { useSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import type { Supplement } from "@/types/domain"

type RoutineSlot = "morning" | "workout" | "evening"

const SLOT_TABS: Array<{ id: RoutineSlot; label: string; icon: typeof Sun }> = [
  { id: "morning", label: "Mattina", icon: Sun },
  { id: "workout", label: "Pre/Post WO", icon: Dumbbell },
  { id: "evening", label: "Sera", icon: Moon },
]

function slotForSupplement(s: Supplement): RoutineSlot {
  const t = primaryTiming(s)
  if (t === "pre_workout" || t === "post_workout") return "workout"
  if (t === "dinner" || t === "bedtime") return "evening"
  return "morning"
}

function defaultSlotForHour(hour: number): RoutineSlot {
  if (hour < 12) return "morning"
  if (hour < 19) return "workout"
  return "evening"
}

function ScoreButtons({
  label,
  value,
  onChange,
  accent,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  accent: "gain" | "warn" | "neon"
}) {
  const activeCls =
    accent === "gain"
      ? "border-gain/50 bg-gain/15 text-gain"
      : accent === "warn"
        ? "border-warn/50 bg-warn/15 text-warn"
        : "border-neon/50 bg-neon/15 text-neon"

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${label} ${n} su 5`}
            aria-pressed={value === n}
            onClick={() => onChange(n)}
            className={cn(
              "size-7 rounded-lg border text-xs font-semibold tabular transition-colors",
              value === n ? activeCls : "border-border/70 bg-background/40 text-muted-foreground hover:text-foreground",
            )}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}

export function UnifiedRoutineCard() {
  const user = useSessionUser()
  const today = todayISO()
  const from30 = useMemo(() => shiftISO(today, -30), [today])

  const [slot, setSlot] = useState<RoutineSlot>(() => defaultSlotForHour(new Date().getHours()))
  const play = useSound()

  const supQ = useSupplements()
  const supLogsQ = useSupplementLogs(from30)
  const toggleSup = useToggleSupplementLog(from30)
  const { stockMap, adjustServings } = useSupplementStock(user.id)

  const skinProdQ = useSkincareProducts()
  const skinRoutQ = useSkincareRoutines()
  const skinLogsQ = useSkincareLogs(30)
  const upsertSkin = useUpsertSkincareLog()

  const mentalLogsQ = useMentalDailyLogs(60)
  const upsertMental = useUpsertMentalDailyLog()

  const training = useTraining()
  const isTrainingDay = useMemo(() => {
    const tr = training.report
    if (!tr?.tree?.days.every((d) => d.day_of_week)) return null
    return !tr.today.rest || Boolean(tr.today.doneToday)
  }, [training.report])

  const todaySupIds = useMemo(() => {
    const s = new Set<string>()
    for (const l of supLogsQ.data ?? []) {
      if (l.log_date === today && l.taken) s.add(l.supplement_id)
    }
    return s
  }, [supLogsQ.data, today])

  const slotSupplements = useMemo(() => {
    const active = (supQ.data ?? []).filter((s) => isActiveOn(s, today))
    const sched = active.filter((s) => isScheduled(s, today, isTrainingDay, supLogsQ.data ?? []))
    return sched.filter((s) => slotForSupplement(s) === slot)
  }, [supQ.data, supLogsQ.data, today, isTrainingDay, slot])

  const lowStockAlerts = useMemo(() => computeLowStockAlerts(supQ.data ?? [], stockMap), [supQ.data, stockMap])

  const todaySkin = useMemo(
    () => (skinLogsQ.data ?? []).find((l) => l.log_date === today) ?? null,
    [skinLogsQ.data, today],
  )
  const skinAnalysis = useMemo(
    () =>
      analyzeSkincare({
        products: skinProdQ.data ?? [],
        routines: skinRoutQ.data ?? [],
        logs: skinLogsQ.data ?? [],
        today,
      }),
    [skinProdQ.data, skinRoutQ.data, skinLogsQ.data, today],
  )
  const skinWarnings = skinAnalysis.alerts.filter((a) => a.tone === "danger" || a.tone === "warn").slice(0, 2)

  const todayMental = useMemo(
    () => (mentalLogsQ.data?.rows ?? []).find((l) => l.log_date === today) ?? null,
    [mentalLogsQ.data, today],
  )
  const [mood, setMood] = useState<number>(3)
  const [stress, setStress] = useState<number>(2)
  const [energy, setEnergy] = useState<number>(3)
  const [showQuickMental, setShowQuickMental] = useState(false)

  function onToggleSup(s: Supplement) {
    const taken = !todaySupIds.has(s.id)
    play(taken ? "check" : "uncheck")
    toggleSup.mutate(
      { supplementId: s.id, date: today, taken },
      {
        onSuccess: () => {
          if (stockMap[s.id]) adjustServings(s.id, taken ? -s.servings_per_day : s.servings_per_day)
        },
        onError: (e) => toast.error("Non salvato", { description: e.message }),
      },
    )
  }

  function onToggleSkin(which: "am" | "pm") {
    const nextAm = which === "am" ? !(todaySkin?.am_done ?? false) : (todaySkin?.am_done ?? false)
    const nextPm = which === "pm" ? !(todaySkin?.pm_done ?? false) : (todaySkin?.pm_done ?? false)
    play((which === "am" ? nextAm : nextPm) ? "check" : "uncheck")
    upsertSkin.mutate(
      {
        log_date: today,
        am_done: nextAm,
        pm_done: nextPm,
        skin_feel: todaySkin?.skin_feel ?? null,
        irritation: todaySkin?.irritation ?? false,
        breakout: todaySkin?.breakout ?? false,
        notes: todaySkin?.notes ?? null,
      },
      { onError: (e) => toast.error("Skincare non salvata", { description: e.message }) },
    )
  }

  async function onSaveQuickMental() {
    try {
      await upsertMental.mutateAsync({
        log_date: today,
        mood_score: mood,
        stress_score: stress,
        energy_score: energy,
        dominant_state: stress >= 4 ? "stressed" : mood >= 4 ? "good" : "neutral",
      })
      play("success")
      setShowQuickMental(false)
      toast.success("Check-in mentale registrato")
    } catch (e) {
      toast.error("Check-in non salvato", { description: e instanceof Error ? e.message : undefined })
    }
  }

  const showSkinAm = slot === "morning"
  const showSkinPm = slot === "evening"

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Sparkles className="size-4 text-primary" />
            Routine Giornaliera Unificata
          </h2>
          <p className="text-xs text-muted-foreground">Integratori, skincare e check-in mentale in 1 tocco</p>
        </div>

        <div className="spatial-segmented inline-flex rounded-xl p-1" role="tablist" aria-label="Fascia routine">
          {SLOT_TABS.map((t) => {
            const Icon = t.icon
            const active = slot === t.id
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSlot(t.id)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors",
                  active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3" />
                {t.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {/* Colonna 1: Integratori della fascia */}
        <div className="surface-inset rounded-xl p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Pill className="size-3.5 text-primary" />
              Integratori
            </span>
            <Link href="/supplements" className="text-[11px] font-medium text-primary hover:underline">
              Tutti
            </Link>
          </div>
          {slotSupplements.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nessuna dose programmata in questa fascia.</p>
          ) : (
            <ul className="space-y-1.5">
              {slotSupplements.slice(0, 4).map((s) => {
                const done = todaySupIds.has(s.id)
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => onToggleSup(s)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors",
                        done ? "border-gain/40 bg-gain/10 text-muted-foreground" : "border-border/70 bg-background/40 hover:border-primary/40",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-4 shrink-0 place-items-center rounded-full border",
                          done ? "border-gain bg-gain text-background" : "border-border",
                        )}
                      >
                        {done && <Check className="size-2.5" strokeWidth={3} />}
                      </span>
                      <span className={cn("truncate font-medium", done && "line-through")}>{s.name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {lowStockAlerts.length > 0 && (
            <Link
              href="/supplements"
              className="mt-2 flex items-center gap-1.5 rounded-lg bg-warn/10 px-2 py-1 text-[10.5px] font-medium text-warn hover:bg-warn/15"
            >
              <Package className="size-3 shrink-0" />
              <span className="truncate">
                {lowStockAlerts.length === 1
                  ? `${lowStockAlerts[0]!.supplementName} in esaurimento`
                  : `${lowStockAlerts.length} scorte basse`}
              </span>
            </Link>
          )}
        </div>

        {/* Colonna 2: Skincare AM/PM */}
        <div className="surface-inset rounded-xl p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Sparkles className="size-3.5 text-bia" />
              Skincare
            </span>
            <Link href="/skincare" className="text-[11px] font-medium text-primary hover:underline">
              Apri
            </Link>
          </div>
          <div className="space-y-1.5">
            {(showSkinAm || slot === "workout") && (
              <button
                type="button"
                onClick={() => onToggleSkin("am")}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
                  todaySkin?.am_done ? "border-gain/40 bg-gain/10 text-muted-foreground" : "border-border/70 bg-background/40 hover:border-primary/40",
                )}
              >
                <span
                  className={cn(
                    "grid size-4 shrink-0 place-items-center rounded-full border",
                    todaySkin?.am_done ? "border-gain bg-gain text-background" : "border-border",
                  )}
                >
                  {todaySkin?.am_done && <Check className="size-2.5" strokeWidth={3} />}
                </span>
                <span className={cn("font-medium", todaySkin?.am_done && "line-through")}>Routine Mattina (AM)</span>
              </button>
            )}
            {(showSkinPm || slot === "workout") && (
              <button
                type="button"
                onClick={() => onToggleSkin("pm")}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
                  todaySkin?.pm_done ? "border-gain/40 bg-gain/10 text-muted-foreground" : "border-border/70 bg-background/40 hover:border-primary/40",
                )}
              >
                <span
                  className={cn(
                    "grid size-4 shrink-0 place-items-center rounded-full border",
                    todaySkin?.pm_done ? "border-gain bg-gain text-background" : "border-border",
                  )}
                >
                  {todaySkin?.pm_done && <Check className="size-2.5" strokeWidth={3} />}
                </span>
                <span className={cn("font-medium", todaySkin?.pm_done && "line-through")}>Routine Sera (PM)</span>
              </button>
            )}
          </div>
          {skinWarnings.length > 0 && (
            <Link
              href="/skincare"
              className="mt-2 flex items-center gap-1.5 rounded-lg bg-warn/10 px-2 py-1 text-[10.5px] font-medium text-warn hover:bg-warn/15"
            >
              <AlertTriangle className="size-3 shrink-0" />
              <span className="truncate">{skinWarnings[0]!.title}</span>
            </Link>
          )}
        </div>

        {/* Colonna 3: Check-in mentale 15s & Regolazione */}
        <div className="surface-inset rounded-xl p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Brain className="size-3.5 text-gain" />
              Mente 15s
            </span>
            <Link href="/mind?tab=breath" className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
              <Wind className="size-3" />
              Respira
            </Link>
          </div>

          {todayMental && !showQuickMental ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-gain">Check-in di oggi completato</p>
              <p className="text-[11px] text-muted-foreground tabular">
                Umore {todayMental.mood_score ?? "—"}/5 · Stress {todayMental.stress_score ?? "—"}/5 · Energia {todayMental.energy_score ?? "—"}/5
              </p>
              <Button size="sm" variant="outline" className="h-7 w-full rounded-lg text-[11px]" onClick={() => setShowQuickMental(true)}>
                Aggiorna rapido
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <ScoreButtons label="Umore" value={mood} onChange={setMood} accent="gain" />
              <ScoreButtons label="Stress" value={stress} onChange={setStress} accent="warn" />
              <ScoreButtons label="Energia" value={energy} onChange={setEnergy} accent="neon" />
              <Button
                size="sm"
                className="h-7 w-full rounded-lg text-[11px]"
                disabled={upsertMental.isPending}
                onClick={onSaveQuickMental}
              >
                {upsertMental.isPending ? "Salvataggio…" : "Salva check-in"}
              </Button>
            </div>
          )}
        </div>
      </div>
    </GlassCard>
  )
}
