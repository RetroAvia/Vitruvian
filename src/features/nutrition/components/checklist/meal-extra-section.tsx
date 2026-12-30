"use client"

import { Plus, Search, Trash2, Utensils } from "lucide-react"
import dynamic from "next/dynamic"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { formatNumber } from "@/lib/format"
import type { ExtraMeal } from "@/types/domain"

import { formatEntryAmount } from "../../engine/meal-log-details"

const FoodPicker = dynamic(() => import("../food-picker").then((m) => m.FoodPicker), {
  ssr: false,
  loading: () => <Skeleton className="h-36 rounded-xl" />,
})

interface Props {
  date: string
  dayExtras: ExtraMeal[]
  addPending: boolean
  onAddExtra: (payload: { log_date: string; label: string; est_kcal: number | null; is_free_meal: boolean }) => Promise<unknown>
  onDeleteExtra: (id: string) => void
}

export function MealExtraSection({ date, dayExtras, addPending, onAddExtra, onDeleteExtra }: Props) {
  const [openExtraForm, setOpenExtraForm] = useState(false)
  const [openExtraPicker, setOpenExtraPicker] = useState(false)
  const [extraLabel, setExtraLabel] = useState("")
  const [extraKcal, setExtraKcal] = useState("")
  const [extraFree, setExtraFree] = useState(true)

  return (
    <div className="mt-5 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Utensils className="size-3.5 text-bia" />
          <span>Pasto libero / Extra del giorno</span>
          {dayExtras.length > 0 && <span className="text-muted-foreground">({dayExtras.length})</span>}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 rounded-lg text-xs"
          onClick={() => {
            setOpenExtraForm((v) => !v)
            setOpenExtraPicker(false)
          }}
        >
          <Plus className="size-3.5" />
          {openExtraForm ? "Chiudi" : "Aggiungi extra"}
        </Button>
      </div>

      {openExtraForm && (
        <form
          className="mt-3 space-y-2.5 rounded-xl border bg-background/40 p-3"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!extraLabel.trim()) return
            const kNum = extraKcal.trim() ? Number(extraKcal) : null
            try {
              await onAddExtra({
                log_date: date,
                label: extraLabel,
                est_kcal: kNum && Number.isFinite(kNum) && kNum >= 0 ? Math.round(kNum) : null,
                is_free_meal: extraFree,
              })
              setExtraLabel("")
              setExtraKcal("")
              setOpenExtraForm(false)
              setOpenExtraPicker(false)
              toast.success("Pasto extra registrato")
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore registrazione extra")
            }
          }}
        >
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_110px_auto]">
            <Input
              value={extraLabel}
              onChange={(e) => setExtraLabel(e.target.value)}
              placeholder="Es. Pizza con amici, gelato, cena fuori..."
              className="h-10 rounded-xl"
              required
            />
            <Input
              type="number"
              min={0}
              max={6000}
              value={extraKcal}
              onChange={(e) => setExtraKcal(e.target.value)}
              placeholder="kcal (opz.)"
              className="h-10 rounded-xl"
            />
            <Button type="submit" size="sm" className="h-10 w-full rounded-xl sm:w-auto" disabled={addPending}>
              Salva
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={extraFree}
                onChange={(e) => setExtraFree(e.target.checked)}
                className="size-3.5 accent-[var(--bia)]"
              />
              Pasto libero programmato (non penalizza il punteggio di aderenza)
            </label>
            <button
              type="button"
              onClick={() => setOpenExtraPicker((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-neon hover:underline"
            >
              <Search className="size-3" />
              {openExtraPicker ? "Chiudi lista alimenti" : "Cerca kcal dalla lista"}
            </button>
          </div>
          {openExtraPicker && (
            <FoodPicker
              compact
              addLabel="Usa questo"
              onAdd={(entry) => {
                setExtraLabel(`${entry.name} (${formatEntryAmount(entry.quantity, entry.unit)})`)
                setExtraKcal(String(Math.round(entry.kcal)))
                setOpenExtraPicker(false)
              }}
            />
          )}
        </form>
      )}

      {dayExtras.length > 0 && (
        <ul className="mt-2.5 space-y-1.5">
          {dayExtras.map((ex) => (
            <li key={ex.id} className="surface-inset flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs">
              <div className="min-w-0">
                <span className="font-medium">{ex.label}</span>
                {ex.est_kcal !== null && <span className="ml-2 tabular text-muted-foreground">· {formatNumber(ex.est_kcal, 0)} kcal</span>}
                {ex.is_free_meal && (
                  <span className="ml-2 rounded-full bg-bia/15 px-2 py-0.5 text-[10px] font-medium text-bia">Pasto libero</span>
                )}
              </div>
              <button
                type="button"
                aria-label={`Elimina ${ex.label}`}
                onClick={() => onDeleteExtra(ex.id)}
                className="rounded p-1 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
