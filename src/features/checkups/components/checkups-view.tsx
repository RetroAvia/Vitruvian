"use client"

import { ArrowLeftRight, ClipboardList, Download, Plus, ScanLine, Sparkles, TriangleAlert } from "lucide-react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"

import { EmptyState } from "@/components/shared/empty-state"
import { DeltaPill } from "@/components/shared/delta-pill"
import { GlassCard } from "@/components/shared/glass-card"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { useProfile } from "@/features/profile/api/profile"
import { formatDate, formatNumber, isNum, shiftISO, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useUiStore, type CheckupColumnGroup } from "@/stores/ui-store"
import type { Checkup } from "@/types/domain"

import { useBiaProtocols, useCheckups, useMeasurementSites } from "../api/queries"
import { buildColumns, COLUMN_GROUP_LABELS, toCsv } from "../lib/columns"
import { summarizeCheckupsHeader } from "../lib/summary"
import { CheckupsTable } from "./checkups-table"

const CheckupFormDialog = dynamic(() => import("./checkup-form-dialog").then((m) => m.CheckupFormDialog), {
  ssr: false,
  loading: () => null,
})
const DeleteCheckupDialog = dynamic(() => import("./delete-checkup-dialog").then((m) => m.DeleteCheckupDialog), {
  ssr: false,
  loading: () => null,
})
const VisitCompareDialog = dynamic(() => import("./visit-compare-dialog").then((m) => m.VisitCompareDialog), {
  ssr: false,
  loading: () => null,
})

type Editing = { mode: "new" } | { mode: "edit"; checkup: Checkup } | null

