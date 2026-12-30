"use client"

import { Activity, AlertTriangle, CheckCircle2 } from "lucide-react"
import { useMemo } from "react"

import { daysBetween, formatDate, shiftISO, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"

import type { HealthDay } from "../engine/health"

const TRACKED_KEYS: Array<{ key: keyof Pick<HealthDay, "steps" | "active_kcal" | "sleep_min" | "hrv_ms" | "resting_hr">; label: string }> = [
  { key: "steps", label: "Passi" },
  { key: "active_kcal", label: "Kcal" },
  { key: "sleep_min", label: "Sonno" },
  { key: "hrv_ms", label: "HRV" },
  { key: "resting_hr", label: "FC" },
]

export function HealthDiagnosticsCard({ rows }: { rows: HealthDay[] }) {
  const today = todayISO()

  const diag = useMemo(() => {
    const byDay = new Map(rows.map((r) => [r.day, r]))
    const lastDay = rows.toSorted((a, b) => b.day.localeCompare(a.day))[0]?.day ?? null
    const daysAgo = lastDay ? daysBetween(lastDay, today) : null
    const stale = daysAgo === null || daysAgo > 2

    const days14: string[] = []
    for (let i = 13; i >= 0; i--) days14.push(shiftISO(today, -i))

    const matrix = TRACKED_KEYS.map(({ key, label }) => {
      const cells = days14.map((d) => {
        const row = byDay.get(d)
        return Boolean(row && typeof row[key] === "number")
      })
      const count = cells.filter(Boolean).length
      return { key, label, cells, count }
    })

    const missing = matrix.filter((m) => m.count === 0).map((m) => m.label)
    return { lastDay, daysAgo, stale, days14, matrix, missing }
  }, [rows, today])

  return (
    <div className="surface-inset space-y-3 rounded-xl p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold">
          <Activity className="size-3.5 text-primary" />
          Diagnostica Sync Apple Salute (14 giorni)
        </p>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
            diag.stale ? "bg-warn/15 text-warn" : "bg-gain/15 text-gain",
          )}
        >
          {diag.stale ? <AlertTriangle className="size-3" /> : <CheckCircle2 className="size-3" />}
          {diag.lastDay ? `Ultimo: ${formatDate(diag.lastDay, "short")} (${diag.daysAgo === 0 ? "oggi" : `${diag.daysAgo}gg fa`})` : "Nessun sync"}
        </span>
      </div>

      <div className="space-y-1.5">
        {diag.matrix.map((m) => (
          <div key={m.key} className="flex items-center gap-2">
            <span className="w-11 shrink-0 text-[10.5px] font-medium text-muted-foreground">{m.label}</span>
            <div className="grid flex-1 grid-cols-14 gap-0.5">
              {m.cells.map((ok, idx) => (
                <span
                  key={diag.days14[idx]}
                  title={`${diag.days14[idx]}: ${ok ? "presente" : "mancante"}`}
                  className={cn("h-3 rounded-[3px]", ok ? "bg-gain/75" : "bg-muted")}
                />
              ))}
            </div>
            <span className="w-8 shrink-0 text-right text-[10px] font-semibold tabular text-muted-foreground">{m.count}/14</span>
          </div>
        ))}
      </div>

      {diag.missing.length > 0 && (
        <p className="text-[11px] text-warn">
          Metriche mai ricevute negli ultimi 14gg: <strong>{diag.missing.join(", ")}</strong>. Verifica i campi nel Comando Rapido iOS.
        </p>
      )}
    </div>
  )
}
