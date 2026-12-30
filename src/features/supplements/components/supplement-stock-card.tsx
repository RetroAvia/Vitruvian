"use client"

import { AlertTriangle, Package, Plus } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatNumber } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Supplement } from "@/types/domain"

import { computeLowStockAlerts, evaluateSupplementStock, type SupplementStockMap } from "../engine/stock"

interface Props {
  supplements: Supplement[]
  stockMap: SupplementStockMap
  onSetServings: (id: string, servingsRemaining: number, servingsPerPack?: number | null) => void
  onAdjustServings: (id: string, delta: number) => void
}

export function SupplementStockCard({ supplements, stockMap, onSetServings, onAdjustServings }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftValue, setDraftValue] = useState("")
  const [showAll, setShowAll] = useState(false)

  const active = supplements.filter((s) => s.is_active)
  if (active.length === 0) return null

  const alerts = computeLowStockAlerts(active, stockMap)
  const tracked = active
    .map((s) => ({ s, st: evaluateSupplementStock(s, stockMap[s.id]) }))
    .sort((a, b) => {
      const rank = (x: string) => (x === "empty" ? 0 : x === "low" ? 1 : x === "ok" ? 2 : 3)
      return rank(a.st.status) - rank(b.st.status) || (a.st.daysRemaining ?? 999) - (b.st.daysRemaining ?? 999)
    })

  const visible = showAll ? tracked : tracked.slice(0, 5)

  function openEdit(id: string, current: number) {
    setEditingId(id)
    setDraftValue(current > 0 ? String(current) : "")
  }

  function saveEdit(id: string) {
    const n = Number(draftValue.replace(",", "."))
    if (!Number.isFinite(n) || n < 0) {
      toast.error("Inserisci un numero valido di dosi")
      return
    }
    onSetServings(id, n, n >= 10 ? n : null)
    setEditingId(null)
    toast.success("Scorta aggiornata")
  }

  return (
    <GlassCard accent={alerts.length > 0 ? "warn" : "none"} className="p-4 sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Package className="size-4 text-primary" />
            Scorte &amp; Riordini
          </h2>
          <p className="text-xs text-muted-foreground">Avviso automatico quando restano 7 giorni o meno</p>
        </div>
        {alerts.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-warn/15 px-2.5 py-0.5 text-[11px] font-semibold text-warn">
            <AlertTriangle className="size-3" />
            {alerts.length} in esaurimento
          </span>
        )}
      </div>

      <ul className="space-y-2">
        {visible.map(({ s, st }) => (
          <li key={s.id} className="surface-inset rounded-xl px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{s.name}</p>
                <p
                  className={cn(
                    "text-[11px] tabular",
                    st.status === "empty"
                      ? "font-medium text-danger"
                      : st.status === "low"
                        ? "font-medium text-warn"
                        : "text-muted-foreground",
                  )}
                >
                  {st.status === "untracked"
                    ? "Non monitorato"
                    : st.status === "empty"
                      ? "Esaurito (0 dosi)"
                      : st.daysRemaining !== null
                        ? `${formatNumber(st.servingsRemaining, st.servingsRemaining % 1 ? 1 : 0)} dosi · ~${st.daysRemaining} gg`
                        : `${formatNumber(st.servingsRemaining, st.servingsRemaining % 1 ? 1 : 0)} dosi residue`}
                </p>
              </div>

              {editingId === s.id ? (
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={0}
                    step="1"
                    value={draftValue}
                    onChange={(e) => setDraftValue(e.target.value)}
                    placeholder="Dosi"
                    className="h-7 w-18 rounded-lg px-2 text-xs tabular"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter") saveEdit(s.id)
                      if (e.key === "Escape") setEditingId(null)
                    }}
                  />
                  <Button size="sm" className="h-7 rounded-lg px-2 text-[11px]" onClick={() => saveEdit(s.id)}>
                    Salva
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 rounded-lg px-2 text-[11px]"
                    onClick={() => {
                      onAdjustServings(s.id, 30)
                      toast.success(`+30 dosi per ${s.name}`)
                    }}
                  >
                    <Plus className="size-3" />
                    30
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 rounded-lg px-2 text-[11px]"
                    onClick={() => {
                      onAdjustServings(s.id, 60)
                      toast.success(`+60 dosi per ${s.name}`)
                    }}
                  >
                    <Plus className="size-3" />
                    60
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 rounded-lg px-2 text-[11px]"
                    onClick={() => openEdit(s.id, st.servingsRemaining)}
                  >
                    {st.status === "untracked" ? "Imposta" : "Modifica"}
                  </Button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {tracked.length > 5 && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-2.5 text-xs font-medium text-primary hover:underline"
        >
          {showAll ? "Mostra meno" : `Mostra tutti (${tracked.length})`}
        </button>
      )}
    </GlassCard>
  )
}
