"use client"

import { useQuery } from "@tanstack/react-query"

import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"
import type { DietRecipe, RecipeIngredient } from "@/types/domain"

const missingTable = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703"

export function useDietRecipes(planId: string | null) {
  return useQuery({
    queryKey: queryKeys.diet.recipes(planId ?? "none"),
    enabled: Boolean(planId),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<DietRecipe[]> => {
      if (!planId) return []
      const { data, error } = await createClient()
        .from("diet_recipes")
        .select("*")
        .eq("plan_id", planId)
        .order("difficulty", { ascending: true })
        .order("title", { ascending: true })
      if (error) {
        if (missingTable(error.code)) return []
        throw new Error(error.message)
      }
      return (data ?? []).map((r) => ({
        ...r,
        difficulty: r.difficulty === "elaborate" ? "elaborate" : "quick",
        ingredients: Array.isArray(r.ingredients) ? (r.ingredients as unknown as RecipeIngredient[]) : [],
      }))
    },
  })
}
