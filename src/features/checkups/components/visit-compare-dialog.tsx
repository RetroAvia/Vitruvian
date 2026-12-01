"use client"

import { ArrowLeftRight } from "lucide-react"
import { useEffect, useMemo, useState } from "react"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { NativeSelect } from "@/components/ui/native-select"
import { CORE_SITES } from "@/config/constants"
import { formatDate, formatNumber, formatSigned, isNum } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Checkup, MeasurementSite } from "@/types/domain"

interface CompareRow {
  label: string
  unit?: string
  digits: number
  bia?: boolean
  polarity: "higher-better" | "lower-better" | "neutral"
  valA: number | null
  valB: number | null
}

function siteVal(c: Checkup, code: string): number | null {
  const s = c.all_sites
  if (!s || typeof s !== "object" || Array.isArray(s)) return null
  const direct = (s as Record<string, unknown>)[code]
  if (typeof direct === "number" && Number.isFinite(direct)) return direct
  const left = (s as Record<string, unknown>)[`${code}_left`]
  const right = (s as Record<string, unknown>)[`${code}_right`]
  const pair = [left, right].filter((v): v is number => typeof v === "number" && Number.isFinite(v))
  return pair.length > 0 ? pair.reduce((a, b) => a + b, 0) / pair.length : null
}

