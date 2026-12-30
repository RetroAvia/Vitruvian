"use client"

import { AlertTriangle, CheckCircle2, FlaskConical, Info } from "lucide-react"

import { GlassCard } from "@/components/shared/glass-card"
import { cn } from "@/lib/utils"

import type { MicroBridgeItem } from "../engine/micronutrient-bridge"

const STATUS_META = {
  covered: { label: "Coperto", cls: "bg-gain/12 text-gain border-gain/30", Icon: CheckCircle2 },
  attention: { label: "Attenzione", cls: "bg-warn/12 text-warn border-warn/30", Icon: Info },
  gap: { label: "Priorità", cls: "bg-danger/12 text-danger border-danger/30", Icon: AlertTriangle },
} as const

export function MicronutrientBridgeCard({ items }: { items: MicroBridgeItem[] }) {
  if (items.length === 0) return null

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="mb-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <FlaskConical className="size-4 text-primary" />
          Copertura Micronutrienti ↔ Integratori &amp; Esami
        </h2>
        <p className="text-xs text-muted-foreground">Incrocio deterministico tra menu del giorno, stack attivo e referti recenti</p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const meta = STATUS_META[item.status]
          const Icon = meta.Icon
          return (
            <div key={item.code} className="surface-inset rounded-xl p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold">{item.label}</p>
                <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold", meta.cls)}>
                  <Icon className="size-2.5" />
                  {meta.label}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Dieta: {item.foodNote} · Integr.: {item.supplementNote}
              </p>
              {item.labNote && <p className="mt-0.5 text-[11px] font-medium text-foreground/85 tabular">Esame: {item.labNote}</p>}
              <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{item.recommendation}</p>
            </div>
          )
        })}
      </div>
    </GlassCard>
  )
}
