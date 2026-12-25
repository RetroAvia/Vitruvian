"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useSessionUser } from "@/components/layout/session-user-context"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"
import type { Json, TablesInsert } from "@/types/database.types"
import type { SkincareLog, SkincareProduct, SkincareRoutine, SkincareRoutineStep } from "@/types/domain"

import type { RoutineWithSteps } from "../engine/conflicts"
import type { SkincareImport } from "../schema"

const missingSchema = (code?: string) =>
  code === "42P01" || code === "PGRST205" || code === "42703" || code === "42883" || code === "PGRST202"

export function useSkincareProducts() {
  return useQuery({
    queryKey: queryKeys.skincare.products,
    staleTime: 3 * 60_000,
    queryFn: async (): Promise<SkincareProduct[]> => {
      const { data, error } = await createClient()
        .from("skincare_products")
        .select("*")
        .order("is_active", { ascending: false })
        .order("name", { ascending: true })
      if (error) {
        if (missingSchema(error.code)) return []
        throw new Error(error.message)
      }
      return data ?? []
    },
  })
}

export function useAddSkincareProduct() {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Omit<TablesInsert<"skincare_products">, "user_id">) => {
      const { data, error } = await createClient()
        .from("skincare_products")
        .insert({ ...input, user_id: user.id })
        .select("*")
        .single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.skincare.products }),
  })
}

export function useToggleSkincareProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; is_active: boolean }) => {
      const { error } = await createClient()
        .from("skincare_products")
        .update({ is_active: input.is_active })
        .eq("id", input.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.skincare.products })
      qc.invalidateQueries({ queryKey: queryKeys.skincare.routines })
    },
  })
}

export function useDeleteSkincareProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("skincare_products").delete().eq("id", id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.skincare.products })
      qc.invalidateQueries({ queryKey: queryKeys.skincare.routines })
    },
  })
}

export function useSkincareRoutines() {
  return useQuery({
    queryKey: queryKeys.skincare.routines,
    staleTime: 3 * 60_000,
    queryFn: async (): Promise<RoutineWithSteps[]> => {
      const sb = createClient()
      const [routRes, stepRes, prodRes] = await Promise.all([
        sb.from("skincare_routines").select("*").order("slot", { ascending: true }).order("created_at", { ascending: false }),
        sb.from("skincare_routine_steps").select("*").order("step_order", { ascending: true }),
        sb.from("skincare_products").select("*"),
      ])

      for (const r of [routRes, stepRes, prodRes]) {
        if (r.error) {
          if (missingSchema(r.error.code)) return []
          throw new Error(r.error.message)
        }
      }

      const routines: SkincareRoutine[] = routRes.data ?? []
      const steps: SkincareRoutineStep[] = stepRes.data ?? []
      const productsById = new Map<string, SkincareProduct>((prodRes.data ?? []).map((p) => [p.id, p]))
      const stepsByRoutine = new Map<string, Array<SkincareRoutineStep & { product?: SkincareProduct | null }>>()

      for (const s of steps) {
        const list = stepsByRoutine.get(s.routine_id) ?? []
        list.push({ ...s, product: s.product_id ? productsById.get(s.product_id) ?? null : null })
        stepsByRoutine.set(s.routine_id, list)
      }

      return routines.map((r) => ({
        ...r,
        steps: stepsByRoutine.get(r.id) ?? [],
      }))
    },
  })
}

const CANONICAL_SKINCARE_LOG_LIMIT = 30

export function useSkincareLogs(limit = CANONICAL_SKINCARE_LOG_LIMIT) {
  const canonical = limit <= CANONICAL_SKINCARE_LOG_LIMIT
  const fetchLimit = canonical ? CANONICAL_SKINCARE_LOG_LIMIT : limit
  return useQuery({
    queryKey: canonical ? queryKeys.skincare.logs : [...queryKeys.skincare.logs, limit],
    staleTime: 2 * 60_000,
    queryFn: async (): Promise<SkincareLog[]> => {
      const { data, error } = await createClient()
        .from("skincare_logs")
        .select("*")
        .order("log_date", { ascending: false })
        .limit(fetchLimit)
      if (error) {
        if (missingSchema(error.code)) return []
        throw new Error(error.message)
      }
      return data ?? []
    },
    select: (rows) => (limit < rows.length ? rows.slice(0, limit) : rows),
  })
}

export function useUpsertSkincareLog() {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      log_date: string
      am_done: boolean
      pm_done: boolean
      skin_feel?: number | null
      irritation: boolean
      breakout: boolean
      notes?: string | null
    }) => {
      const { data, error } = await createClient()
        .from("skincare_logs")
        .upsert(
          {
            user_id: user.id,
            log_date: input.log_date,
            am_done: input.am_done,
            pm_done: input.pm_done,
            skin_feel: input.skin_feel ?? null,
            irritation: input.irritation,
            breakout: input.breakout,
            notes: input.notes ?? null,
          },
          { onConflict: "user_id,log_date" },
        )
        .select("*")
        .single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.skincare.logs }),
  })
}

export function useImportSkincareRoutine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: SkincareImport) => {
      const { data, error } = await createClient().rpc("import_skincare_routine", {
        p: payload as unknown as Json,
      })
      if (error) {
        if (missingSchema(error.code)) {
          throw new Error("Funzione import_skincare_routine non ancora disponibile su Supabase: esegui prima la migrazione 20261022000001.")
        }
        throw new Error(error.message)
      }
      return data as { products?: number; routines?: number } | null
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.skincare.products })
      qc.invalidateQueries({ queryKey: queryKeys.skincare.routines })
    },
  })
}
