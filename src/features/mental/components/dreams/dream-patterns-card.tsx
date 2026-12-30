"use client"

import { ArrowRight, Moon, Sparkles, TrendingUp } from "lucide-react"
import { useMemo } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"

import type { HealthDayLite, MentalLogLite } from "../../engine/correlations"
import { analyzeDreamPatterns, type DreamEntry } from "../../engine/dreams"

interface DreamPatternsCardProps {
  dreams: DreamEntry[]
  mentalLogs: MentalLogLite[]
  healthDays: HealthDayLite[]
  onOpenDreams?: () => void
}

export function DreamPatternsCard({ dreams, mentalLogs, healthDays, onOpenDreams }: DreamPatternsCardProps) {
  const patterns = useMemo(
    () => analyzeDreamPatterns(dreams, mentalLogs, healthDays),
    [dreams, mentalLogs, healthDays],
  )

  const maxTagCount = patterns.topTags[0]?.count ?? 1

  return (
    <GlassCard accent="neon" className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-neon/12 text-neon ring-1 ring-inset ring-neon/25">
            <Moon className="size-4" />
          </span>
          <div>
            <h3 className="font-display text-sm font-semibold text-foreground sm:text-base">Pattern dei Sogni</h3>
            <p className="text-[11px] text-muted-foreground">
              Temi ricorrenti e incrocio tra sogni agitati, durata del sonno e stress giornaliero.
            </p>
          </div>
        </div>

        {onOpenDreams && (
          <Button type="button" size="sm" variant="outline" onClick={onOpenDreams} className="h-8 gap-1.5 rounded-xl text-xs">
            Apri Sogni
            <ArrowRight className="size-3.5" />
          </Button>
        )}
      </div>

      {patterns.totalDreams < 2 ? (
        <div className="surface-inset rounded-2xl p-4 text-center">
          <p className="text-xs font-medium text-foreground">
            {patterns.totalDreams === 0
              ? "Ancora nessun sogno registrato."
              : "1 sogno salvato: aggiungine almeno un altro per sbloccare i pattern."}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            I tag ricorrenti e le correlazioni sonno/stress diventano più affidabili già dopo 4–5 notti.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Metriche di confronto calm vs agitated */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="surface-inset rounded-xl p-3">
                <p className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">Sogni agitati</p>
                <p className="mt-1 font-display text-lg font-bold tabular text-warn">{patterns.agitatedCount}</p>
                <p className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
                  {patterns.avgSleepAgitated != null ? `Sonno medio: ${patterns.avgSleepAgitated.toFixed(1)} h` : "Sonno n/d"}
                </p>
              </div>
              <div className="surface-inset rounded-xl p-3">
                <p className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">Sogni calmi</p>
                <p className="mt-1 font-display text-lg font-bold tabular text-gain">{patterns.calmCount}</p>
                <p className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
                  {patterns.avgSleepCalm != null ? `Sonno medio: ${patterns.avgSleepCalm.toFixed(1)} h` : "Sonno n/d"}
                </p>
              </div>
            </div>

            {patterns.highStressAgitatedPct != null && (
              <div className="surface-inset flex items-center justify-between gap-2 rounded-xl px-3 py-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <TrendingUp className="size-3.5 text-warn" />
                  Agitati con stress/rimuginio alto (≥4/5)
                </span>
                <span className="font-mono text-xs font-semibold text-foreground">{patterns.highStressAgitatedPct}%</span>
              </div>
            )}

            {patterns.insights.length > 0 && (
              <ul className="space-y-1.5 pt-0.5">
                {patterns.insights.map((line) => (
                  <li key={line} className="flex items-start gap-2 text-xs leading-snug text-muted-foreground">
                    <Sparkles className="mt-0.5 size-3.5 shrink-0 text-neon" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Top tag tematici */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Tag più frequenti ({patterns.totalDreams} sogni)
            </p>
            {patterns.topTags.length === 0 ? (
              <p className="surface-inset rounded-xl p-3 text-xs text-muted-foreground">
                Aggiungi tag tematici (es. Università, Controllo, Famiglia) per tracciare i pattern.
              </p>
            ) : (
              <div className="space-y-2">
                {patterns.topTags.map((t) => {
                  const pct = Math.max(12, Math.round((t.count / maxTagCount) * 100))
                  return (
                    <div key={t.tag} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">#{t.tag}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">{t.count}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-neon transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </GlassCard>
  )
}
