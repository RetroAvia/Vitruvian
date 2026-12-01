"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useSessionUser } from "@/components/layout/session-user-context"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"
import type { ExtraMeal } from "@/types/domain"

const missingSchema = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703"

export function useExtraMeals(fromISO: string) {
  return useQuery({
    queryKey: queryKeys.diet.extras(fromISO),
    staleTime: 2 * 60_000,
    queryFn: async (): Promise<ExtraMeal[]> => {
      const { data, error } = await createClient()
        .from("extra_meals")
        .select("*")
        .gte("log_date", fromISO)
        .order("log_date", { ascending: false })
        .order("created_at", { ascending: false })
      if (error) {
        if (missingSchema(error.code)) return []
        throw new Error(error.message)
      }
      return data ?? []
    },
  })
}

export function useAddExtraMeal(fromISO: string) {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      log_date: string
      label: string
      est_kcal?: number | null
      is_free_meal?: boolean
      notes?: string | null
    }) => {
      const { data, error } = await createClient()
        .from("extra_meals")
        .insert({
          user_id: user.id,
          log_date: input.log_date,
          label: input.label.trim(),
          est_kcal: input.est_kcal ?? null,
          is_free_meal: input.is_free_meal ?? true,
          notes: input.notes?.trim() || null,
        })
        .select("*")
        .single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.diet.extras(fromISO) }),
  })
}

export function useDeleteExtraMeal(fromISO: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("extra_meals").delete().eq("id", id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.diet.extras(fromISO) }),
  })
}
