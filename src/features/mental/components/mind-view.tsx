"use client"

import {
  Activity,
  AlertCircle,
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Compass,
  Dumbbell,
  Flower2,
  HelpCircle,
  MessageSquarePlus,
  Moon,
  ShieldCheck,
  Sparkles,
  Wind,
  X,
} from "lucide-react"
import dynamic from "next/dynamic"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { PageHeader } from "@/components/shared/page-header"
import { ScoreRing } from "@/components/shared/score-ring"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useHealthDays } from "@/features/health/api/health"
import { summarizeHealth } from "@/features/health/engine/health"
import { useWorkouts } from "@/features/training/api/training"
import { todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

import { useDreamJournal } from "../api/dreams"
import { useCognitiveDailyLoad, useMentalDailyLogs, useRegulationSessions, useThoughtJournal } from "../api/mental"
import { analyzeMindBodyCorrelations } from "../engine/correlations"
import { evaluateDreamSoftAlert } from "../engine/dreams"
import { extractMeditationStats } from "../engine/meditation"
import { computeMindBodyReadiness } from "../engine/readiness"
import { MentalCheckinCard } from "./mental-checkin-card"
import { QuickCbtCard } from "./quick-cbt-card"
import { StudyTrainingPanel } from "./study-training-panel"

const TabSkeleton = () => <Skeleton className="h-80 rounded-2xl" />

const BreathingPlayer = dynamic(() => import("./breathing-player").then((m) => m.BreathingPlayer), {
  ssr: false,
  loading: TabSkeleton,
})
const MeditationStudio = dynamic(() => import("./meditation-studio").then((m) => m.MeditationStudio), {
  ssr: false,
  loading: TabSkeleton,
})
const MindBodyCharts = dynamic(() => import("./mind-body-charts").then((m) => m.MindBodyCharts), {
  ssr: false,
  loading: TabSkeleton,
})
const ThoughtDrawer = dynamic(() => import("./thought-drawer").then((m) => m.ThoughtDrawer), {
  ssr: false,
  loading: TabSkeleton,
})
const DreamJournalView = dynamic(() => import("./dreams/dream-journal-view").then((m) => m.DreamJournalView), {
  ssr: false,
  loading: TabSkeleton,
})
const DreamPatternsCard = dynamic(() => import("./dreams/dream-patterns-card").then((m) => m.DreamPatternsCard), {
  ssr: false,
  loading: TabSkeleton,
})

type MindTab = "overview" | "checkin" | "meditation" | "reset" | "thoughts" | "dreams" | "trends"

const VALID_TABS: MindTab[] = ["overview", "checkin", "meditation", "reset", "thoughts", "dreams", "trends"]
const GUIDE_STORAGE_KEY = "vitruvian-mind-guide-dismissed"

const BAND_META = {
  peak: { label: "Picco", cls: "text-gain border-gain/40 bg-gain/12", ring: "gain" as const, accent: "gain" as const, bar: "bg-gain" },
  steady: { label: "Solido", cls: "text-neon border-neon/40 bg-neon/12", ring: "neon" as const, accent: "neon" as const, bar: "bg-neon" },
  caution: { label: "Attenzione", cls: "text-warn border-warn/40 bg-warn/12", ring: "warn" as const, accent: "warn" as const, bar: "bg-warn" },
  overload: { label: "Sovraccarico", cls: "text-danger border-danger/40 bg-danger/12", ring: "danger" as const, accent: "danger" as const, bar: "bg-danger" },
} as const

function trainingAdvice(mode: "push" | "normal" | "reduced" | "deload") {
  switch (mode) {
    case "push":
      return { title: "Spingi / Progressione", detail: "Recupero ottimale: via libera a progressioni e carichi pieni." }
    case "normal":
      return { title: "Piano regolare", detail: "Mantieni la scheda prevista rispettando il buffer tecnico." }
    case "reduced":
      return { title: "Volume ridotto", detail: "Taglia 1–2 serie per esercizio o fermati attorno a RPE 7." }
    case "deload":
      return { title: "Scarico attivo", detail: "Prediligi mobilità, camminata o una seduta tecnica leggera." }
  }
}

function studyAdvice(capPct: number) {
  if (capPct === 0) {
    return { title: "Capacità piena", detail: "Nessun limite protettivo necessario per le sessioni di studio." }
  }
  const abs = Math.abs(capPct)
  if (abs >= 25) {
    return { title: `Modalità protettiva (${capPct}%)`, detail: `Solo ripassi prioritari: riduci il volume di studio del ${abs}% ed evita maratone.` }
  }
  return { title: `Riduci carico del ${abs}%`, detail: "Usa blocchi più brevi e inserisci pause respiratorie tra una sessione e l'altra." }
}

function BreakdownBar({ label, score, hint, colorClass }: { label: string; score: number; hint: string; colorClass: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="font-mono text-xs font-semibold tabular text-foreground">{score}/100</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted/80">
        <div className={cn("h-full rounded-full transition-all duration-700 ease-out", colorClass)} style={{ width: `${Math.max(4, score)}%` }} />
      </div>
      <p className="text-[10.5px] text-muted-foreground">{hint}</p>
    </div>
  )
}

export function MindView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const today = todayISO()
  const experienceMode = useUiStore((s) => s.experienceMode)

  const rawTab = searchParams.get("tab")
  const activeTab: MindTab = VALID_TABS.includes(rawTab as MindTab) ? (rawTab as MindTab) : "overview"

  const [guideOpen, setGuideOpen] = useState(false)
  const [guideDismissed, setGuideDismissed] = useState(true)

  useEffect(() => {
    try {
      setGuideDismissed(localStorage.getItem(GUIDE_STORAGE_KEY) === "1")
    } catch {
      setGuideDismissed(true)
    }
  }, [])

  const logsQ = useMentalDailyLogs(60)
  const thoughtsQ = useThoughtJournal(80)
  const dreamsQ = useDreamJournal(60)
  const sessionsQ = useRegulationSessions(40)
  const cognitiveQ = useCognitiveDailyLoad(60)
  const healthQ = useHealthDays(60)
  const workoutsQ = useWorkouts()

  const mentalLogs = logsQ.data?.rows ?? []
  const migrationMissing = Boolean(logsQ.data?.migrationMissing || thoughtsQ.data?.migrationMissing)
  const thoughts = thoughtsQ.data?.rows ?? []
  const dreams = dreamsQ.data?.rows ?? []
  const dreamsUsingLocalFallback = Boolean(dreamsQ.data?.usingLocalFallback)
  const sessions = sessionsQ.data ?? []
  const cognitiveLoads = cognitiveQ.data ?? []
  const healthDays = healthQ.data ?? []
  const workouts = workoutsQ.data ?? []

  const dreamAlert = useMemo(() => evaluateDreamSoftAlert(dreams, today), [dreams, today])

  const todayLog = useMemo(() => mentalLogs.find((l) => l.log_date === today) ?? null, [mentalLogs, today])
  // Fix: only use exact-today cognitive load for Readiness so stale days never distort today's policy
  const todayCog = useMemo(() => cognitiveLoads.find((c) => c.day === today) ?? null, [cognitiveLoads, today])
  const exactTodayHealth = useMemo(() => healthDays.find((h) => h.day === today) ?? null, [healthDays, today])
  const healthSummary = useMemo(() => summarizeHealth(healthDays, today), [healthDays, today])
  const parkedCount = useMemo(() => thoughts.filter((t) => t.status === "parked").length, [thoughts])
  const meditationStats = useMemo(() => extractMeditationStats(sessions, today), [sessions, today])

  const readiness = useMemo(
    () =>
      computeMindBodyReadiness({
        sleepHours7d: healthSummary?.sleep_min?.avg7 ?? null,
        sleepHoursToday: exactTodayHealth?.sleep_min != null ? exactTodayHealth.sleep_min / 60 : null,
        hrv7d: healthSummary?.hrv_ms?.avg7 ?? null,
        hrv28d: healthSummary?.hrv_ms?.avg28 ?? null,
        rhr7d: healthSummary?.resting_hr?.avg7 ?? null,
        rhr28d: healthSummary?.resting_hr?.avg28 ?? null,
        mentalLog: todayLog,
        cognitiveLoad: todayCog,
      }),
    [healthSummary, exactTodayHealth, todayLog, todayCog],
  )

  const insights = useMemo(
    () =>
      analyzeMindBodyCorrelations({
        mentalLogs,
        healthDays,
        workoutsDates: new Set(workouts.map((w) => w.workout_date)),
        sessions,
        cognitiveLoads,
      }),
    [mentalLogs, healthDays, workouts, sessions, cognitiveLoads],
  )

  const setTab = (tab: MindTab) => {
    const url = tab === "overview" ? "/mind" : `/mind?tab=${tab}`
    router.replace(url, { scroll: false })
  }

  const dismissGuide = () => {
    setGuideOpen(false)
    setGuideDismissed(true)
    try {
      localStorage.setItem(GUIDE_STORAGE_KEY, "1")
    } catch {
      /* ignore */
    }
  }

  const showOnboardingGuide = guideOpen || (!guideDismissed && !logsQ.isPending && mentalLogs.length === 0)
  const bandMeta = BAND_META[readiness.band]
  const training = trainingAdvice(readiness.recommendedTrainingMode)
  const study = studyAdvice(readiness.recommendedStudyCapPct)

  if (logsQ.isPending && healthQ.isPending) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-16 w-72 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
        <div className="grid gap-4 xl:grid-cols-2">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    )
  }

  const tabs: Array<{ id: MindTab; label: string; icon: typeof Compass; badge?: string; badgeTone?: "gain" | "warn" | "muted" }> = [
    { id: "overview", label: "Panoramica", icon: Compass },
    { id: "checkin", label: "Check-in", icon: Sparkles, badge: todayLog ? "Fatto" : "15s", badgeTone: todayLog ? "gain" : "muted" },
    {
      id: "meditation",
      label: "Meditazione",
      icon: Flower2,
      badge: meditationStats.totalMinutes > 0 ? `${meditationStats.totalMinutes}m` : "3 livelli",
      badgeTone: meditationStats.totalMinutes > 0 ? "gain" : "muted",
    },
    { id: "reset", label: "Reset Respiro", icon: Wind, badge: "90s", badgeTone: "muted" },
    { id: "thoughts", label: "Pensieri CBT", icon: MessageSquarePlus, badge: parkedCount > 0 ? String(parkedCount) : undefined, badgeTone: "warn" },
    { id: "dreams", label: "Sogni", icon: Moon, badge: dreams.length > 0 ? String(dreams.length) : undefined, badgeTone: dreamAlert ? "warn" : "muted" },
    { id: "trends", label: "Trend & Analisi", icon: Activity, badge: insights.length > 0 ? String(insights.length) : undefined, badgeTone: "gain" },
  ]

  return (
    <div className="space-y-5 pb-6 sm:space-y-6">
      <PageHeader
        eyebrow="Mind-Body OS"
        title="Benessere Mentale"
        description="Readiness corpo-mente, reset fisiologico guidato e ristrutturazione pensieri CBT — sincronizzati con sonno, allenamento e studio."
        icon={Brain}
        badge={
          <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", bandMeta.cls)}>
            <ShieldCheck className="size-3" /> {bandMeta.label} · {readiness.score}
          </span>
        }
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => (showOnboardingGuide ? dismissGuide() : setGuideOpen(true))}
            className="gap-1.5 rounded-xl"
          >
            <HelpCircle className="size-3.5 text-neon" />
            {showOnboardingGuide ? "Nascondi guida" : "Guida rapida"}
          </Button>
        }
      />

      {migrationMissing && (
        <GlassCard accent="warn" className="flex items-start gap-3 border-warn/40 bg-warn/[0.08] p-4 text-xs">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-warn" />
          <div>
            <p className="font-semibold text-foreground">Migrazione database in attesa</p>
            <p className="mt-0.5 text-muted-foreground">
              Esegui <code className="rounded bg-background/60 px-1 py-0.5 font-mono text-[11px]">supabase/migrations/20261221000001_mental_wellness_and_bridge.sql</code> sul progetto Supabase di Vitruvian (<code className="font-mono text-[11px]">kftrfinditotlalxawtj</code>) per attivare salvataggio e sync completo.
            </p>
          </div>
        </GlassCard>
      )}

      {/* Collapsible 3-step micro-guide */}
      {showOnboardingGuide && (
        <GlassCard accent="bia" className="space-y-4 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-bia">Come funziona questa sezione</p>
              <h2 className="mt-0.5 font-display text-sm font-semibold sm:text-base">
                Tre strumenti essenziali per proteggere energia, lucidità e costanza
              </h2>
            </div>
            <button
              type="button"
              onClick={dismissGuide}
              aria-label="Chiudi guida rapida"
              className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="surface-inset space-y-1.5 rounded-2xl p-3.5">
              <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <span className="grid size-6 place-items-center rounded-lg bg-bia/15 font-mono text-[11px] text-bia">1</span>
                Check-in (15s)
              </p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                Valuta umore, lucidità, energia, ansia, rimuginio e stress. Calibra automaticamente il consiglio per palestra e studio.
              </p>
            </div>
            <div className="surface-inset space-y-1.5 rounded-2xl p-3.5">
              <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <span className="grid size-6 place-items-center rounded-lg bg-neon/15 font-mono text-[11px] text-neon">2</span>
                Meditazione &amp; Reset (90s–60m)
              </p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                Percorsi completi Principiante, Intermedio ed Esperto con campane tibetane e ambienti sonori, più reset respiratori rapidi.
              </p>
            </div>
            <div className="surface-inset space-y-1.5 rounded-2xl p-3.5">
              <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <span className="grid size-6 place-items-center rounded-lg bg-warn/15 font-mono text-[11px] text-warn">3</span>
                Pensieri CBT &amp; Sync OS
              </p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                Parcheggia i pensieri ricorrenti e ristrutturali in 3 passi. Tutto si sincronizza con ArachnoForge e Personal OS Hub.
              </p>
            </div>
          </div>
        </GlassCard>
      )}

      {/* Executive Mind-Body Readiness Hero */}
      <GlassCard raised accent={bandMeta.accent} className="p-4 sm:p-6">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          {/* Left: Score Ring + Dual Bars */}
          <div className="flex min-w-0 flex-col gap-5 sm:flex-row sm:items-center">
            <ScoreRing score={readiness.score} size={114} stroke={9} label="Readiness" tone={bandMeta.ring} className="mx-auto sm:mx-0" />
            <div className="min-w-0 flex-1 space-y-3.5">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", bandMeta.cls)}>
                    <ShieldCheck className="size-3" /> {bandMeta.label}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    Come si calcola
                    <InfoTip term="readiness" />
                  </span>
                </div>
                {!todayLog && (
                  <p className="text-xs text-warn">
                    Stima parziale: registra il check-in di oggi per la lettura completa di corpo e mente.
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <BreakdownBar
                  label="Recupero fisico"
                  score={readiness.physicalScore}
                  hint={exactTodayHealth?.sleep_min != null ? `Sonno oggi: ${(exactTodayHealth.sleep_min / 60).toFixed(1)} h` : healthSummary?.sleep_min?.avg7 != null ? `Media sonno 7gg: ${healthSummary.sleep_min.avg7.toFixed(1)} h` : "Base neutra (collega Apple Salute)"}
                  colorClass="bg-neon"
                />
                <BreakdownBar
                  label="Equilibrio mentale"
                  score={readiness.mentalScore}
                  hint={todayLog ? "Basato sul check-in di oggi" : "In attesa del check-in di oggi"}
                  colorClass="bg-bia"
                />
              </div>
            </div>
          </div>

          {/* Right: Actionable Guidance Tiles */}
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <div className="surface-inset flex items-start gap-3 rounded-2xl p-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gain/12 text-gain ring-1 ring-inset ring-gain/25">
                <Dumbbell className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Allenamento consigliato</p>
                <p className="mt-0.5 font-display text-sm font-semibold text-foreground">{training.title}</p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">{training.detail}</p>
              </div>
            </div>

            <div className="surface-inset flex items-start gap-3 rounded-2xl p-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-neon/12 text-neon ring-1 ring-inset ring-neon/25">
                <BookOpen className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Studio (ArachnoForge)
                  <InfoTip term="study_cap" />
                </p>
                <p className="mt-0.5 font-display text-sm font-semibold text-foreground">{study.title}</p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">{study.detail}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Active signal chips + Pro biometric ratios + non-scoring dream soft alert */}
        {(readiness.signals.length > 0 || dreamAlert || (experienceMode === "pro" && (healthSummary?.hrv_ms?.avg7 != null || healthSummary?.resting_hr?.avg7 != null))) && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-3.5">
            {experienceMode === "pro" && healthSummary?.hrv_ms?.avg7 != null && (
              <span className="rounded-full border border-neon/30 bg-neon/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-neon">
                HRV 7gg: {Math.round(healthSummary.hrv_ms.avg7)} ms
                {healthSummary.hrv_ms.avg28 != null ? ` / 28gg: ${Math.round(healthSummary.hrv_ms.avg28)}` : ""}
              </span>
            )}
            {experienceMode === "pro" && healthSummary?.resting_hr?.avg7 != null && (
              <span className="rounded-full border border-bia/30 bg-bia/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-bia">
                FC riposo 7gg: {Math.round(healthSummary.resting_hr.avg7)} bpm
                {healthSummary.resting_hr.avg28 != null ? ` / 28gg: ${Math.round(healthSummary.resting_hr.avg28)}` : ""}
              </span>
            )}
            {(readiness.signals.length > 0 || dreamAlert) && (
              <span className="ml-1 mr-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Segnali:</span>
            )}
            {readiness.signals.map((sig) => (
              <span key={sig} className="rounded-full border border-warn/35 bg-warn/10 px-2.5 py-0.5 text-[11px] font-medium text-warn">
                {sig}
              </span>
            ))}
            {dreamAlert && (
              <button
                type="button"
                onClick={() => setTab("dreams")}
                title={dreamAlert.detail}
                className="inline-flex items-center gap-1 rounded-full border border-neon/35 bg-neon/10 px-2.5 py-0.5 text-[11px] font-medium text-neon transition-colors hover:bg-neon/15"
              >
                <Moon className="size-3" />
                {dreamAlert.headline}
              </button>
            )}
          </div>
        )}
      </GlassCard>

      {/* URL-Synced Segmented Tab Bar */}
      <div
        role="tablist"
        aria-label="Sezioni Benessere Mentale"
        className="spatial-segmented no-scrollbar flex gap-1 overflow-x-auto rounded-2xl p-1"
      >
        {tabs.map((t) => {
          const Icon = t.icon
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              id={`mind-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-xs font-medium transition-all active:scale-[0.98] sm:h-9",
                active
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className={cn("size-3.5 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
              <span className="whitespace-nowrap">{t.label}</span>
              {t.badge && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none",
                    t.badgeTone === "gain"
                      ? "bg-gain/15 text-gain"
                      : t.badgeTone === "warn"
                        ? "bg-warn/15 text-warn"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {t.badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      <div role="tabpanel" aria-labelledby={`mind-tab-${activeTab}`}>
      {activeTab === "overview" && (
        <div className="space-y-5">
          {/* Mobile Quick-Jump Hub (prevents endless scrolling on phone) */}
          <div className="grid grid-cols-2 gap-2.5 lg:hidden">
            <button
              type="button"
              onClick={() => setTab("meditation")}
              className="glass col-span-2 flex items-center justify-between gap-3 rounded-2xl p-3.5 text-left transition-transform active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-bia/15 text-bia">
                  <Flower2 className="size-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-foreground">Studio di Meditazione</p>
                  <p className="text-[10.5px] text-muted-foreground">
                    12 pratiche (Principiante · Intermedio · Esperto) · campane &amp; suoni
                  </p>
                </div>
              </div>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
            </button>

            <button
              type="button"
              onClick={() => setTab("checkin")}
              className="glass flex flex-col justify-between gap-2 rounded-2xl p-3.5 text-left transition-transform active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-8 place-items-center rounded-xl bg-bia/15 text-bia">
                  {todayLog ? <CheckCircle2 className="size-4 text-gain" /> : <Sparkles className="size-4" />}
                </span>
                <ArrowRight className="size-3.5 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xs font-semibold text-foreground">{todayLog ? "Aggiorna check-in" : "Check-in 15s"}</p>
                <p className="text-[10.5px] text-muted-foreground">{todayLog ? `Umore ${todayLog.mood_score ?? "—"}/5` : "Non ancora fatto"}</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab("reset")}
              className="glass flex flex-col justify-between gap-2 rounded-2xl p-3.5 text-left transition-transform active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-8 place-items-center rounded-xl bg-neon/15 text-neon">
                  <Wind className="size-4" />
                </span>
                <ArrowRight className="size-3.5 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xs font-semibold text-foreground">Reset respiro</p>
                <p className="text-[10.5px] text-muted-foreground">60–120 secondi</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab("thoughts")}
              className="glass flex flex-col justify-between gap-2 rounded-2xl p-3.5 text-left transition-transform active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-8 place-items-center rounded-xl bg-warn/15 text-warn">
                  <MessageSquarePlus className="size-4" />
                </span>
                <ArrowRight className="size-3.5 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xs font-semibold text-foreground">Pensieri CBT</p>
                <p className="text-[10.5px] text-muted-foreground">{parkedCount > 0 ? `${parkedCount} in attesa` : "Mente libera"}</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab("dreams")}
              className="glass flex flex-col justify-between gap-2 rounded-2xl p-3.5 text-left transition-transform active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-8 place-items-center rounded-xl bg-neon/15 text-neon">
                  <Moon className="size-4" />
                </span>
                <ArrowRight className="size-3.5 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xs font-semibold text-foreground">Sogni</p>
                <p className="text-[10.5px] text-muted-foreground">
                  {dreams.length > 0 ? `${dreams.length} registrati` : "Diario & prompt AI"}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab("trends")}
              className="glass col-span-2 flex items-center justify-between gap-3 rounded-2xl p-3.5 text-left transition-transform active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-gain/15 text-gain">
                  <Activity className="size-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-foreground">Trend &amp; Analisi</p>
                  <p className="text-[10.5px] text-muted-foreground">{insights.length > 0 ? `${insights.length} pattern attivi · incl. sogni` : "Grafici 21 gg & pattern sogni"}</p>
                </div>
              </div>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <MentalCheckinCard todayLog={todayLog} />
            <div className="hidden lg:block">
              <BreathingPlayer sessions={sessions} />
            </div>
          </div>

          <div className="hidden space-y-5 lg:block">
            <StudyTrainingPanel cognitiveLogs={cognitiveLoads} mentalLogs={mentalLogs} workouts={workoutsQ.data ?? []} />
            <QuickCbtCard />
            <ThoughtDrawer entries={thoughts} />
            <DreamPatternsCard
              dreams={dreams}
              mentalLogs={mentalLogs}
              healthDays={healthDays}
              onOpenDreams={() => setTab("dreams")}
            />
            <MindBodyCharts
              mentalLogs={mentalLogs}
              healthDays={healthDays}
              cognitiveLoads={cognitiveLoads}
              insights={insights}
            />
          </div>
        </div>
      )}

      {activeTab === "checkin" && <MentalCheckinCard todayLog={todayLog} />}

      {activeTab === "meditation" && <MeditationStudio sessions={sessions} />}

      {activeTab === "reset" && <BreathingPlayer sessions={sessions} />}

      {activeTab === "thoughts" && (
        <div className="space-y-5">
          <QuickCbtCard />
          <ThoughtDrawer entries={thoughts} />
        </div>
      )}

      {activeTab === "dreams" && (
        <DreamJournalView
          dreams={dreams}
          usingLocalFallback={dreamsUsingLocalFallback}
          healthDays={healthDays}
          mentalLogs={mentalLogs}
          onJumpToThoughts={() => setTab("thoughts")}
        />
      )}

      {activeTab === "trends" && (
        <div className="space-y-5">
          <StudyTrainingPanel cognitiveLogs={cognitiveLoads} mentalLogs={mentalLogs} workouts={workoutsQ.data ?? []} />
          <DreamPatternsCard
            dreams={dreams}
            mentalLogs={mentalLogs}
            healthDays={healthDays}
            onOpenDreams={() => setTab("dreams")}
          />
          <MindBodyCharts
            mentalLogs={mentalLogs}
            healthDays={healthDays}
            cognitiveLoads={cognitiveLoads}
            insights={insights}
          />
        </div>
      )}
      </div>
    </div>
  )
}
