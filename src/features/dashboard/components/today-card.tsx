"use client"

import { ArrowRight, Brain, CalendarCheck, CheckCircle2, Dumbbell, FlaskConical, HeartPulse, Lightbulb, Pill, Salad, ScanLine, Sparkles } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo } from "react"
import { toast } from "sonner"

import { useSessionUser } from "@/components/layout/session-user-context"
import { GlassCard } from "@/components/shared/glass-card"
import { ScoreRing } from "@/components/shared/score-ring"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { AdviceCard, useVisibleAdvice } from "@/features/advice/components/advice-view"
import { useHealthContext } from "@/features/advice/hooks/use-health-context"
import { useMentalDailyLogs } from "@/features/mental/api/mental"
import { useDietPlans, useMealLogs, usePlanTree } from "@/features/nutrition/api/nutrition"
import { dayForDate } from "@/features/nutrition/engine/totals"
import { useSkincareLogs, useSkincareProducts, useSkincareRoutines } from "@/features/skincare/api/skincare"
import { useSupplementLogs } from "@/features/supplements/api/supplements"
import { isActiveOn, isScheduled } from "@/features/supplements/engine/analysis"
import { daysBetween, formatDate, shiftISO, todayISO } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"

interface AgendaItem {
  id: string
  icon: typeof Pill
  title: string
  detail: string
  href: string
  tone: "neon" | "warn" | "gain" | "muted"
  progress?: number
}

const TONE: Record<AgendaItem["tone"], string> = {
  neon: "bg-neon/10 text-neon ring-neon/25",
  warn: "bg-warn/10 text-warn ring-warn/25",
  gain: "bg-gain/10 text-gain ring-gain/25",
  muted: "bg-muted text-muted-foreground ring-border",
}

