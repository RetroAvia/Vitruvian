"use client"

import { AlertTriangle, BookOpen, Dumbbell } from "lucide-react"
import { useMemo } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import type { WorkoutSummary } from "@/features/training/types"
import { formatDate, shiftISO, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"

import type { CognitiveDailyLoad, MentalDailyLog } from "../api/mental"

interface Props {
  cognitiveLogs: CognitiveDailyLoad[]
  mentalLogs: MentalDailyLog[]
  workouts: WorkoutSummary[]
}

export function StudyTrainingPanel({ cognitiveLogs, mentalLogs, workouts }: Props) {
  const rows = useMemo(() => {
    const today = todayISO()
    const from14 = shiftISO(today, -13)
    const cogMap = new Map(cognitiveLogs.map((c) => [c.day, c]))
    const menMap = new Map(mentalLogs.map((m) => [m.log_date, m]))
    const woMap = new Map<string, number>()
    for (const w of workouts) {
      if (w.workout_date >= from14 && w.workout_date <= today) {
        woMap.set(w.workout_date, (woMap.get(w.workout_date) ?? 0) + (w.total_sets ?? 0))
      }
    }

    const out = []
    for (let i = 13; i >= 0; i--) {
      const d = shiftISO(today, -i)
      const c = cogMap.get(d)
      const m = menMap.get(d)
      const sets = woMap.get(d) ?? 0
      const studyH = c ? Math.round((c.study_minutes / 60) * 10) / 10 : 0
      const highLoad = studyH >= 5 || (c?.exam_pressure_index ?? 0) >= 65
      const doubleStress = highLoad && sets >= 12
      out.push({ date: d, studyH, sets, stress: m?.stress_score ?? null, doubleStress, highLoad })
    }
    return out
  }, [cognitiveLogs, mentalLogs, workouts])

  const hasData = rows.some((r) => r.studyH > 0 || r.sets > 0)
  const overlapCount = rows.filter((r) => r.doubleStress).length

  if (!hasData) return null

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <BookOpen className="size-4 text-primary" />
            Incrocio Carico Studio ↔ Palestra (14gg)
          </h2>
          <p className="text-xs text-muted-foreground">Identifica i giorni di doppio stress cognitivo + fisico per dosare il buffer</p>
        </div>
        {overlapCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-warn/15 px-2.5 py-0.5 text-[11px] font-semibold text-warn">
            <AlertTriangle className="size-3" />
            {overlapCount} gg ad alto doppio carico
          </span>
        )}
      </div>

      <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-14">
        {rows.map((r) => {
          const studyBar = Math.min(100, Math.round((r.studyH / 8) * 100))
          const gymBar = Math.min(100, Math.round((r.sets / 24) * 100))
          return (
            <div
              key={r.date}
              className={cn(
                "surface-inset flex flex-col items-center rounded-lg p-1.5 text-center",
                r.doubleStress && "ring-1 ring-warn/50",
              )}
              title={`${formatDate(r.date, "short")}: Studio ${r.studyH}h · Palestra ${r.sets} serie${r.stress ? ` · Stress ${r.stress}/5` : ""}`}
            >
              <div className="flex h-12 w-full items-end justify-center gap-0.5">
                <div className="w-1.5 rounded-t bg-bia/80" style={{ height: `${studyBar}%` }} />
                <div className="w-1.5 rounded-t bg-neon/80" style={{ height: `${gymBar}%` }} />
              </div>
              <span className="mt-1 text-[9.5px] font-medium tabular text-muted-foreground">{r.date.slice(8)}</span>
            </div>
          )
        })}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <BookOpen className="size-3 text-bia" /> Ore di studio
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Dumbbell className="size-3 text-neon" /> Serie allenanti
        </span>
      </div>
    </GlassCard>
  )
}
