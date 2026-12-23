"use client"

import { ArrowDown, ArrowUp, ArrowUpDown, MoreHorizontal, Pencil, Repeat, Trash2 } from "lucide-react"
import { Fragment, useMemo, useState } from "react"

import { DeltaPill } from "@/components/shared/delta-pill"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { formatDate, formatNumber, isNum } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Checkup } from "@/types/domain"

import type { CheckupColumn } from "../lib/columns"

type SortState = { id: string; dir: "asc" | "desc" }

function SortIcon({ id, sort }: { id: string; sort: SortState }) {
  if (sort.id !== id) return <ArrowUpDown className="size-3 opacity-40" />
  return sort.dir === "asc" ? <ArrowUp className="size-3 text-neon" /> : <ArrowDown className="size-3 text-neon" />
}

interface CheckupsTableProps {
  rows: Checkup[]
  /** Tutte le visite in ordine cronologico (per calcolare i delta anche con filtri attivi) */
  allChronological: Checkup[]
  columns: CheckupColumn[]
  showDeltas: boolean
  onEdit: (c: Checkup) => void
  onDelete: (c: Checkup) => void
}

export function CheckupsTable({ rows, allChronological, columns, showDeltas, onEdit, onDelete }: CheckupsTableProps) {
  const [sort, setSort] = useState<SortState>({ id: "date", dir: "desc" })

  // Posizione cronologica di ogni visita (per il delta rispetto alla precedente con quel dato)
  const indexById = useMemo(() => new Map(allChronological.map((c, i) => [c.id, i])), [allChronological])
  /** Ultimo valore precedente della colonna (per la BIA: stesso strumento); le visite con solo peso non interrompono i delta. */
  const prevValue = (row: Checkup, col: (typeof columns)[number]): number | null => {
    const i = indexById.get(row.id) ?? 0
    for (let j = i - 1; j >= 0; j--) {
      const c = allChronological[j] as Checkup
      const v = col.get(c)
      if (!isNum(v)) continue
      if (col.bia && c.protocol_id !== row.protocol_id) return null
      return v
    }
    return null
  }

  const sortedCol = useMemo(() => columns.find((c) => c.id === sort.id), [columns, sort.id])
  const byDate = !sortedCol
  const sorted = useMemo(() => {
    const factor = sort.dir === "asc" ? 1 : -1
    return [...rows].sort((a, b) => {
      if (!sortedCol) return a.checkup_date.localeCompare(b.checkup_date) * factor
      const va = sortedCol.get(a)
      const vb = sortedCol.get(b)
      if (va === null && vb === null) return 0
      if (va === null) return 1 // i vuoti sempre in fondo
      if (vb === null) return -1
      return (va - vb) * factor
    })
  }, [rows, sortedCol, sort.dir])

  function toggleSort(id: string) {
    setSort((s) => (s.id === id ? { id, dir: s.dir === "asc" ? "desc" : "asc" } : { id, dir: "desc" }))
  }

  const activeSortId = sortedCol ? sort.id : "date"
  const activeSort: SortState = { id: activeSortId, dir: sort.dir }
  const ariaSort = (id: string) => (activeSortId === id ? (sort.dir === "asc" ? "ascending" : "descending") : "none")

  let prevBiaRow: Checkup | undefined
  let prevBiaMobile: Checkup | undefined
  return (
    <>
      {/* Vista smartphone: card compatte e leggibili */}
      <div className="space-y-2.5 p-3 md:hidden">
        {sorted.map((row) => {
          const protocolChanged = byDate && Boolean(row.protocol_id) && prevBiaMobile !== undefined && prevBiaMobile.protocol_id !== row.protocol_id
          const newer = sort.dir === "desc" ? prevBiaMobile : row
          if (row.protocol_id) prevBiaMobile = row

          return (
            <Fragment key={row.id}>
              {protocolChanged && (
                <div className="flex items-center gap-1.5 rounded-xl border border-bia/25 bg-bia/[0.06] px-3 py-1.5 text-[11px] font-medium text-bia">
                  <Repeat className="size-3 shrink-0" />
                  <span>Cambio strumento BIA ({newer?.protocol_name ?? "non specificato"})</span>
                </div>
              )}
              <article className="surface-inset relative rounded-xl p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onEdit(row)}
                    className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="text-sm font-semibold tabular">{formatDate(row.checkup_date, "medium")}</span>
                    {row.protocol_name && (
                      <span className="truncate rounded-full bg-bia/10 px-2 py-0.5 text-[10px] font-medium text-bia ring-1 ring-inset ring-bia/25">
                        {row.protocol_name}
                      </span>
                    )}
                  </button>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-9 shrink-0 rounded-lg" aria-label={`Azioni visita del ${formatDate(row.checkup_date, "long")}`}>
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem className="py-2.5" onSelect={() => onEdit(row)}>
                        <Pencil /> Modifica
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="py-2.5" variant="destructive" onSelect={() => onDelete(row)}>
                        <Trash2 /> Elimina
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <button
                  type="button"
                  onClick={() => onEdit(row)}
                  aria-label={`Apri visita del ${formatDate(row.checkup_date, "long")}`}
                  className="mt-2.5 grid w-full grid-cols-3 gap-2 rounded-xl text-left outline-none transition-opacity active:opacity-85 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {columns.map((col) => {
                    const v = col.get(row)
                    const p = isNum(v) ? prevValue(row, col) : null
                    const d = isNum(v) && isNum(p) ? v - p : null
                    return (
                      <div key={col.id} className="min-w-0 rounded-lg bg-background/40 px-2 py-1.5">
                        <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
                          {col.label}
                          {col.unit ? ` (${col.unit})` : ""}
                        </p>
                        <p className={cn("mt-0.5 font-display text-sm font-semibold tabular", v === null && "text-muted-foreground/50")}>
                          {formatNumber(v, col.digits)}
                        </p>
                        {showDeltas && d !== null && (
                          <DeltaPill
                            value={d}
                            digits={col.digits}
                            polarity={col.polarity}
                            className="mt-0.5 px-1.5 py-0 text-[10px] [&_svg]:size-3"
                          />
                        )}
                      </div>
                    )
                  })}
                </button>
              </article>
            </Fragment>
          )
        })}
      </div>

      {/* Vista desktop / tablet: tabella completa */}
      <div
        // biome-ignore lint/a11y/noNoninteractiveTabindex: regione scorrevole orizzontalmente deve essere raggiungibile da tastiera (WCAG)
        tabIndex={0}
        role="region"
        aria-label="Tabella storico visite scorrevole"
        className="hidden overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:block"
      >
      <table className="w-full border-separate border-spacing-0 text-sm tabular">
        <caption className="sr-only">Storico delle visite biometriche e circonferenze</caption>
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
            <th
              scope="col"
              aria-sort={ariaSort("date")}
              className="sticky left-0 z-10 border-b bg-card/95 px-4 py-3 font-medium backdrop-blur"
            >
              <button type="button" onClick={() => toggleSort("date")} className="inline-flex items-center gap-1.5 hover:text-foreground">
                Data <SortIcon id="date" sort={activeSort} />
              </button>
            </th>
            {columns.map((col) => (
              <th key={col.id} scope="col" aria-sort={ariaSort(col.id)} className="whitespace-nowrap border-b px-3 py-3 text-right font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort(col.id)}
                  className="inline-flex items-center gap-1.5 hover:text-foreground"
                >
                  <SortIcon id={col.id} sort={activeSort} />
                  <span>
                    {col.label}
                    {col.unit && <span className="ml-0.5 normal-case opacity-60">{col.unit}</span>}
                  </span>
                </button>
              </th>
            ))}
            <th scope="col" className="border-b px-2 py-3">
              <span className="sr-only">Azioni</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => {
            const protocolChanged = byDate && Boolean(row.protocol_id) && prevBiaRow !== undefined && prevBiaRow.protocol_id !== row.protocol_id
            const newer = sort.dir === "desc" ? prevBiaRow : row
            if (row.protocol_id) prevBiaRow = row

            return (
              <Fragment key={row.id}>
                {protocolChanged && (
                  <tr>
                    <td colSpan={columns.length + 2} className="border-b border-bia/20 bg-bia/[0.06] px-4 py-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-bia">
                        <Repeat className="size-3" />
                        Cambio strumento BIA ({newer?.protocol_name ?? "non specificato"})
                      </span>
                    </td>
                  </tr>
                )}
                <tr className="group cursor-pointer transition-colors hover:bg-accent/40" onClick={() => onEdit(row)}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 whitespace-nowrap border-b bg-card px-4 py-2.5 text-left font-medium group-hover:bg-accent"
                  >
                    <button
                      type="button"
                      className="rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={(e) => {
                        e.stopPropagation()
                        onEdit(row)
                      }}
                      aria-label={`Modifica visita del ${formatDate(row.checkup_date, "long")}`}
                    >
                      {formatDate(row.checkup_date)}
                    </button>
                  </th>
                  {columns.map((col) => {
                    const v = col.get(row)
                    const p = isNum(v) ? prevValue(row, col) : null
                    const d = isNum(v) && isNum(p) ? v - p : null
                    return (
                      <td key={col.id} className="whitespace-nowrap border-b px-3 py-2.5 text-right align-top">
                        <div className={cn(v === null && "text-muted-foreground/50")}>{formatNumber(v, col.digits)}</div>
                        {showDeltas && d !== null && (
                          <DeltaPill
                            value={d}
                            digits={col.digits}
                            polarity={col.polarity}
                            className="mt-0.5 px-1.5 py-0 text-[10px] [&_svg]:size-3"
                          />
                        )}
                      </td>
                    )
                  })}
                  <td className="border-b px-2 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8 rounded-lg" aria-label="Azioni visita">
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => onEdit(row)}>
                          <Pencil /> Modifica
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(row)}>
                          <Trash2 /> Elimina
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              </Fragment>
            )
          })}
        </tbody>
      </table>
      </div>
    </>
  )
}
