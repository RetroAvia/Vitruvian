"use client"

/**
 * API mesocicli periodizzati con fallback zero-downtime su localStorage
 * se la tabella `training_mesocycles` non è ancora stata migrata su Supabase.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useSessionUser } from "@/components/layout/session-user-context"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"

import type { MesocycleGoal, MesocycleStatus, TrainingMesocycle } from "../engine/mesocycle"
import { newId } from "../session/storage"

const isMissingTable = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703"
const storageKey = (userId: string) => `vitruvian:mesocycles:${userId}`

function readLocal(userId: string): TrainingMesocycle[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(storageKey(userId))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as TrainingMesocycle[]) : []
  } catch {
    return []
  }
}

function writeLocal(userId: string, rows: TrainingMesocycle[]) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(rows))
  } catch {
    // ignore quota errors
  }
}

export interface CreateMesocycleInput {
  name: string
  goal: MesocycleGoal
  weeks_total: number
  deload_week: number | null
  start_date: string
  plan_id?: string | null
  notes?: string | null
}

export function useMesocycles() {
  const user = useSessionUser()
  return useQuery({
    queryKey: queryKeys.training.mesocycles,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<TrainingMesocycle[]> => {
      const { data, error } = await createClient()
        .from("training_mesocycles")
        .select("*")
        .order("start_date", { ascending: false })
        .order("created_at", { ascending: false })
      if (error) {
        if (isMissingTable(error.code)) {
          return readLocal(user.id).sort((a, b) => b.start_date.localeCompare(a.start_date))
        }
        throw new Error(error.message)
      }
      return (data ?? []) as TrainingMesocycle[]
    },
  })
}

export function useCreateMesocycle() {
  const qc = useQueryClient()
  const user = useSessionUser()
  return useMutation({
    mutationFn: async (input: CreateMesocycleInput): Promise<TrainingMesocycle> => {
      const payload = {
        plan_id: input.plan_id ?? null,
        name: input.name.trim(),
        goal: input.goal,
        weeks_total: Math.max(3, Math.min(12, Math.round(input.weeks_total))),
        deload_week: input.deload_week,
        start_date: input.start_date,
        status: "active" as MesocycleStatus,
        notes: input.notes?.trim() || null,
      }
      const client = createClient()
      // Archivia eventuali altri blocchi attivi (un solo mesociclo attivo alla volta)
      const { data, error } = await client.from("training_mesocycles").insert(payload).select("*").single()
      if (error) {
        if (isMissingTable(error.code)) {
          const now = new Date().toISOString()
          const row: TrainingMesocycle = {
            id: newId(),
            user_id: user.id,
            ...payload,
            end_date: null,
            created_at: now,
            updated_at: now,
          }
          const prev = readLocal(user.id).map((m) => (m.status === "active" ? { ...m, status: "completed" as MesocycleStatus } : m))
          writeLocal(user.id, [row, ...prev])
          return row
        }
        throw new Error(error.message)
      }
      const created = data as TrainingMesocycle
      await client
        .from("training_mesocycles")
        .update({ status: "completed" })
        .eq("status", "active")
        .neq("id", created.id)
      return created
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.training.mesocycles }),
  })
}

export function useUpdateMesocycle() {
  const qc = useQueryClient()
  const user = useSessionUser()
  return useMutation({
    mutationFn: async (patch: { id: string; status?: MesocycleStatus; end_date?: string | null; notes?: string | null; name?: string }) => {
      const { id, ...rest } = patch
      const { error } = await createClient().from("training_mesocycles").update(rest).eq("id", id)
      if (error) {
        if (isMissingTable(error.code)) {
          const next = readLocal(user.id).map((m) => (m.id === id ? { ...m, ...rest, updated_at: new Date().toISOString() } : m))
          writeLocal(user.id, next)
          return
        }
        throw new Error(error.message)
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.training.mesocycles }),
  })
}

export function useDeleteMesocycle() {
  const qc = useQueryClient()
  const user = useSessionUser()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("training_mesocycles").delete().eq("id", id)
      if (error) {
        if (isMissingTable(error.code)) {
          writeLocal(user.id, readLocal(user.id).filter((m) => m.id !== id))
          return
        }
        throw new Error(error.message)
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.training.mesocycles }),
  })
}
