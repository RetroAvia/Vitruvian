"use client"

import { AlertTriangle, Coffee, Droplets, Dumbbell, Plus, RotateCcw, Zap } from "lucide-react"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { formatNumber } from "@/lib/format"
import { cn } from "@/lib/utils"

import { useHydrationLog } from "../api/saved-meals"

interface Props {
  userId: string
  date: string
  isTrainingDay: boolean
  weightKg?: number | null
}

export function HydrationPeriWorkoutCard({ userId, date, isTrainingDay, weightKg = null }: Props) {
  const { dayLog, updateDay } = useHydrationLog(userId, date)
  const baseTargetMl = weightKg && weightKg > 40 ? Math.round((weightKg * 35) / 100) * 100 : 2500
  const targetMl = isTrainingDay ? baseTargetMl + 500 : baseTargetMl
  const waterPct = Math.min(100, Math.round((dayLog.waterMl / targetMl) * 100))

  const caffeineHigh = dayLog.caffeineMg > 300
  const caffeineLate = dayLog.lastCaffeineHour !== null && dayLog.lastCaffeineHour >= 15

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Droplets className="size-4 text-primary" />
          Idratazione, Caffeina &amp; Timing
        </h2>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium",
            isTrainingDay ? "bg-neon/15 text-neon" : "bg-muted text-muted-foreground",
          )}
        >
          <Dumbbell className="size-3" />
          {isTrainingDay ? "Giorno ON (+500 ml)" : "Giorno OFF"}
        </span>
      </div>

      <div className="space-y-3">
        {/* Acqua */}
        <div className="surface-inset rounded-xl p-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium">Acqua</span>
            <span className="font-semibold tabular">
              {formatNumber(dayLog.waterMl / 1000, 2)} / {formatNumber(targetMl / 1000, 1)} L
              <span className="ml-1.5 text-muted-foreground">({waterPct}%)</span>
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full transition-[width] duration-300", waterPct >= 100 ? "bg-gain" : "bg-primary")}
              style={{ width: `${waterPct}%` }}
            />
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {[250, 500].map((ml) => (
              <Button
                key={ml}
                type="button"
                size="sm"
                variant="outline"
                className="h-7 rounded-lg px-2.5 text-[11px]"
                onClick={() => updateDay((c) => ({ ...c, waterMl: Math.min(12000, c.waterMl + ml) }))}
              >
                <Plus className="size-3" />
                {ml} ml
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="ml-auto h-7 rounded-lg px-2 text-[11px] text-muted-foreground"
              onClick={() => updateDay((c) => ({ ...c, waterMl: 0 }))}
              aria-label="Azzera acqua"
            >
              <RotateCcw className="size-3" />
            </Button>
          </div>
        </div>

        {/* Caffeina & Elettroliti */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="surface-inset rounded-xl p-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1 font-medium">
                <Coffee className="size-3.5 text-warn" />
                Caffeina
              </span>
              <span className={cn("font-semibold tabular", caffeineHigh && "text-warn")}>{dayLog.caffeineMg} mg</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {[
                { label: "+Espresso (80)", mg: 80 },
                { label: "+Caffè (120)", mg: 120 },
              ].map((btn) => (
                <Button
                  key={btn.mg}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 rounded-lg px-2 text-[10.5px]"
                  onClick={() =>
                    updateDay((c) => ({
                      ...c,
                      caffeineMg: Math.min(1500, c.caffeineMg + btn.mg),
                      lastCaffeineHour: new Date().getHours(),
                    }))
                  }
                >
                  {btn.label}
                </Button>
              ))}
              {dayLog.caffeineMg > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 rounded-lg px-1.5 text-[10.5px] text-muted-foreground"
                  onClick={() => updateDay((c) => ({ ...c, caffeineMg: 0, lastCaffeineHour: null }))}
                >
                  Reset
                </Button>
              )}
            </div>
            {(caffeineHigh || caffeineLate) && (
              <p className="mt-2 flex items-center gap-1 text-[10.5px] text-warn">
                <AlertTriangle className="size-3 shrink-0" />
                {caffeineLate ? `Ultima dose ore ${dayLog.lastCaffeineHour}:00 (rischio sonno)` : "Sopra 300 mg: modera nel pomeriggio"}
              </p>
            )}
          </div>

          <div className="surface-inset flex flex-col justify-between rounded-xl p-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1 font-medium">
                <Zap className="size-3.5 text-gain" />
                Elettroliti / Sodio
              </span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {isTrainingDay ? "Utili pre/intra allenamento se sudi molto." : "Facoltativi in giorno di riposo."}
            </p>
            <Button
              type="button"
              size="sm"
              variant={dayLog.electrolytesTaken ? "default" : "outline"}
              className="mt-2 h-7 rounded-lg text-[11px]"
              onClick={() => updateDay((c) => ({ ...c, electrolytesTaken: !c.electrolytesTaken }))}
            >
              {dayLog.electrolytesTaken ? "Assunti oggi" : "Segna elettroliti"}
            </Button>
          </div>
        </div>
      </div>
    </GlassCard>
  )
}