export function CheckupsView() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const checkupsQ = useCheckups()
  const sitesQ = useMeasurementSites()
  const protocolsQ = useBiaProtocols()
  const profileQ = useProfile()

  const columnGroups = useUiStore((s) => s.checkupColumns)
  const toggleColumn = useUiStore((s) => s.toggleCheckupColumn)
  const showDeltas = useUiStore((s) => s.showDeltas)
  const setShowDeltas = useUiStore((s) => s.setShowDeltas)

  const [editing, setEditing] = useState<Editing>(null)
  const [deleting, setDeleting] = useState<Checkup | null>(null)
  const [comparing, setComparing] = useState(false)
  const [period, setPeriod] = useState<string>("all")
  const [protocolFilter, setProtocolFilter] = useState<string>("all")

  // ?new=1 (dal pulsante "Nuova visita" della topbar) apre il form
  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setEditing({ mode: "new" })
      router.replace(pathname, { scroll: false })
    }
  }, [searchParams, router, pathname])

  const checkups = useMemo(() => checkupsQ.data ?? [], [checkupsQ.data])
  const sites = useMemo(() => sitesQ.data ?? [], [sitesQ.data])
  const protocols = useMemo(() => protocolsQ.data ?? [], [protocolsQ.data])

  const years = useMemo(
    () => [...new Set(checkups.map((c) => c.checkup_date.slice(0, 4)))].toSorted((a, b) => b.localeCompare(a)),
    [checkups],
  )

  const filtered = useMemo(() => {
    const cutoffISO = shiftISO(todayISO(), -365)
    return checkups.filter((c) => {
      if (period === "12m" && c.checkup_date < cutoffISO) return false
      if (/^\d{4}$/.test(period) && !c.checkup_date.startsWith(period)) return false
      if (protocolFilter === "none" && c.protocol_id !== null) return false
      if (protocolFilter !== "all" && protocolFilter !== "none" && c.protocol_id !== protocolFilter) return false
      return true
    })
  }, [checkups, period, protocolFilter])

  const allColumns = useMemo(() => buildColumns(checkups, sites), [checkups, sites])
  const summary = useMemo(() => summarizeCheckupsHeader(checkups), [checkups])
  const hasFilters = period !== "all" || protocolFilter !== "all"
  const columns = useMemo(
    () => allColumns.filter((c) => c.group === "base" || columnGroups.includes(c.group)),
    [allColumns, columnGroups],
  )

  function exportCsv() {
    const csv = toCsv(filtered, columns)
    const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `vitruvian-visite-${todayISO()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const header = (
    <PageHeader
      icon={ClipboardList}
      title="Visite"
      description="Ogni controllo dal nutrizionista: peso, BIA e circonferenze. Clicca una riga per modificarla, usa ⋯ per eliminarla."
      actions={
        <>
          <Button variant="outline" size="sm" className="h-9 rounded-xl sm:h-10" onClick={() => setComparing(true)} disabled={checkups.length < 2}>
            <ArrowLeftRight className="size-4" /> Confronta
          </Button>
          <Button variant="outline" size="sm" className="h-9 rounded-xl sm:h-10" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="size-4" /> CSV
          </Button>
          <Button asChild variant="outline" size="sm" className="h-9 rounded-xl sm:h-10">
            <Link href="/bridge?tab=checkups">
              <Sparkles className="size-4" /> Importa AI
            </Link>
          </Button>
          <Button size="sm" className="h-9 rounded-xl sm:h-10" onClick={() => setEditing({ mode: "new" })}>
            <Plus className="size-4" /> Nuova visita
          </Button>
        </>
      }
    />
  )

  const loading = checkupsQ.isPending || sitesQ.isPending || protocolsQ.isPending
  const error = checkupsQ.error ?? sitesQ.error ?? protocolsQ.error

  return (
    <>
      {header}

      {loading ? (
        <Skeleton className="h-[480px] rounded-2xl" />
      ) : error ? (
        <EmptyState icon={TriangleAlert} title="Impossibile caricare le visite" description={error.message} />
      ) : checkups.length === 0 ? (
        <EmptyState
          icon={ScanLine}
          title="Nessuna visita registrata"
          description="Aggiungi il primo controllo: bastano data e peso, il resto è facoltativo."
          action={
            <Button className="rounded-xl" onClick={() => setEditing({ mode: "new" })}>
              <Plus className="size-4" /> Aggiungi visita
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <GlassCard accent="neon" className="p-3 sm:p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Visite totali</p>
              <p className="mt-1 font-display text-xl font-semibold tabular sm:text-2xl">{summary.totalCount}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {summary.daysSinceLatest !== null
                  ? summary.daysSinceLatest === 0
                    ? "Ultima oggi"
                    : `Ultima ${summary.daysSinceLatest} gg fa`
                  : "—"}
              </p>
            </GlassCard>
            <GlassCard accent="gain" className="p-3 sm:p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Ultimo peso</p>
              <p className="mt-1 font-display text-xl font-semibold tabular sm:text-2xl">
                {isNum(summary.latestWeight) ? `${formatNumber(summary.latestWeight, 1)} kg` : "—"}
              </p>
              <div className="mt-1 flex items-center gap-1.5">
                {summary.weightDelta !== null ? (
                  <DeltaPill value={summary.weightDelta} digits={1} unit=" kg" polarity="neutral" className="px-1.5 py-0 text-[10px]" />
                ) : (
                  <span className="text-[11px] text-muted-foreground">vs prec.</span>
                )}
              </div>
            </GlassCard>
            <GlassCard accent="bia" className="p-3 sm:p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Massa grassa</p>
              <p className="mt-1 font-display text-xl font-semibold tabular sm:text-2xl">
                {isNum(summary.latestFatPct) ? `${formatNumber(summary.latestFatPct, 1)}%` : "—"}
              </p>
              <div className="mt-1 flex items-center gap-1.5">
                {summary.fatDelta !== null ? (
                  <DeltaPill value={summary.fatDelta} digits={1} unit="%" polarity="lower-better" className="px-1.5 py-0 text-[10px]" />
                ) : summary.latestFatDate ? (
                  <span className="truncate text-[11px] text-muted-foreground">BIA {formatDate(summary.latestFatDate, "short")}</span>
                ) : (
                  <span className="text-[11px] text-muted-foreground">nessuna BIA</span>
                )}
              </div>
            </GlassCard>
            <GlassCard accent="none" className="p-3 sm:p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Ultimo controllo</p>
              <p className="mt-1 truncate font-display text-base font-semibold tabular sm:text-xl">
                {summary.latest ? formatDate(summary.latest.checkup_date, "medium") : "—"}
              </p>
              <p className="mt-1 truncate text-[11px] text-muted-foreground">
                {summary.latest?.protocol_name ?? "Solo misure / peso"}
              </p>
            </GlassCard>
          </div>
          <GlassCard className="overflow-hidden">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <NativeSelect
                aria-label="Periodo"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="h-9 w-full rounded-lg sm:w-44"
              >
                <option value="all">Tutto lo storico</option>
                <option value="12m">Ultimi 12 mesi</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    Anno {y}
                  </option>
                ))}
              </NativeSelect>
              {protocols.length > 0 && (
                <NativeSelect
                  aria-label="Strumento BIA"
                  value={protocolFilter}
                  onChange={(e) => setProtocolFilter(e.target.value)}
                  className="h-9 w-full rounded-lg sm:w-52"
                >
                  <option value="all">Tutti gli strumenti</option>
                  {protocols.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  <option value="none">Senza strumento</option>
                </NativeSelect>
              )}
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 rounded-lg text-xs text-neon"
                  onClick={() => {
                    setPeriod("all")
                    setProtocolFilter("all")
                  }}
                >
                  Filtri attivi · Ripristina
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Colonne visibili">
              {(Object.keys(COLUMN_GROUP_LABELS) as CheckupColumnGroup[]).map((g) => {
                const active = columnGroups.includes(g)
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleColumn(g)}
                    className={cn(
                      "h-8 rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "border-neon/40 bg-neon/10 text-neon"
                        : "border-border text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {COLUMN_GROUP_LABELS[g]}
                  </button>
                )
              })}
              <span className="mx-1 h-5 w-px bg-border" aria-hidden />
              <button
                type="button"
                aria-pressed={showDeltas}
                onClick={() => setShowDeltas(!showDeltas)}
                className={cn(
                  "h-8 rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  showDeltas
                    ? "border-gain/40 bg-gain/10 text-gain"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                Variazioni
              </button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <ClipboardList className="size-6 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Nessuna visita corrisponde ai filtri.</p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPeriod("all")
                  setProtocolFilter("all")
                }}
              >
                Rimuovi filtri
              </Button>
            </div>
          ) : (
            <CheckupsTable
              rows={filtered}
              allChronological={checkups}
              columns={columns}
              showDeltas={showDeltas}
              onEdit={(c) => setEditing({ mode: "edit", checkup: c })}
              onDelete={setDeleting}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground">
            <span>
              {filtered.length} {filtered.length === 1 ? "visita" : "visite"}
              {filtered.length > 0 &&
                ` · dal ${formatDate(filtered[0]?.checkup_date)} al ${formatDate(filtered[filtered.length - 1]?.checkup_date)}`}
            </span>
            <span className="hidden sm:inline">Variazioni BIA calcolate solo tra visite con lo stesso strumento</span>
          </div>
        </GlassCard>
        </div>
      )}

      {editing !== null && (
        <CheckupFormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          checkup={editing.mode === "edit" ? editing.checkup : undefined}
          checkups={checkups}
          sites={sites}
          protocols={protocols}
          heightCm={profileQ.data?.height_cm ?? null}
        />
      )}
      {deleting !== null && <DeleteCheckupDialog checkup={deleting} onOpenChange={(o) => !o && setDeleting(null)} />}
      {comparing && <VisitCompareDialog open={comparing} onOpenChange={setComparing} checkups={checkups} sites={sites} />}
    </>
  )
}
