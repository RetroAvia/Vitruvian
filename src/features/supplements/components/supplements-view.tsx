"use client"

import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Leaf,
  Moon,
  Pause,
  Pencil,
  Pill,
  Play,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Zap,
  type LucideIcon,
} from "lucide-react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { InsightList } from "@/components/shared/insight-list"
import { PageHeader } from "@/components/shared/page-header"
import { SectionHeader } from "@/components/shared/section-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  SUPPLEMENT_FORM_LABELS,
  SUPPLEMENT_FREQUENCY_LABELS,
  SUPPLEMENT_TIMINGS,
  type SupplementTiming,
} from "@/config/constants"
import { getActivePeriodContext } from "@/features/calendar/engine/holidays"
import { useCalendarPeriods } from "@/features/checkin/api/checkin"
import { useProfile } from "@/features/profile/api/profile"
import { useTraining } from "@/features/training/hooks/use-training"
import { formatDate, formatNumber, isNum, shiftISO, todayISO } from "@/lib/format"
import { useSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import type { Supplement, SupplementFrequency } from "@/types/domain"

import {
  useBatchMarkSupplementsTaken,
  useDeleteSupplement,
  useSetSupplementActive,
  useSupplementLogs,
  useSupplements,
  useToggleSupplementLog,
} from "../api/supplements"
import {
  computeLoggedTotals,
  computeTotals,
  dayChecklist,
  primaryTiming,
  supplementAdherence,
  supplementInsights,
  timingOrder,
  type NutrientTotal,
  type OptionalReason,
} from "../engine/analysis"
import { resolveNutrient, type NutrientDef } from "../engine/nutrients"

const SupplementFormDialog = dynamic(() => import("./supplement-form-dialog").then((m) => m.SupplementFormDialog), {
  ssr: false,
  loading: () => null,
})

type TotalsMode = "logged" | "plan"
type NutrientGroupFilter = "all" | NutrientDef["group"]
type FreqFilter = "all" | SupplementFrequency
type SortKey = "timing" | "name" | "frequency"

const GROUP_FILTERS: Array<{ id: NutrientGroupFilter; label: string }> = [
  { id: "all", label: "Tutti" },
  { id: "vitamin", label: "Vitamine" },
  { id: "mineral", label: "Minerali" },
  { id: "performance", label: "Prestazione" },
  { id: "fatty_acid", label: "Omega-3" },
  { id: "other", label: "Adattogeni & Altro" },
]

const FREQ_FILTERS: Array<{ id: FreqFilter; label: string }> = [
  { id: "all", label: "Tutti" },
  { id: "daily", label: "Tutti i giorni" },
  { id: "training_days", label: "Allenamento" },
  { id: "as_needed", label: "Al bisogno" },
  { id: "weekly", label: "Settimanali" },
  { id: "cycle", label: "A cicli" },
]

const FREQ_RANK: Record<SupplementFrequency, number> = {
  daily: 0,
  cycle: 1,
  training_days: 2,
  weekly: 3,
  as_needed: 4,
}

const REASON_LABELS: Record<OptionalReason, string> = {
  training_days: "Allenamento",
  as_needed: "Al bisogno",
  weekly_done: "Quota sett. OK",
}

const TRAINING_OVERRIDE_PREFIX = "vitruvian-sup-training-day:"

function supplementVisual(s: Supplement): { icon: LucideIcon; cls: string } {
  const n = s.name.toLowerCase()
  const codes = new Set(s.ingredients.map((i) => (resolveNutrient(i.code) ?? resolveNutrient(i.name))?.code ?? i.code.toLowerCase()))

  if (codes.has("melatonin") || n.includes("melatonin") || n.includes("sonno") || n.includes("sleep")) {
    return { icon: Moon, cls: "bg-bia/15 text-bia ring-bia/25" }
  }
  if (codes.has("vitamin_d") || n.includes("vitamina d") || n.includes("d3")) {
    return { icon: Sun, cls: "bg-warn/15 text-warn ring-warn/25" }
  }
  if (codes.has("caffeine") || codes.has("creatine") || n.includes("caffein") || n.includes("creatin") || n.includes("pre-workout")) {
    return { icon: Zap, cls: "bg-neon/15 text-neon ring-neon/25" }
  }
  if (codes.has("protein") || codes.has("eaa") || n.includes("whey") || n.includes("eaa") || n.includes("bcaa") || n.includes("prote")) {
    return { icon: Dumbbell, cls: "bg-neon/15 text-neon ring-neon/25" }
  }
  if (codes.has("zinc") || codes.has("vitamin_c") || n.includes("zinco") || n.includes("immun")) {
    return { icon: Shield, cls: "bg-gain/15 text-gain ring-gain/25" }
  }
  if (codes.has("biotin") || codes.has("hydrolyzed_keratin") || codes.has("collagen") || n.includes("biotin") || n.includes("capelli") || n.includes("collag")) {
    return { icon: Sparkles, cls: "bg-bia/15 text-bia ring-bia/25" }
  }
  if (codes.has("ashwagandha") || codes.has("rhodiola") || codes.has("l_theanine") || n.includes("ashwa") || n.includes("theanin") || n.includes("teanin") || n.includes("rodio")) {
    return { icon: Leaf, cls: "bg-gain/15 text-gain ring-gain/25" }
  }
  return { icon: Pill, cls: "bg-muted text-muted-foreground ring-border" }
}

function readTrainingOverride(date: string): boolean | null {
  if (typeof window === "undefined") return null
  try {
    const raw = localStorage.getItem(`${TRAINING_OVERRIDE_PREFIX}${date}`)
    if (raw === "1") return true
    if (raw === "0") return false
  } catch {
    /* ignore */
  }
  return null
}

function writeTrainingOverride(date: string, val: boolean | null) {
  if (typeof window === "undefined") return
  try {
    const key = `${TRAINING_OVERRIDE_PREFIX}${date}`
    if (val === null) localStorage.removeItem(key)
    else localStorage.setItem(key, val ? "1" : "0")
  } catch {
    /* ignore */
  }
}

export function SupplementsView() {
  const supplementsQ = useSupplements()
  const profileQ = useProfile()
  const periodsQ = useCalendarPeriods()
  const today = todayISO()
  const from = useMemo(() => shiftISO(today, -30), [today])
  const logsQ = useSupplementLogs(from)
  const toggle = useToggleSupplementLog(from)
  const batchMark = useBatchMarkSupplementsTaken(from)
  const play = useSound()

  const [selectedDate, setSelectedDate] = useState(today)
  const [trainingOverrides, setTrainingOverrides] = useState<Record<string, boolean | null>>({})
  const [totalsMode, setTotalsMode] = useState<TotalsMode>("logged")
  const [groupFilter, setGroupFilter] = useState<NutrientGroupFilter>("all")
  const [freqFilter, setFreqFilter] = useState<FreqFilter>("all")
  const [sortBy, setSortBy] = useState<SortKey>("timing")
  const [searchQuery, setSearchQuery] = useState("")
  const [editing, setEditing] = useState<Supplement | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const supplements = useMemo(() => supplementsQ.data ?? [], [supplementsQ.data])
  const allLogs = logsQ.data ?? []
  const sex = profileQ.data?.sex ?? null

  // Giorno di allenamento automatico dalla scheda o dal log reale nella data selezionata
  const { report: training, workouts } = useTraining()
  const workoutLoggedOnDate = useMemo(() => workouts.some((w) => w.workout_date === selectedDate), [workouts, selectedDate])
  const autoTrainingDay = useMemo<boolean | null>(() => {
    if (workoutLoggedOnDate) return true
    if (selectedDate === today && training?.tree?.days.every((d) => d.day_of_week)) {
      return !training.today.rest || Boolean(training.today.doneToday)
    }
    return null
  }, [workoutLoggedOnDate, selectedDate, today, training])

  const override = selectedDate in trainingOverrides ? trainingOverrides[selectedDate] : readTrainingOverride(selectedDate)
  const effectiveTrainingDay = override !== undefined && override !== null ? override : autoTrainingDay

  const setDayTrainingMode = (val: boolean | null) => {
    writeTrainingOverride(selectedDate, val)
    setTrainingOverrides((prev) => ({ ...prev, [selectedDate]: val }))
    play("tap")
  }

  const data = useMemo(() => {
    const planCalc = computeTotals(supplements, sex, selectedDate)
    const loggedCalc = computeLoggedTotals(supplements, allLogs, selectedDate, sex)
    const pausedDates = getActivePeriodContext(today, periodsQ.data ?? []).pausedDates
    const checklist = dayChecklist(supplements, selectedDate, effectiveTrainingDay, allLogs)
    const activeInsights = supplementInsights(supplements, totalsMode === "logged" && loggedCalc.takenCount > 0 ? loggedCalc.totals : planCalc.totals, selectedDate)
    return {
      planTotals: planCalc.totals,
      planUnknown: planCalc.unknown,
      logged: loggedCalc,
      checklist,
      insights: activeInsights,
      adherence: supplementAdherence(supplements, allLogs, today, 14, pausedDates),
    }
  }, [supplements, sex, allLogs, selectedDate, today, effectiveTrainingDay, periodsQ.data, totalsMode])

  const takenSet = data.logged.takenIds
  const scheduledItems = useMemo(() => data.checklist.scheduledGroups.flatMap((g) => g.items), [data.checklist.scheduledGroups])
  const optionalItems = useMemo(() => data.checklist.optionalGroups.flatMap((g) => g.items.map((x) => x.supplement)), [data.checklist.optionalGroups])

  const doneScheduled = scheduledItems.filter((s) => takenSet.has(s.id)).length
  const doneOptional = optionalItems.filter((s) => takenSet.has(s.id)).length
  const remainingScheduledIds = scheduledItems.filter((s) => !takenSet.has(s.id)).map((s) => s.id)
  const pctScheduled = scheduledItems.length > 0 ? doneScheduled / scheduledItems.length : 0

  const isToday = selectedDate === today

  function openForm(s: Supplement | null) {
    setEditing(s)
    setFormOpen(true)
  }

  function onToggle(s: Supplement) {
    const taken = !takenSet.has(s.id)
    const isSched = scheduledItems.some((it) => it.id === s.id)
    play(taken ? "check" : "uncheck")
    if (taken && isSched && doneScheduled + 1 === scheduledItems.length && scheduledItems.length > 1) {
      setTimeout(() => {
        play("celebrate")
        toast.success(isToday ? "Tutti gli integratori programmati di oggi presi" : "Tutti i programmati della giornata completati", {
          description: "Ottima costanza.",
        })
      }, 220)
    }
    toggle.mutate(
      { supplementId: s.id, date: selectedDate, taken },
      { onError: (e) => toast.error("Non salvato", { description: e.message }) },
    )
  }

  function onMarkAllScheduled() {
    if (remainingScheduledIds.length === 0) return
    play("celebrate")
    batchMark.mutate(
      { supplementIds: remainingScheduledIds, date: selectedDate },
      {
        onSuccess: () => toast.success(`Segnati ${remainingScheduledIds.length} integratori come presi`),
        onError: (e) => toast.error("Errore salvataggio", { description: e.message }),
      },
    )
  }

  const header = (
    <PageHeader
      icon={Pill}
      eyebrow="Salute & Integrazione"
      title="Integratori"
      description="Checklist completa di tutti gli integratori in uso — quotidiani, da allenamento e al bisogno — con calcolo reale delle dosi assunte e controlli EFSA."
      actions={
        <>
          <Button variant="outline" className="rounded-xl" onClick={() => openForm(null)}>
            <Plus className="size-4" />
            Aggiungi
          </Button>
          <Button asChild className="rounded-xl">
            <Link href="/bridge?tab=supplements">
              <Sparkles className="size-4" />
              Importa con AI
            </Link>
          </Button>
        </>
      }
    />
  )

  if (supplementsQ.isPending) {
    return (
      <>
        {header}
        <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </>
    )
  }

  const active = supplements.filter((s) => s.is_active)
  const suspended = supplements.filter((s) => !s.is_active)

  if (supplements.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={Pill}
          title="Nessun integratore registrato"
          description="Fotografa le etichette e usa l'AI Bridge, oppure aggiungili a mano. Avrai la checklist giornaliera completa, il totale delle dosi e gli avvisi su sovradosaggi e sinergie."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" className="rounded-xl" onClick={() => openForm(null)}>
                <Plus className="size-4" />
                Aggiungi a mano
              </Button>
              <Button asChild className="rounded-xl">
                <Link href="/bridge?tab=supplements">
                  <Sparkles className="size-4" />
                  Importa con AI
                </Link>
              </Button>
            </div>
          }
        />
        {formOpen && <SupplementFormDialog open={formOpen} onOpenChange={setFormOpen} supplement={editing} />}
      </>
    )
  }

  const shownTotalsSource = totalsMode === "logged" ? data.logged.totals : data.planTotals
  const shownUnknown = totalsMode === "logged" ? data.logged.unknown : data.planUnknown
  const visibleTotals = shownTotalsSource.filter((t) => groupFilter === "all" || t.def.group === groupFilter)

  // KPI dinamici "Assunto nella data selezionata"
  const { highlights } = data.logged
  const hasPlanNutrient = (code: string) => data.planTotals.some((t) => t.def.code === code)
  const telemetryTiles: Array<{ label: string; value: string; hint: string; accent: "neon" | "gain" | "warn" | "bia" }> = [
    {
      label: isToday ? "Presi oggi" : "Presi quel giorno",
      value: `${data.logged.takenCount}/${data.checklist.totalActive}`,
      hint: doneOptional > 0 ? `${doneScheduled}/${scheduledItems.length} prog. + ${doneOptional} extra` : `${doneScheduled}/${scheduledItems.length} programmati`,
      accent: data.logged.takenCount > 0 ? "gain" : "neon",
    },
  ]
  if (hasPlanNutrient("caffeine") || highlights.caffeineMg > 0) {
    telemetryTiles.push({
      label: "Caffeina assunta",
      value: `${formatNumber(highlights.caffeineMg, 0)} mg`,
      hint: highlights.caffeineMg > 400 ? "Oltre limite 400 mg!" : `Su 400 mg EFSA (${Math.round((highlights.caffeineMg / 400) * 100)}%)`,
      accent: highlights.caffeineMg > 400 ? "warn" : "neon",
    })
  }
  if (hasPlanNutrient("protein") || highlights.proteinG > 0) {
    telemetryTiles.push({
      label: "Proteine da integr.",
      value: `${formatNumber(highlights.proteinG, highlights.proteinG % 1 ? 1 : 0)} g`,
      hint: highlights.carbsG > 0 ? `+ ${formatNumber(highlights.carbsG, 1)} g carboidrati` : "Sommate ai totali reali",
      accent: "gain",
    })
  }
  if (hasPlanNutrient("creatine") || highlights.creatineG > 0) {
    telemetryTiles.push({
      label: "Creatina assunta",
      value: `${formatNumber(highlights.creatineG, highlights.creatineG % 1 ? 1 : 0)} g`,
      hint: highlights.creatineG >= 3 ? "Target 3–5 g raggiunto" : "Target giornaliero: 3–5 g",
      accent: highlights.creatineG >= 3 ? "gain" : "bia",
    })
  }
  if (telemetryTiles.length < 4 && (hasPlanNutrient("vitamin_d") || highlights.vitaminDUg > 0)) {
    telemetryTiles.push({
      label: "Vitamina D",
      value: `${formatNumber(highlights.vitaminDUg, 0)} µg`,
      hint: "Limite sicuro 100 µg/giorno",
      accent: "warn",
    })
  }
  if (telemetryTiles.length < 4 && (hasPlanNutrient("zinc") || highlights.zincMg > 0)) {
    telemetryTiles.push({
      label: "Zinco assunto",
      value: `${formatNumber(highlights.zincMg, 0)} mg`,
      hint: "Limite sicuro 25 mg/giorno",
      accent: highlights.zincMg > 25 ? "warn" : "gain",
    })
  }

  // Filtro & ordinamento card "In uso"
  const q = searchQuery.trim().toLowerCase()
  const filteredActive = active
    .filter((s) => freqFilter === "all" || s.frequency === freqFilter)
    .filter((s) => {
      if (!q) return true
      return (
        s.name.toLowerCase().includes(q) ||
        (s.brand ?? "").toLowerCase().includes(q) ||
        (s.purpose ?? "").toLowerCase().includes(q) ||
        s.ingredients.some((i) => (resolveNutrient(i.code)?.name ?? i.name).toLowerCase().includes(q))
      )
    })
    .sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name)
      if (sortBy === "frequency") return FREQ_RANK[a.frequency] - FREQ_RANK[b.frequency] || a.name.localeCompare(b.name)
      return timingOrder(primaryTiming(a)) - timingOrder(primaryTiming(b)) || a.sort_order - b.sort_order || a.name.localeCompare(b.name)
    })

  return (
    <>
      {header}

      {/* Striscia telemetria live */}
      <div className="stagger mb-5 grid grid-cols-2 gap-2.5 sm:mb-6 sm:gap-3 lg:grid-cols-4">
        {telemetryTiles.slice(0, 4).map((tile) => (
          <GlassCard key={tile.label} accent={tile.accent} className="p-3 sm:p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{tile.label}</p>
            <p className="mt-1 font-display text-xl font-semibold tabular sm:text-2xl">{tile.value}</p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{tile.hint}</p>
          </GlassCard>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.38fr_1fr]">
        {/* Checklist completa della giornata */}
        <GlassCard raised accent={doneScheduled === scheduledItems.length && scheduledItems.length > 0 ? "gain" : "neon"} className="p-4 sm:p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <ProgressRing value={pctScheduled} label={`${doneScheduled}/${scheduledItems.length}`} extraCount={doneOptional} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold">{isToday ? "Oggi" : formatDate(selectedDate, "medium")}</h2>
                  {doneOptional > 0 && (
                    <span className="inline-flex items-center rounded-full bg-neon/12 px-2 py-0.5 text-[10.5px] font-semibold text-neon ring-1 ring-inset ring-neon/25">
                      +{doneOptional} extra
                    </span>
                  )}
                </div>
                <p className="text-xs capitalize text-muted-foreground" suppressHydrationWarning>
                  {new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long" }).format(
                    new Date(`${selectedDate}T12:00:00`),
                  )}
                </p>
              </div>
            </div>

            {/* Selettore data */}
            <div className="surface-inset flex items-center justify-between gap-1 rounded-xl p-1 sm:w-auto">
              <Button
                variant="ghost"
                size="icon"
                className="size-8 rounded-lg"
                aria-label="Giorno precedente"
                disabled={selectedDate <= from}
                onClick={() => setSelectedDate(shiftISO(selectedDate, -1))}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <button
                type="button"
                onClick={() => setSelectedDate(today)}
                className="min-w-[84px] px-2 text-center text-xs font-medium hover:text-neon"
              >
                {isToday ? "Oggi" : formatDate(selectedDate, "short")}
              </button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 rounded-lg"
                aria-label="Giorno successivo"
                disabled={selectedDate >= today}
                onClick={() => setSelectedDate(shiftISO(selectedDate, 1))}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>

          {/* Barra modalità giorno (Allenamento / Riposo) + Segna tutti */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl border border-border/70 bg-background/40 p-1 text-[11px]" role="group" aria-label="Tipo giornata">
              <button
                type="button"
                onClick={() => setDayTrainingMode(true)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors",
                  effectiveTrainingDay === true ? "bg-neon/15 text-neon" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Dumbbell className="size-3" />
                Giorno allenamento
              </button>
              <button
                type="button"
                onClick={() => setDayTrainingMode(false)}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-medium transition-colors",
                  effectiveTrainingDay === false ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                Riposo
              </button>
              {override !== null && (
                <button
                  type="button"
                  onClick={() => setDayTrainingMode(null)}
                  className="rounded-lg px-2 py-1 text-[10.5px] text-muted-foreground hover:text-foreground"
                  title="Ripristina rilevamento automatico"
                >
                  Auto
                </button>
              )}
            </div>

            {remainingScheduledIds.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={batchMark.isPending}
                onClick={onMarkAllScheduled}
                className="h-8 rounded-xl text-xs"
              >
                <CheckCheck className="size-3.5 text-gain" />
                Segna tutti ({remainingScheduledIds.length})
              </Button>
            )}
          </div>

          {data.checklist.totalActive === 0 ? (
            <p className="surface-inset rounded-xl p-4 text-center text-sm text-muted-foreground">
              Nessun integratore attivo in questa data.
            </p>
          ) : (
            <div className="space-y-5">
              {/* Programmati oggi */}
              {data.checklist.scheduledGroups.length > 0 && (
                <div className="stagger space-y-4">
                  {data.checklist.scheduledGroups.map((g) => (
                    <div key={`sched-${g.timing}`}>
                      <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                        {g.label}
                      </p>
                      <ul className="space-y-1.5">
                        {g.items.map((s) => (
                          <ChecklistRow key={s.id} s={s} done={takenSet.has(s.id)} onToggle={() => onToggle(s)} />
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {/* Allenamento & Al bisogno (SEMPRE selezionabili) */}
              {data.checklist.optionalGroups.length > 0 && (
                <div className="border-t border-border/70 pt-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-neon/90">
                      Allenamento &amp; Al bisogno ({data.checklist.optionalCount})
                    </p>
                    <span className="text-[11px] text-muted-foreground">Sempre selezionabili · aggiornano i totali in tempo reale</span>
                  </div>
                  <div className="space-y-3.5">
                    {data.checklist.optionalGroups.map((g) => (
                      <div key={`opt-${g.timing}`}>
                        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
                          {g.label}
                        </p>
                        <ul className="space-y-1.5">
                          {g.items.map(({ supplement: s, reason }) => (
                            <ChecklistRow
                              key={s.id}
                              s={s}
                              done={takenSet.has(s.id)}
                              optionalReason={reason}
                              onToggle={() => onToggle(s)}
                            />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </GlassCard>

        {/* Costanza & Sicurezza */}
        <div className="space-y-6">
          <GlassCard className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Costanza (14 giorni)</h2>
                <p className="text-xs text-muted-foreground">Dosi quotidiane programmate spuntate</p>
              </div>
              {data.adherence.streak > 1 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-warn/12 px-2.5 py-0.5 text-[11px] font-semibold text-warn ring-1 ring-inset ring-warn/25">
                  <Flame className="size-3" />
                  {data.adherence.streak} gg di fila
                </span>
              )}
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <p className="font-display text-3xl font-semibold tabular">
                {isNum(data.adherence.pct) ? `${data.adherence.pct}%` : "—"}
              </p>
              {data.adherence.extraTaken > 0 && (
                <span className="rounded-full bg-neon/10 px-2.5 py-0.5 text-[11px] font-medium text-neon ring-1 ring-inset ring-neon/25">
                  +{data.adherence.extraTaken} extra registrati
                </span>
              )}
            </div>
            <div className="mt-3 flex h-16 items-end gap-1" aria-hidden>
              {data.adherence.days.map((d) => {
                const r = d.scheduled > 0 ? d.taken / d.scheduled : 0
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => setSelectedDate(d.date)}
                    className={cn(
                      "group flex h-full flex-1 flex-col justify-end rounded-sm bg-muted/50 transition-all",
                      d.date === selectedDate && "ring-1 ring-neon",
                    )}
                    title={`${formatDate(d.date, "short")}: ${d.taken}/${d.scheduled}${d.extraTaken > 0 ? ` (+${d.extraTaken} extra)` : ""}`}
                  >
                    <div
                      className={cn(
                        "rounded-sm transition-[height] duration-500",
                        r >= 1 ? "bg-gain" : r > 0 ? "bg-warn" : d.extraTaken > 0 ? "bg-neon/70" : "bg-transparent",
                      )}
                      style={{ height: `${Math.max(r > 0 ? r * 100 : d.extraTaken > 0 ? 32 : 0, d.scheduled > 0 ? 6 : 0)}%` }}
                    />
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {data.adherence.pct === null
                ? "Spunta gli integratori di oggi per iniziare a misurare la costanza."
                : "Tocca una barra per aprire o correggere quel giorno."}
            </p>
          </GlassCard>

          <GlassCard className="p-4 sm:p-5">
            <h2 className="mb-3 px-0.5 text-sm font-semibold">Sicurezza &amp; sinergie</h2>
            {data.insights.length === 0 ? (
              <p className="flex items-center gap-2 rounded-xl bg-gain/[0.08] p-3 text-sm text-gain ring-1 ring-inset ring-gain/25">
                <ShieldCheck className="size-4 shrink-0" />
                Nessun sovradosaggio né interazione rilevata.
              </p>
            ) : (
              <InsightList insights={data.insights} />
            )}
          </GlassCard>
        </div>
      </div>

      {/* Tabella Dosi Totali (Assunto oggi vs Piano attivo) */}
      {(data.planTotals.length > 0 || data.logged.totals.length > 0) && (
        <section className="mt-8">
          <SectionHeader
            title="Dosi giornaliere per principio attivo"
            description={
              totalsMode === "logged"
                ? `Somma reale di ciò che hai spuntato ${isToday ? "oggi" : `il ${formatDate(selectedDate, "short")}`}`
                : "Somma teorica di tutti i prodotti attivi. Barra = % limite di sicurezza EFSA (UL)"
            }
            actions={
              <div className="inline-flex rounded-xl border border-border/70 bg-card/50 p-1 text-xs" role="group" aria-label="Modalità calcolo dosi">
                <button
                  type="button"
                  onClick={() => setTotalsMode("logged")}
                  className={cn(
                    "rounded-lg px-3 py-1 font-medium transition-colors",
                    totalsMode === "logged" ? "bg-gain/15 text-gain" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Assunto {isToday ? "oggi" : formatDate(selectedDate, "short")} ({data.logged.takenCount})
                </button>
                <button
                  type="button"
                  onClick={() => setTotalsMode("plan")}
                  className={cn(
                    "rounded-lg px-3 py-1 font-medium transition-colors",
                    totalsMode === "plan" ? "bg-neon/15 text-neon" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Piano attivo ({active.length})
                </button>
              </div>
            }
          />

          <div className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {GROUP_FILTERS.map((f) => {
              const count = f.id === "all" ? shownTotalsSource.length : shownTotalsSource.filter((t) => t.def.group === f.id).length
              if (f.id !== "all" && count === 0) return null
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setGroupFilter(f.id)}
                  className={cn(
                    "h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition-colors",
                    groupFilter === f.id ? "border-neon/40 bg-neon/12 text-neon" : "border-border/70 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {f.label} <span className="opacity-70">({count})</span>
                </button>
              )
            })}
          </div>

          <GlassCard className="overflow-x-auto p-2 sm:p-4">
            {visibleTotals.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                {totalsMode === "logged"
                  ? "Nessun integratore segnato come preso in questa data. Spunta quelli in alto per vedere le dosi reali."
                  : "Nessun principio attivo in questa categoria."}
              </p>
            ) : (
              <table className="w-full min-w-[560px] text-sm tabular">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-2 py-2 font-medium">Principio attivo</th>
                    <th className="px-2 py-2 text-right font-medium">{totalsMode === "logged" ? "Assunto" : "Al giorno"}</th>
                    <th className="px-2 py-2 font-medium">Limite di sicurezza</th>
                    <th className="px-2 py-2 font-medium">Fonti</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTotals.map((t) => (
                    <TotalRow key={t.def.code} t={t} mode={totalsMode} />
                  ))}
                </tbody>
              </table>
            )}
            {shownUnknown.length > 0 && (
              <p className="px-2 pt-3 text-xs text-muted-foreground">
                Senza quantità numerica o unità compatibile: {shownUnknown.map((u) => `${u.name} (${u.supplementName})`).join(", ")}.
              </p>
            )}
          </GlassCard>
        </section>
      )}

      {/* Libreria In Uso con filtri, ricerca e toggle rapido */}
      <section className="mt-8">
        <SectionHeader
          title={`In uso (${active.length})`}
          description="Segna rapidamente ciò che hai preso, oppure modifica dose, orari e composizione"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cerca prodotto o attivo…"
                  className="h-9 w-48 rounded-xl pl-8 text-xs sm:w-56"
                />
              </div>
              <NativeSelect
                aria-label="Ordina integratori"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="h-9 w-36 rounded-xl text-xs"
              >
                <option value="timing">Per orario</option>
                <option value="name">Per nome</option>
                <option value="frequency">Per frequenza</option>
              </NativeSelect>
            </div>
          }
        />

        <div className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {FREQ_FILTERS.map((f) => {
            const count = f.id === "all" ? active.length : active.filter((s) => s.frequency === f.id).length
            if (f.id !== "all" && count === 0) return null
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFreqFilter(f.id)}
                className={cn(
                  "h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition-colors",
                  freqFilter === f.id ? "border-neon/40 bg-neon/12 text-neon" : "border-border/70 text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label} <span className="opacity-70">({count})</span>
              </button>
            )
          })}
        </div>

        <div className="stagger grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredActive.map((s) => (
            <SupplementCard
              key={s.id}
              s={s}
              taken={takenSet.has(s.id)}
              onToggleTaken={() => onToggle(s)}
              onEdit={() => openForm(s)}
              dateLabel={isToday ? "oggi" : formatDate(selectedDate, "short")}
            />
          ))}
        </div>
        {filteredActive.length === 0 && (
          <p className="surface-inset mt-3 rounded-xl p-6 text-center text-sm text-muted-foreground">
            Nessun integratore corrisponde ai filtri selezionati.
          </p>
        )}
      </section>

      {suspended.length > 0 && (
        <section className="mt-8">
          <SectionHeader title={`Sospesi (${suspended.length})`} description="Non contano nelle dosi e nella checklist" />
          <div className="grid gap-3 opacity-80 md:grid-cols-2 xl:grid-cols-3">
            {suspended.map((s) => (
              <SupplementCard
                key={s.id}
                s={s}
                taken={false}
                onToggleTaken={() => undefined}
                onEdit={() => openForm(s)}
                dateLabel="oggi"
              />
            ))}
          </div>
        </section>
      )}

      <p className="mt-8 text-center text-[11px] text-muted-foreground">
        Limiti EFSA per adulti sani. In gravidanza, con patologie o farmaci chiedi sempre al medico prima di modificare l&apos;integrazione.
      </p>

      {formOpen && <SupplementFormDialog open={formOpen} onOpenChange={setFormOpen} supplement={editing} />}
    </>
  )
}

function ChecklistRow({
  s,
  done,
  optionalReason,
  onToggle,
}: {
  s: Supplement
  done: boolean
  optionalReason?: OptionalReason
  onToggle: () => void
}) {
  const vis = supplementVisual(s)
  const Icon = vis.icon

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={done}
        className={cn(
          "flex min-h-[58px] w-full items-center gap-3 rounded-xl border p-3 text-left transition-all duration-200 active:scale-[0.99] outline-none focus-visible:ring-2 focus-visible:ring-ring",
          done
            ? "border-gain/35 bg-gain/[0.08]"
            : optionalReason
              ? "border-border/70 bg-background/40 hover:border-neon/35"
              : "surface-inset hover:border-neon/35",
        )}
      >
        <span
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-full ring-1 ring-inset transition-colors",
            done ? "bg-gain text-background ring-gain" : "ring-border",
          )}
        >
          {done && <Check className="animate-pop size-3.5" strokeWidth={3} />}
        </span>

        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg ring-1 ring-inset", vis.cls)}>
          <Icon className="size-4" />
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className={cn("truncate text-sm font-medium", done && "text-muted-foreground line-through decoration-gain/60")}>
              {s.name}
            </span>
            {optionalReason && !done && (
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {REASON_LABELS[optionalReason]}
                {optionalReason === "training_days" && s.days_per_week ? ` · ${s.days_per_week}/s` : ""}
              </span>
            )}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {s.dose_label ?? SUPPLEMENT_FORM_LABELS[s.form]}
            {s.servings_per_day !== 1 && ` × ${formatNumber(s.servings_per_day, s.servings_per_day % 1 ? 1 : 0)}`}
            {s.brand ? ` · ${s.brand}` : ""}
          </span>
        </span>
      </button>
    </li>
  )
}

function ProgressRing({ value, label, extraCount }: { value: number; label: string; extraCount?: number }) {
  const r = 23
  const c = 2 * Math.PI * r
  return (
    <div className="relative grid size-15 shrink-0 place-items-center">
      {value >= 1 && <span className="animate-ring-burst absolute inset-0 rounded-full ring-2 ring-gain" aria-hidden />}
      <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--muted)" strokeWidth="5" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke={value >= 1 ? "var(--gain)" : "var(--neon)"}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(value, 1))}
          style={{ transition: "stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1), stroke 0.3s" }}
        />
      </svg>
      <div className="relative text-center leading-none">
        <span className="block text-xs font-semibold tabular">{label}</span>
        {extraCount && extraCount > 0 ? <span className="block text-[9px] font-medium text-neon">+{extraCount}</span> : null}
      </div>
    </div>
  )
}

const STATUS_BAR: Record<NutrientTotal["status"], string> = {
  ok: "bg-gain",
  near: "bg-warn",
  over: "bg-danger",
  none: "bg-muted-foreground/40",
}

function TotalRow({ t, mode }: { t: NutrientTotal; mode: TotalsMode }) {
  const shownValue = mode === "logged" ? t.perDay : t.def.basis === "avg" ? t.avg : t.perDay
  const d = t.def.unit === "g" ? (shownValue % 1 ? 2 : 1) : shownValue < 10 && shownValue % 1 ? 1 : 0
  return (
    <tr className="border-t border-border/60 transition-colors hover:bg-muted/20">
      <td className="px-2 py-2.5">
        <div className="flex items-center gap-1.5">
          <p className="font-medium">{t.def.name}</p>
          {t.def.isCustom && (
            <span className="rounded bg-muted px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-muted-foreground">
              Extra
            </span>
          )}
        </div>
        {isNum(t.pctRi) && <p className="text-[11px] text-muted-foreground">{formatNumber(t.pctRi, 0)}% del fabbisogno</p>}
      </td>
      <td className="whitespace-nowrap px-2 py-2.5 text-right font-semibold">
        {formatNumber(shownValue, d)} {t.def.unit}
        {mode === "plan" && t.def.basis === "avg" && Math.abs(t.avg - t.perDay) > 0.01 && (
          <span className="block text-[11px] font-normal text-muted-foreground">media settimanale</span>
        )}
      </td>
      <td className="min-w-[160px] px-2 py-2.5">
        {isNum(t.pctUl) && isNum(t.def.ul) ? (
          <div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className={cn("animate-grow-x h-full rounded-full", STATUS_BAR[t.status])} style={{ width: `${Math.min(t.pctUl, 100)}%` }} />
            </div>
            <p className={cn("mt-1 text-[11px]", t.status === "over" ? "text-danger" : t.status === "near" ? "text-warn" : "text-muted-foreground")}>
              {formatNumber(t.pctUl, 0)}% di {formatNumber(t.def.ul, 0)} {t.def.unit}
              {t.def.ulSupplementOnly && " (solo integratori)"}
            </p>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Nessun limite EFSA stabilito</span>
        )}
      </td>
      <td className="px-2 py-2.5 text-xs text-muted-foreground">{t.sources.map((src) => src.supplementName).join(", ")}</td>
    </tr>
  )
}

function SupplementCard({
  s,
  taken,
  onToggleTaken,
  onEdit,
  dateLabel,
}: {
  s: Supplement
  taken: boolean
  onToggleTaken: () => void
  onEdit: () => void
  dateLabel: string
}) {
  const setActive = useSetSupplementActive()
  const del = useDeleteSupplement()
  const play = useSound()
  const [confirm, setConfirm] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const vis = supplementVisual(s)
  const Icon = vis.icon

  const shownIngredients = expanded ? s.ingredients : s.ingredients.slice(0, 6)

  return (
    <GlassCard accent={taken ? "gain" : "none"} className="hover-lift flex flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ring-1 ring-inset", vis.cls)}>
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{s.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {[s.brand, s.dose_label ?? SUPPLEMENT_FORM_LABELS[s.form]].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-0.5">
          <Button variant="ghost" size="icon" className="size-8 rounded-lg" aria-label={`Modifica ${s.name}`} onClick={onEdit}>
            <Pencil className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-lg"
            aria-label={s.is_active ? `Sospendi ${s.name}` : `Riprendi ${s.name}`}
            onClick={() => {
              play("tap")
              setActive.mutate(
                { id: s.id, active: !s.is_active, today: todayISO(), startDate: s.start_date },
                {
                  onSuccess: () => toast.success(s.is_active ? `${s.name} sospeso` : `${s.name} di nuovo in uso`),
                  onError: (e) => toast.error(e.message),
                },
              )
            }}
          >
            {s.is_active ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-lg text-danger hover:text-danger"
            aria-label={`Elimina ${s.name}`}
            onClick={() => setConfirm(true)}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1">
        <span className="rounded-full bg-accent/60 px-2 py-0.5 text-[11px] text-foreground/85">
          {formatNumber(s.servings_per_day, s.servings_per_day % 1 ? 1 : 0)}×/giorno · {SUPPLEMENT_FREQUENCY_LABELS[s.frequency]}
          {s.days_per_week && s.frequency !== "daily" ? ` (${s.days_per_week}/sett.)` : ""}
        </span>
        {s.timing.map((t) => (
          <span key={t} className="rounded-full bg-neon/10 px-2 py-0.5 text-[11px] font-medium text-neon">
            {SUPPLEMENT_TIMINGS[t as SupplementTiming] ?? t}
          </span>
        ))}
      </div>

      {s.ingredients.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs">
          {shownIngredients.map((i) => (
            <li key={`${i.code}-${i.name}`} className="flex justify-between gap-2">
              <span className="truncate text-muted-foreground">{resolveNutrient(i.code)?.name ?? i.name}</span>
              <span className="whitespace-nowrap font-medium tabular">
                {isNum(i.amount) ? `${formatNumber(i.amount, i.amount % 1 ? 2 : 0)} ${i.unit ?? ""}` : "—"}
              </span>
            </li>
          ))}
          {s.ingredients.length > 6 && (
            <li>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-neon hover:underline"
              >
                <ChevronDown className={cn("size-3 transition-transform", expanded && "rotate-180")} />
                {expanded ? "Mostra meno" : `Mostra altri ${s.ingredients.length - 6}`}
              </button>
            </li>
          )}
        </ul>
      )}

      {s.purpose && <p className="mt-3 text-xs italic text-muted-foreground">{s.purpose}</p>}

      {s.is_active && (
        <div className="mt-auto pt-3">
          <button
            type="button"
            onClick={onToggleTaken}
            aria-pressed={taken}
            className={cn(
              "flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-all active:scale-[0.98]",
              taken
                ? "border-gain/40 bg-gain/12 text-gain"
                : "border-border/70 bg-background/40 text-muted-foreground hover:border-neon/35 hover:text-foreground",
            )}
          >
            <Check className={cn("size-3.5", taken ? "opacity-100" : "opacity-60")} strokeWidth={taken ? 3 : 2} />
            {taken ? `Preso ${dateLabel}` : `Segna preso ${dateLabel}`}
          </button>
        </div>
      )}

      {!s.is_active && s.end_date && (
        <p className="mt-auto pt-2 text-[11px] text-muted-foreground">Sospeso dal {formatDate(s.end_date, "short")}</p>
      )}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Eliminare ${s.name}?`}
        description="Verranno eliminati anche i giorni spuntati nella checklist. Se l'hai solo interrotto, usa “Sospendi”."
        pending={del.isPending}
        onConfirm={async () => {
          try {
            await del.mutateAsync(s.id)
            setConfirm(false)
            toast.success("Integratore eliminato")
          } catch (e) {
            toast.error("Eliminazione non riuscita", { description: e instanceof Error ? e.message : undefined })
          }
        }}
      />
    </GlassCard>
  )
}
