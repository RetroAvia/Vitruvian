"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useSessionUser } from "@/components/layout/session-user-context"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"
import type { ExerciseGoal } from "@/types/domain"

const missingSchema = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703"

export function computeTargetE1rm(weightKg: number | null, reps: number | null): number | null {
  if (!weightKg || weightKg <= 0) return null
  if (!reps || reps <= 1) return Math.round(weightKg * 10) / 10
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10
}

export function useExerciseGoals() {
  return useQuery({
    queryKey: queryKeys.training.goals,
    staleTime: 3 * 60_000,
    queryFn: async (): Promise<ExerciseGoal[]> => {
      const { data, error } = await createClient()
        .from("exercise_goals")
        .select("*")
        .order("updated_at", { ascending: false })
      if (error) {
        if (missingSchema(error.code)) return []
        throw new Error(error.message)
      }
      return data ?? []
    },
  })
}

export function useUpsertExerciseGoal() {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      exercise_code: string
      exercise_name: string
      target_weight_kg: number | null
      target_reps: number | null
      deadline?: string | null
      notes?: string | null
    }) => {
      const target_e1rm = computeTargetE1rm(input.target_weight_kg, input.target_reps)
      const { data, error } = await createClient()
        .from("exercise_goals")
        .upsert(
          {
            user_id: user.id,
            exercise_code: input.exercise_code,
            exercise_name: input.exercise_name,
            target_weight_kg: input.target_weight_kg,
            target_reps: input.target_reps,
            target_e1rm,
            deadline: input.deadline || null,
            notes: input.notes?.trim() || null,
          },
          { onConflict: "user_id,exercise_code" },
        )
        .select("*")
        .single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.training.goals }),
  })
}

export function useDeleteExerciseGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("exercise_goals").delete().eq("id", id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.training.goals }),
  })
}
