"use client"

import { Flame, Pill, Plus, ShieldCheck, Sparkles } from "lucide-react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { useSessionUser } from "@/components/layout/session-user-context"
import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { InsightList } from "@/components/shared/insight-list"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { getActivePeriodContext } from "@/features/calendar/engine/holidays"
import { useCalendarPeriods } from "@/features/checkin/api/checkin"
import { useProfile } from "@/features/profile/api/profile"
import { useTraining } from "@/features/training/hooks/use-training"
import { formatDate, formatNumber, isNum, shiftISO, todayISO } from "@/lib/format"
import { useSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import type { Supplement } from "@/types/domain"

import { useSupplementStock } from "../api/stock-store"
import {
  useBatchMarkSupplementsTaken,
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
} from "../engine/analysis"
import { resolveNutrient } from "../engine/nutrients"
import { SupplementCatalogSection } from "./supplement-catalog-section"
import { SupplementChecklistSection } from "./supplement-checklist-section"
import { FREQ_RANK, type FreqFilter, type NutrientGroupFilter, type SortKey, type TotalsMode } from "./supplement-shared"
import { SupplementStockCard } from "./supplement-stock-card"
import { SupplementTotalsSection } from "./supplement-totals-section"

const SupplementFormDialog = dynamic(() => import("./supplement-form-dialog").then((m) => m.SupplementFormDialog), {
  ssr: false,
  loading: () => null,
})

const TRAINING_OVERRIDE_PREFIX = "vitruvian-sup-training-day:"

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
  const user = useSessionUser()
  const supplementsQ = useSupplements()
  const profileQ = useProfile()
  const periodsQ = useCalendarPeriods()
  const today = todayISO()
  const from = useMemo(() => shiftISO(today, -30), [today])
  const logsQ = useSupplementLogs(from)
  const toggle = useToggleSupplementLog(from)
  const batchMark = useBatchMarkSupplementsTaken(from)
  const { stockMap, setServings, adjustServings } = useSupplementStock(user.id)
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
    const activeInsights = supplementInsights(
      supplements,
      totalsMode === "logged" && loggedCalc.takenCount > 0 ? loggedCalc.totals : planCalc.totals,
      selectedDate,
    )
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
      {
        onSuccess: () => {
          if (selectedDate === today && stockMap[s.id]) {
            adjustServings(s.id, taken ? -s.servings_per_day : s.servings_per_day)
          }
        },
        onError: (e) => toast.error("Non salvato", { description: e.message }),
      },
    )
  }

  function onMarkAllScheduled() {
    if (remainingScheduledIds.length === 0) return
    play("celebrate")
    batchMark.mutate(
      { supplementIds: remainingScheduledIds, date: selectedDate },
      {
        onSuccess: () => {
          if (selectedDate === today) {
            for (const id of remainingScheduledIds) {
              const s = supplements.find((x) => x.id === id)
              if (s && stockMap[id]) adjustServings(id, -s.servings_per_day)
            }
          }
          toast.success(`Segnati ${remainingScheduledIds.length} integratori come presi`)
        },
        onError: (e) => toast.error("Errore salvataggio", { description: e.message }),
      },
    )
  }

  const header = (
    <PageHeader
      icon={Pill}
      eyebrow="Salute & Integrazione"
      title="Integratori"
      description="Checklist completa di tutti gli integratori in uso — quotidiani, da allenamento e al bisogno — con scorte, dosi reali e controlli EFSA."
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
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.38fr)_minmax(0,1fr)]">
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
          description="Fotografa le etichette e usa l'AI Bridge, oppure aggiungili a mano. Avrai checklist giornaliera, scorte, totali e controlli EFSA."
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

      <div className="stagger mb-5 grid grid-cols-2 gap-2.5 sm:mb-6 sm:gap-3 lg:grid-cols-4">
        {telemetryTiles.slice(0, 4).map((tile) => (
          <GlassCard key={tile.label} accent={tile.accent} className="p-3 sm:p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{tile.label}</p>
            <p className="mt-1 font-display text-xl font-semibold tabular sm:text-2xl">{tile.value}</p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{tile.hint}</p>
          </GlassCard>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.38fr)_minmax(0,1fr)]">
        <SupplementChecklistSection
          checklist={data.checklist}
          takenSet={takenSet}
          scheduledCount={scheduledItems.length}
          doneScheduled={doneScheduled}
          doneOptional={doneOptional}
          remainingScheduledIds={remainingScheduledIds}
          selectedDate={selectedDate}
          today={today}
          from={from}
          isToday={isToday}
          effectiveTrainingDay={effectiveTrainingDay}
          override={override ?? null}
          batchPending={batchMark.isPending}
          stockMap={stockMap}
          onSelectDate={setSelectedDate}
          onSetTrainingMode={setDayTrainingMode}
          onMarkAllScheduled={onMarkAllScheduled}
          onToggle={onToggle}
        />

        <div className="min-w-0 space-y-6">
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

          <SupplementStockCard
            supplements={supplements}
            stockMap={stockMap}
            onSetServings={setServings}
            onAdjustServings={adjustServings}
          />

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

      {(data.planTotals.length > 0 || data.logged.totals.length > 0) && (
        <SupplementTotalsSection
          totalsMode={totalsMode}
          onTotalsModeChange={setTotalsMode}
          groupFilter={groupFilter}
          onGroupFilterChange={setGroupFilter}
          shownTotalsSource={shownTotalsSource}
          visibleTotals={visibleTotals}
          shownUnknown={shownUnknown}
          isToday={isToday}
          selectedDate={selectedDate}
          takenCount={data.logged.takenCount}
          activeCount={active.length}
        />
      )}

      <SupplementCatalogSection
        active={active}
        suspended={suspended}
        filteredActive={filteredActive}
        takenSet={takenSet}
        stockMap={stockMap}
        freqFilter={freqFilter}
        onFreqFilterChange={setFreqFilter}
        sortBy={sortBy}
        onSortByChange={setSortBy}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        dateLabel={isToday ? "oggi" : formatDate(selectedDate, "short")}
        onToggleTaken={onToggle}
        onEdit={openForm}
      />

      <p className="mt-8 text-center text-[11px] text-muted-foreground">
        Limiti EFSA per adulti sani. In gravidanza, con patologie o farmaci chiedi sempre al medico prima di modificare l&apos;integrazione.
      </p>

      {formOpen && <SupplementFormDialog open={formOpen} onOpenChange={setFormOpen} supplement={editing} />}
    </>
  )
}