export function VisitCompareDialog({
  open,
  onOpenChange,
  checkups,
  sites,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  checkups: Checkup[]
  sites: MeasurementSite[]
}) {
  const chrono = useMemo(
    () => [...checkups].sort((a, b) => a.checkup_date.localeCompare(b.checkup_date)),
    [checkups],
  )

  const [idA, setIdA] = useState("")
  const [idB, setIdB] = useState("")

  useEffect(() => {
    if (!open || chrono.length < 2) return
    setIdA(chrono[chrono.length - 2]?.id ?? "")
    setIdB(chrono[chrono.length - 1]?.id ?? "")
  }, [open, chrono])

  const a = useMemo(() => chrono.find((c) => c.id === idA) ?? chrono[chrono.length - 2] ?? null, [chrono, idA])
  const b = useMemo(() => chrono.find((c) => c.id === idB) ?? chrono[chrono.length - 1] ?? null, [chrono, idB])

  const sameBiaInstrument = Boolean(a && b && a.protocol_id && b.protocol_id && a.protocol_id === b.protocol_id)

  const rows = useMemo<CompareRow[]>(() => {
    if (!a || !b) return []
    const base: CompareRow[] = [
      { label: "Peso", unit: "kg", digits: 1, polarity: "neutral", valA: a.weight_kg, valB: b.weight_kg },
      { label: "Massa grassa", unit: "%", digits: 1, bia: true, polarity: "lower-better", valA: a.fat_mass_pct, valB: b.fat_mass_pct },
      { label: "Massa grassa", unit: "kg", digits: 1, bia: true, polarity: "lower-better", valA: a.fat_mass_kg, valB: b.fat_mass_kg },
      { label: "Massa magra (FFM)", unit: "kg", digits: 1, bia: true, polarity: "higher-better", valA: a.ffm_kg, valB: b.ffm_kg },
      { label: "Massa magra (referto)", unit: "kg", digits: 1, bia: true, polarity: "higher-better", valA: a.lean_mass_kg, valB: b.lean_mass_kg },
      { label: "Metabolismo basale", unit: "kcal", digits: 0, bia: true, polarity: "higher-better", valA: a.bmr_kcal, valB: b.bmr_kcal },
      { label: "Acqua corporea", unit: "%", digits: 1, bia: true, polarity: "neutral", valA: a.total_body_water_pct, valB: b.total_body_water_pct },
      { label: "Grasso viscerale", digits: 1, bia: true, polarity: "lower-better", valA: a.visceral_fat, valB: b.visceral_fat },
    ]

    const labelMap = new Map(sites.map((s) => [s.code, s.label]))
    const siteRows: CompareRow[] = CORE_SITES.map((code) => ({
      label: labelMap.get(code) ?? code,
      unit: "cm",
      digits: 1,
      polarity: code === "waist" || code === "abdomen" ? "lower-better" : "neutral",
      valA: siteVal(a, code),
      valB: siteVal(b, code),
    }))

    const idxRows: CompareRow[] = [
      { label: "BMI", digits: 1, polarity: "neutral", valA: a.bmi, valB: b.bmi },
      { label: "FFMI", digits: 2, bia: true, polarity: "higher-better", valA: a.ffmi, valB: b.ffmi },
      { label: "Vita / Altezza", digits: 3, polarity: "lower-better", valA: a.waist_to_height, valB: b.waist_to_height },
      { label: "Vita / Fianchi", digits: 2, polarity: "lower-better", valA: a.waist_to_hip, valB: b.waist_to_hip },
    ]

    return [...base, ...siteRows, ...idxRows].filter((r) => isNum(r.valA) || isNum(r.valB))
  }, [a, b, sites])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] max-w-2xl flex-col gap-4 overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowLeftRight className="size-4 text-neon" />
            Confronta 2 visite
          </DialogTitle>
          <DialogDescription>
            Seleziona due controlli qualsiasi per vedere tutte le variazioni affiancate. I parametri BIA richiedono lo stesso strumento per il delta.
          </DialogDescription>
        </DialogHeader>

        {chrono.length < 2 ? (
          <p className="text-sm text-muted-foreground">Servono almeno 2 visite registrate per effettuare un confronto.</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs text-muted-foreground">
                Visita A (riferimento)
                <NativeSelect value={a?.id ?? ""} onChange={(e) => setIdA(e.target.value)}>
                  {chrono.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatDate(c.checkup_date, "medium")}
                      {c.weight_kg !== null ? ` · ${formatNumber(c.weight_kg, 1)} kg` : ""}
                      {c.protocol_name ? ` · ${c.protocol_name}` : ""}
                    </option>
                  ))}
                </NativeSelect>
              </label>

              <label className="space-y-1 text-xs text-muted-foreground">
                Visita B (confronto)
                <NativeSelect value={b?.id ?? ""} onChange={(e) => setIdB(e.target.value)}>
                  {chrono.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatDate(c.checkup_date, "medium")}
                      {c.weight_kg !== null ? ` · ${formatNumber(c.weight_kg, 1)} kg` : ""}
                      {c.protocol_name ? ` · ${c.protocol_name}` : ""}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>

            {!sameBiaInstrument && (
              <p className="rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-warn">
                Strumento BIA diverso (o mancante in una delle due visite): i delta BIA sono contrassegnati come non confrontabili (n.c.).
              </p>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border">
              <table className="w-full text-sm tabular">
                <thead className="sticky top-0 bg-card/95 backdrop-blur">
                  <tr className="border-b text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Parametro</th>
                    <th className="px-3 py-2 text-right font-medium">{a ? formatDate(a.checkup_date, "short") : "A"}</th>
                    <th className="px-3 py-2 text-right font-medium">{b ? formatDate(b.checkup_date, "short") : "B"}</th>
                    <th className="px-3 py-2 text-right font-medium">Delta</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const comparable = !r.bia || sameBiaInstrument
                    const delta = comparable && isNum(r.valA) && isNum(r.valB) ? r.valB - r.valA : null
                    const good =
                      delta === null || Math.abs(delta) < 10 ** -r.digits / 2 || r.polarity === "neutral"
                        ? null
                        : r.polarity === "higher-better"
                          ? delta > 0
                          : delta < 0
                    return (
                      <tr key={`${r.label}-${i}`} className="border-t border-border/60">
                        <td className="px-3 py-2">
                          {r.label}
                          {r.unit && <span className="text-muted-foreground"> ({r.unit})</span>}
                        </td>
                        <td className="px-3 py-2 text-right text-muted-foreground">
                          {isNum(r.valA) ? formatNumber(r.valA, r.digits) : "—"}
                        </td>
                        <td className="px-3 py-2 text-right font-medium">
                          {isNum(r.valB) ? formatNumber(r.valB, r.digits) : "—"}
                        </td>
                        <td
                          className={cn(
                            "px-3 py-2 text-right font-medium",
                            good === true ? "text-gain" : good === false ? "text-warn" : "text-muted-foreground",
                          )}
                        >
                          {!comparable && (isNum(r.valA) || isNum(r.valB))
                            ? "n.c."
                            : delta !== null
                              ? formatSigned(delta, r.digits)
                              : "—"}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
