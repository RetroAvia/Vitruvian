"use client"

import { Activity, ArrowUpRight, Brain, Dumbbell, Sparkles, Zap } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { useHealthDays } from "@/features/health/api/health"
import { summarizeHealth } from "@/features/health/engine/health"
import { useCognitiveDailyLoad, useMentalDailyLogs } from "@/features/mental/api/mental"
import { computeMindBodyReadiness } from "@/features/mental/engine/readiness"
import { todayISO } from "@/lib/format"

import { computeAdaptiveProtocol } from "../engine/adaptive-protocol"

interface AdaptiveProtocolCardProps {
  readinessScore?: number | null
  hasActiveWorkout?: boolean
}

export function AdaptiveProtocolCard({ readinessScore = null, hasActiveWorkout = false }: AdaptiveProtocolCardProps) {
  const [syncing, setSyncing] = useState(false)
  const today = todayISO()
  const healthQ = useHealthDays(30)
  const mentalQ = useMentalDailyLogs(14)
  const cogQ = useCognitiveDailyLoad(14)

  const liveReadiness = useMemo(() => {
    if (typeof readinessScore === "number") return readinessScore
    const healthDays = healthQ.data ?? []
    const exactTodayHealth = healthDays.find((h) => h.day === today) ?? null
    const summary = summarizeHealth(healthDays, today)
    const todayMental = (mentalQ.data?.rows ?? []).find((m) => m.log_date === today) ?? null
    const todayCog = (cogQ.data ?? []).find((c) => c.day === today) ?? null
    return (
      computeMindBodyReadiness({
        sleepHours7d: summary?.sleep_min?.avg7 ?? null,
        sleepHoursToday: exactTodayHealth?.sleep_min != null ? exactTodayHealth.sleep_min / 60 : null,
        hrv7d: summary?.hrv_ms?.avg7 ?? null,
        hrv28d: summary?.hrv_ms?.avg28 ?? null,
        rhr7d: summary?.resting_hr?.avg7 ?? null,
        rhr28d: summary?.resting_hr?.avg28 ?? null,
        mentalLog: todayMental,
        cognitiveLoad: todayCog,
      }).score ?? null
    )
  }, [readinessScore, healthQ.data, mentalQ.data, cogQ.data, today])

  const liveSleepHours = useMemo(() => {
    const exact = (healthQ.data ?? []).find((h) => h.day === today)
    return exact?.sleep_min != null ? exact.sleep_min / 60 : null
  }, [healthQ.data, today])

  const protocol = useMemo(
    () =>
      computeAdaptiveProtocol({
        readinessScore: liveReadiness,
        sleepHours: liveSleepHours,
        hasActiveWorkout,
      }),
    [liveReadiness, liveSleepHours, hasActiveWorkout],
  )

  const syncRoom = async () => {
    setSyncing(true)
    try {
      const macroId = protocol.recommendedRoomMacro === "cinema-relax" ? "cinema-complete" : protocol.recommendedRoomMacro
      const res = await fetch("http://127.0.0.1:3131/api/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "macro:run", macroId }),
        signal: AbortSignal.timeout(2500),
      })
      if (res.ok) {
        toast.success(`Stanza sincronizzata: ${protocol.label}`)
      } else {
        toast.info("Personal OS locale ha risposto con errore.")
      }
    } catch {
      toast.info("Personal OS locale non raggiungibile da questo dispositivo.")
    } finally {
      setSyncing(false)
    }
  }

  return (
    <GlassCard className="space-y-3.5 border-white/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="flex size-8 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: `${protocol.accent}1f`,
              borderColor: `${protocol.accent}4d`,
              color: protocol.accent,
            }}
          >
            <Sparkles className="size-4" />
          </span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Protocollo Adattivo &amp; Ecosistema
            </p>
            <h3 className="font-display text-sm font-semibold" style={{ color: protocol.accent }}>
              {protocol.label}
            </h3>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={syncRoom} disabled={syncing} className="h-8 gap-1.5 rounded-xl text-xs">
          <Zap className="size-3.5" />
          {syncing ? "Sincronizzo…" : "Sincronizza Stanza"}
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <div className="surface-inset rounded-xl p-2.5 text-xs">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Dumbbell className="size-3 text-primary" /> Allenamento
          </p>
          <p className="mt-1 text-foreground">{protocol.trainingDirective}</p>
        </div>
        <div className="surface-inset rounded-xl p-2.5 text-xs">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Brain className="size-3 text-cyan-400" /> Focus Studio
          </p>
          <p className="mt-1 text-foreground">
            Blocchi {protocol.studyBlockMin}m / Pausa {protocol.breakMin}m · {protocol.caffeineCutoff}
          </p>
        </div>
        <div className="surface-inset rounded-xl p-2.5 text-xs">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Activity className="size-3 text-emerald-400" /> Ambiente
          </p>
          <p className="mt-1 text-foreground">{protocol.roomLightingHint}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
        <a
          href="https://personal-os-hub.vercel.app"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-muted-foreground transition hover:text-foreground"
        >
          Personal OS <ArrowUpRight className="size-3" />
        </a>
        <a
          href="https://arachnoforge.vercel.app"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-muted-foreground transition hover:text-foreground"
        >
          ArachnoForge <ArrowUpRight className="size-3" />
        </a>
        <a
          href="https://retroavia-os.vercel.app"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-muted-foreground transition hover:text-foreground"
        >
          RetroAvia-OS <ArrowUpRight className="size-3" />
        </a>
      </div>
    </GlassCard>
  )
}
