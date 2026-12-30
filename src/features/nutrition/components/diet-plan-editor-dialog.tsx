"use client"

import { useQueryClient } from "@tanstack/react-query"
import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { MEAL_SLOT_LABELS } from "@/config/constants"
import { formatNumber } from "@/lib/format"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"

import type { DayWithMeals, MealItem } from "../types"

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  planId: string
  day: DayWithMeals
}

export function DietPlanEditorDialog({ open, onOpenChange, planId, day }: Props) {
  const qc = useQueryClient()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [draftQty, setDraftQty] = useState<Record<string, string>>({})
  const [draftKcal, setDraftKcal] = useState<Record<string, string>>({})
  const [newFoodMealId, setNewFoodMealId] = useState<string | null>(null)
  const [newName, setNewName] = useState("")
  const [newQty, setNewQty] = useState("100")
  const [newUnit, setNewUnit] = useState("g")
  const [newKcal, setNewKcal] = useState("")
  const [newP, setNewP] = useState("")
  const [newC, setNewC] = useState("")
  const [newF, setNewF] = useState("")

  async function refresh() {
    await qc.invalidateQueries({ queryKey: queryKeys.diet.tree(planId) })
  }

  async function saveItem(item: MealItem) {
    const qtyRaw = draftQty[item.id]
    const kcalRaw = draftKcal[item.id]
    const nextQty = qtyRaw !== undefined ? Number(qtyRaw) : item.quantity
    const nextKcal = kcalRaw !== undefined ? Number(kcalRaw) : item.kcal
    const ratio =
      item.quantity && item.quantity > 0 && nextQty !== null && Number.isFinite(nextQty) && nextQty > 0
        ? nextQty / item.quantity
        : 1

    setBusyId(item.id)
    try {
      const { error } = await createClient()
        .from("meal_items")
        .update({
          quantity: nextQty !== null && Number.isFinite(nextQty) ? nextQty : item.quantity,
          kcal: nextKcal !== null && Number.isFinite(nextKcal) ? Math.round(nextKcal) : item.kcal !== null ? Math.round(item.kcal * ratio) : null,
          protein_g: item.protein_g !== null ? Math.round(item.protein_g * ratio * 10) / 10 : null,
          carbs_g: item.carbs_g !== null ? Math.round(item.carbs_g * ratio * 10) / 10 : null,
          fat_g: item.fat_g !== null ? Math.round(item.fat_g * ratio * 10) / 10 : null,
        })
        .eq("id", item.id)
      if (error) throw new Error(error.message)
      await refresh()
      toast.success(`${item.food_name} aggiornato nel piano`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Errore aggiornamento")
    } finally {
      setBusyId(null)
    }
  }

  async function removeItem(item: MealItem) {
    setBusyId(item.id)
    try {
      const { error } = await createClient().from("meal_items").delete().eq("id", item.id)
      if (error) throw new Error(error.message)
      await refresh()
      toast.success(`${item.food_name} rimosso`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Errore rimozione")
    } finally {
      setBusyId(null)
    }
  }

  async function addItem(mealId: string, sortOrder: number) {
    if (!newName.trim()) return
    setBusyId(`add-${mealId}`)
    try {
      const { error } = await createClient().from("meal_items").insert({
        meal_id: mealId,
        food_name: newName.trim(),
        quantity: Number(newQty) || 100,
        unit: newUnit.trim() || "g",
        kcal: newKcal.trim() ? Math.round(Number(newKcal)) : null,
        protein_g: newP.trim() ? Number(newP) : null,
        carbs_g: newC.trim() ? Number(newC) : null,
        fat_g: newF.trim() ? Number(newF) : null,
        sort_order: sortOrder,
      })
      if (error) throw new Error(error.message)
      setNewName("")
      setNewQty("100")
      setNewKcal("")
      setNewP("")
      setNewC("")
      setNewF("")
      setNewFoodMealId(null)
      await refresh()
      toast.success("Alimento aggiunto al piano")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Errore inserimento")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="size-4 text-primary" />
            Editor Piano — {day.label}
          </DialogTitle>
          <DialogDescription>
            Modifica grammature, aggiungi o rimuovi alimenti direttamente in-app (senza passare dall&apos;AI Bridge).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {day.meals.map((meal) => (
            <div key={meal.id} className="surface-inset space-y-2.5 rounded-xl p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">{meal.label ?? MEAL_SLOT_LABELS[meal.slot]}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 rounded-lg text-[11px]"
                  onClick={() => setNewFoodMealId(newFoodMealId === meal.id ? null : meal.id)}
                >
                  <Plus className="size-3" />
                  Aggiungi alimento
                </Button>
              </div>

              <ul className="space-y-2">
                {meal.items.map((it) => {
                  const busy = busyId === it.id
                  return (
                    <li key={it.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-background/50 p-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium">{it.food_name}</p>
                        <p className="text-[10.5px] tabular text-muted-foreground">
                          P {formatNumber(it.protein_g, 0)} · C {formatNumber(it.carbs_g, 0)} · G {formatNumber(it.fat_g, 0)}
                        </p>
                      </div>
                      <Input
                        type="number"
                        className="h-7 w-18 rounded-md px-2 text-xs tabular"
                        value={draftQty[it.id] ?? (it.quantity !== null ? String(it.quantity) : "")}
                        onChange={(e) => setDraftQty((p) => ({ ...p, [it.id]: e.target.value }))}
                        aria-label={`Grammi ${it.food_name}`}
                      />
                      <span className="text-[11px] text-muted-foreground">{it.unit}</span>
                      <Input
                        type="number"
                        className="h-7 w-18 rounded-md px-2 text-xs tabular"
                        value={draftKcal[it.id] ?? (it.kcal !== null ? String(Math.round(it.kcal)) : "")}
                        onChange={(e) => setDraftKcal((p) => ({ ...p, [it.id]: e.target.value }))}
                        aria-label={`Kcal ${it.food_name}`}
                        placeholder="kcal"
                      />
                      <Button type="button" size="sm" className="h-7 rounded-md px-2 text-[11px]" disabled={busy} onClick={() => void saveItem(it)}>
                        {busy ? <LoaderCircle className="size-3 animate-spin" /> : "Salva"}
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-7 rounded-md text-muted-foreground hover:text-destructive"
                        disabled={busy}
                        aria-label={`Rimuovi ${it.food_name}`}
                        onClick={() => void removeItem(it)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </li>
                  )
                })}
              </ul>

              {newFoodMealId === meal.id && (
                <div className="space-y-2 rounded-lg border border-dashed bg-background/60 p-2.5">
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_72px_68px]">
                    <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nome alimento" className="h-8 rounded-lg text-xs" />
                    <Input type="number" value={newQty} onChange={(e) => setNewQty(e.target.value)} placeholder="Qtà" className="h-8 rounded-lg text-xs tabular" />
                    <Input value={newUnit} onChange={(e) => setNewUnit(e.target.value)} placeholder="g" className="h-8 rounded-lg text-xs" />
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <Input type="number" value={newKcal} onChange={(e) => setNewKcal(e.target.value)} placeholder="kcal" className="h-8 rounded-lg text-xs tabular" />
                    <Input type="number" value={newP} onChange={(e) => setNewP(e.target.value)} placeholder="P (g)" className="h-8 rounded-lg text-xs tabular" />
                    <Input type="number" value={newC} onChange={(e) => setNewC(e.target.value)} placeholder="C (g)" className="h-8 rounded-lg text-xs tabular" />
                    <Input type="number" value={newF} onChange={(e) => setNewF(e.target.value)} placeholder="G (g)" className="h-8 rounded-lg text-xs tabular" />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" size="sm" variant="ghost" className="h-7 rounded-lg text-xs" onClick={() => setNewFoodMealId(null)}>
                      Annulla
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 rounded-lg text-xs"
                      disabled={!newName.trim() || busyId === `add-${meal.id}`}
                      onClick={() => void addItem(meal.id, meal.items.length + 1)}
                    >
                      Aggiungi
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