/** Sezione "Il tuo quadro": indice salute, consigli principali e agenda di oggi. */
export function TodayCard() {
  const user = useSessionUser()
  const { advice, score, input, isPending } = useHealthContext()
  const visible = useVisibleAdvice(advice)
  const today = todayISO()
  const from = useMemo(() => shiftISO(todayISO(), -30), [])
  const supLogsQ = useSupplementLogs(from)
  const mealLogsQ = useMealLogs(from)
  const mentalLogsQ = useMentalDailyLogs(7)
  const skinProdQ = useSkincareProducts()
  const skinRoutQ = useSkincareRoutines()
  const skinLogsQ = useSkincareLogs(7)
  const plansQ = useDietPlans()
  const activePlan = (plansQ.data ?? []).find((p) => p.is_active) ?? null
  const treeQ = usePlanTree(activePlan?.id ?? null)

  const agenda = useMemo<AgendaItem[]>(() => {
    if (!input) return []
    const items: AgendaItem[] = []

    const tr = input.training
    const trainingDay = tr?.tree?.days.every((d) => d.day_of_week) ? !tr.today.rest || Boolean(tr.today.doneToday) : null
    if (tr?.hasData) {
      const t = tr.today
      if (t.doneToday) {
        items.push({ id: "training", icon: Dumbbell, title: `Allenamento fatto: ${t.doneToday.title}`, detail: `${t.doneToday.total_sets} serie registrate`, href: "/training", tone: "gain", progress: 1 })
      } else if (t.day) {
        items.push({ id: "training", icon: Dumbbell, title: `Allenamento: ${t.day.label}`, detail: t.day.focus ?? `${t.day.exercises.length} esercizi`, href: "/training?log=1", tone: "neon" })
      } else if (t.rest) {
        items.push({ id: "training", icon: Dumbbell, title: "Riposo dagli allenamenti", detail: "Recupero attivo: una camminata va benissimo", href: "/training", tone: "muted" })
      }
    }

    const activeSups = input.supplements.filter((s) => isActiveOn(s, today))
    const scheduled = activeSups.filter((s) => isScheduled(s, today, trainingDay, supLogsQ.data ?? []))
    const taken = new Set((supLogsQ.data ?? []).filter((l) => l.log_date === today && l.taken).map((l) => l.supplement_id))
    const schedIds = new Set(scheduled.map((s) => s.id))
    const extraTaken = activeSups.filter((s) => !schedIds.has(s.id) && taken.has(s.id)).length
    if (activeSups.length > 0) {
      const done = scheduled.filter((s) => taken.has(s.id)).length
      const hasSched = scheduled.length > 0
      const allSchedDone = hasSched && done === scheduled.length
      items.push({
        id: "sup",
        icon: Pill,
        title: !hasSched
          ? extraTaken > 0
            ? `Integratori: ${extraTaken} presi oggi`
            : `Integratori: ${activeSups.length} disponibili`
          : allSchedDone
            ? `Integratori completati (${done}/${scheduled.length})${extraTaken > 0 ? ` +${extraTaken}` : ""}`
            : `Integratori: ${scheduled.length - done} da prendere${extraTaken > 0 ? ` (+${extraTaken} extra)` : ""}`,
        detail: !hasSched
          ? activeSups.map((s) => s.name).slice(0, 3).join(", ")
          : scheduled.filter((s) => !taken.has(s.id)).map((s) => s.name).slice(0, 3).join(", ") || "Ottimo lavoro · tocca per extra/allenamento",
        href: "/supplements",
        tone: allSchedDone || (!hasSched && extraTaken > 0) ? "gain" : "neon",
        progress: hasSched ? done / scheduled.length : undefined,
      })
    }

    const todayMental = (mentalLogsQ.data?.rows ?? []).find((l) => l.log_date === today)
    items.push({
      id: "mind",
      icon: Brain,
      title: todayMental ? "Check-in mentale fatto" : "Check-in mentale (15s)",
      detail: todayMental ? `Umore ${todayMental.mood_score ?? "—"}/5 · Lucidità ${todayMental.mental_clarity ?? "—"}/5` : "Misura umore, lucidità e stress di oggi",
      href: todayMental ? "/mind" : "/mind?tab=checkin",
      tone: todayMental ? "gain" : "muted",
      progress: todayMental ? 1 : 0,
    })

    const hasSkincare = (skinProdQ.data ?? []).some((p) => p.is_active) || (skinRoutQ.data ?? []).some((r) => r.is_active)
    if (hasSkincare) {
      const skinToday = (skinLogsQ.data ?? []).find((l) => l.log_date === today)
      const skinDoneCount = (skinToday?.am_done ? 1 : 0) + (skinToday?.pm_done ? 1 : 0)
      items.push({
        id: "skincare",
        icon: Sparkles,
        title: skinDoneCount === 2 ? "Skincare AM/PM completata" : `Skincare: ${skinDoneCount}/2 routine`,
        detail: skinDoneCount === 2 ? "Mattina e sera registrate" : !skinToday?.am_done && !skinToday?.pm_done ? "Mattina e sera da segnare" : skinToday?.am_done ? "Manca solo la routine sera (PM)" : "Manca solo la routine mattina (AM)",
        href: "/skincare",
        tone: skinDoneCount === 2 ? "gain" : "neon",
        progress: skinDoneCount / 2,
      })
    }

    const day = treeQ.data ? dayForDate(treeQ.data.days, today) : undefined
    if (day && day.meals.length > 0) {
      const logged = new Set((mealLogsQ.data ?? []).filter((l) => l.log_date === today).map((l) => l.meal_id))
      const done = day.meals.filter((m) => logged.has(m.id)).length
      items.push({
        id: "meals",
        icon: Salad,
        title: done === day.meals.length ? "Pasti di oggi registrati" : `Pasti: ${done}/${day.meals.length} registrati`,
        detail: day.label ?? input.planName ?? "Piano attivo",
        href: "/nutrition",
        tone: done === day.meals.length ? "gain" : "neon",
        progress: done / day.meals.length,
      })
    }

    for (const u of input.medical?.upcoming ?? []) {
      if (u.status === "planned") continue
      items.push({
        id: `due-${u.kind}`,
        icon: HeartPulse,
        title: u.status === "overdue" ? `${u.label}: scaduto` : `${u.label} tra ${u.daysLeft} giorni`,
        detail: `Scadenza ${formatDate(u.dueDate, "medium")}`,
        href: "/reports",
        tone: u.status === "overdue" ? "warn" : "neon",
      })
    }

    const last = input.bio?.latest?.checkup_date
    if (last) {
      const next = shiftISO(last, 35)
      const left = daysBetween(today, next)
      items.push({
        id: "bia",
        icon: ScanLine,
        title: left <= 0 ? "Prossima misurazione BIA: è il momento" : `Prossima misurazione BIA tra ${left} giorni`,
        detail: `Ultima il ${formatDate(last, "medium")} · ogni 4–6 settimane`,
        href: "/checkups?new=1",
        tone: left <= 0 ? "warn" : "muted",
      })
    }

    if (input.labs?.latestDate) {
      const next = shiftISO(input.labs.latestDate, 365)
      const left = daysBetween(today, next)
      if (left <= 45) {
        items.push({
          id: "labs",
          icon: FlaskConical,
          title: left <= 0 ? "Analisi del sangue da rifare" : `Analisi del sangue tra ${left} giorni`,
          detail: `Ultime il ${formatDate(input.labs.latestDate, "medium")}`,
          href: "/labs",
          tone: left <= 0 ? "warn" : "neon",
        })
      }
    }
    return items
  }, [input, today, supLogsQ.data, mealLogsQ.data, treeQ.data, mentalLogsQ.data, skinProdQ.data, skinRoutQ.data, skinLogsQ.data])

  // Festeggia (una sola volta) ogni obiettivo raggiunto
  useEffect(() => {
    const reached = (input?.forecasts ?? []).filter((f) => f.direction === "reached")
    if (reached.length === 0) return
    try {
      const key = `vitruvian-celebrated:${user.id}`
      // versione precedente senza utente: le vittorie già festeggiate restano tali
      const legacy = localStorage.getItem("vitruvian-celebrated")
      if (legacy !== null) {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, legacy)
        localStorage.removeItem("vitruvian-celebrated")
      }
      const done = new Set<string>(JSON.parse(localStorage.getItem(key) ?? "[]") as string[])
      const fresh = reached.filter((f) => !done.has(`${f.key}:${f.target}`))
      if (fresh.length === 0) return
      fresh.forEach((f) => done.add(`${f.key}:${f.target}`))
      localStorage.setItem(key, JSON.stringify([...done]))
      playSound("celebrate")
      toast.success(`Obiettivo raggiunto: ${fresh.map((f) => f.label.toLowerCase()).join(", ")}`, { description: "Grande lavoro. Imposta il prossimo traguardo in Impostazioni." })
    } catch {
      /* storage non disponibile */
    }
  }, [input, user.id])

  if (isPending || !input) {
    return (
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    )
  }

  const top = visible.filter((a) => !a.positive).slice(0, 3)
  const trackable = agenda.filter((it) => it.progress !== undefined)
  const completedCount = trackable.filter((it) => (it.progress ?? 0) >= 1).length
  const allDone = trackable.length > 0 && completedCount === trackable.length

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      <GlassCard raised className="min-w-0 p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
          <div className="flex shrink-0 flex-row items-center justify-between gap-4 sm:flex-col sm:justify-start sm:gap-2">
            <ScoreRing score={score?.score ?? null} size={112} stroke={10} label="Salute" />
            <Button asChild variant="ghost" size="sm" className="rounded-lg text-xs text-muted-foreground">
              <Link href="/advice">Come si calcola</Link>
            </Button>
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <Lightbulb className="size-4 text-neon" />
                Consigli principali
              </h3>
              <Button asChild variant="ghost" size="sm" className="rounded-lg text-neon">
                <Link href="/advice">
                  Tutti ({visible.filter((a) => !a.positive).length})
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>
            {top.length === 0 ? (
              <p className="surface-inset rounded-xl p-4 text-sm text-muted-foreground">Nessuna azione urgente: continua così.</p>
            ) : (
              <div className="stagger space-y-2">
                {top.map((a) => (
                  <AdviceCard key={a.id} a={a} compact />
                ))}
              </div>
            )}
          </div>
        </div>
      </GlassCard>

      <GlassCard className="min-w-0 p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <CalendarCheck className="size-4 text-neon" />
            Agenda di oggi
          </h3>
          {trackable.length > 0 && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular ring-1 ring-inset",
                allDone ? "bg-gain/12 text-gain ring-gain/30" : "bg-muted/60 text-muted-foreground ring-border",
              )}
            >
              {allDone && <CheckCircle2 className="size-3" aria-hidden />}
              {allDone ? "Tutto fatto" : `${completedCount}/${trackable.length}`}
            </span>
          )}
        </div>
        {agenda.length === 0 ? (
          <p className="surface-inset rounded-xl p-4 text-sm text-muted-foreground">Niente in programma.</p>
        ) : (
          <ul className="stagger space-y-2">
            {agenda.map((it) => {
              const Icon = it.icon
              const isDone = it.progress !== undefined && it.progress >= 1
              return (
                <li key={it.id}>
                  <Link
                    href={it.href}
                    className="surface-inset group flex items-center gap-3 rounded-xl p-3 outline-none transition-colors hover:border-neon/30 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg ring-1 ring-inset", TONE[it.tone])}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-sm font-medium">
                        <span className="truncate">{it.title}</span>
                        {isDone && <CheckCircle2 className="size-3.5 shrink-0 text-gain" aria-hidden />}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{it.detail}</span>
                      {it.progress !== undefined && (
                        <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted">
                          <span
                            className={cn("block h-full rounded-full transition-[width] duration-500", it.progress >= 1 ? "bg-gain" : "bg-neon")}
                            style={{ width: `${Math.round(it.progress * 100)}%` }}
                          />
                        </span>
                      )}
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </GlassCard>
    </div>
  )
}
