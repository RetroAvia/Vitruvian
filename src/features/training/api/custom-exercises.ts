"use client"

/**
 * Libreria illimitata di esercizi personalizzati con fallback zero-downtime su
 * localStorage finché la tabella `custom_exercises` non è migrata su Supabase.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useSessionUser } from "@/components/layout/session-user-context"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"

import { isMuscle, slug, type ExerciseDef, type Muscle, type Pattern } from "../engine/catalog"
import { newId } from "../session/storage"

export interface CustomExercise {
  id: string
  user_id?: string
  code: string
  name: string
  muscle_primary: string | null
  muscles_secondary: string[]
  pattern: string
  equipment: string | null
  cues: string[]
  notes: string | null
  created_at?: string
  updated_at?: string
}

export interface SaveCustomExerciseInput {
  id?: string
  name: string
  muscle_primary: Muscle | null
  muscles_secondary: Muscle[]
  pattern: Pattern
  equipment?: string | null
  cues?: string[]
  notes?: string | null
}

const isMissingTable = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703"
const storageKey = (userId: string) => `vitruvian:custom-exercises:${userId}`

function readLocal(userId: string): CustomExercise[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(storageKey(userId))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as CustomExercise[]) : []
  } catch {
    return []
  }
}

function writeLocal(userId: string, rows: CustomExercise[]) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(rows))
  } catch {
    // ignore quota errors
  }
}

export function toExerciseDef(row: CustomExercise): ExerciseDef & { isCustom: true; equipment: string | null; cues: string[]; customId: string } {
  return {
    code: row.code,
    name: row.name,
    primary: isMuscle(row.muscle_primary) ? row.muscle_primary : null,
    secondary: (row.muscles_secondary ?? []).filter(isMuscle),
    pattern: (row.pattern as Pattern) || "isolation",
    compound: row.pattern !== "isolation" && row.pattern !== "cardio",
    isCustom: true,
    equipment: row.equipment ?? null,
    cues: row.cues ?? [],
    customId: row.id,
  }
}

export function useCustomExercises() {
  const user = useSessionUser()
  return useQuery({
    queryKey: queryKeys.training.customExercises,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<CustomExercise[]> => {
      const { data, error } = await createClient()
        .from("custom_exercises")
        .select("*")
        .order("name", { ascending: true })
      if (error) {
        if (isMissingTable(error.code)) {
          return readLocal(user.id).sort((a, b) => a.name.localeCompare(b.name, "it"))
        }
        throw new Error(error.message)
      }
      return (data ?? []) as CustomExercise[]
    },
  })
}

export function useSaveCustomExercise() {
  const qc = useQueryClient()
  const user = useSessionUser()
  return useMutation({
    mutationFn: async (input: SaveCustomExerciseInput): Promise<CustomExercise> => {
      const name = input.name.trim()
      const code = slug(name) || `custom_${Date.now().toString(36)}`
      const payload = {
        code,
        name,
        muscle_primary: input.pattern === "cardio" ? null : input.muscle_primary,
        muscles_secondary: input.pattern === "cardio" ? [] : input.muscles_secondary.filter((m) => m !== input.muscle_primary),
        pattern: input.pattern,
        equipment: input.equipment?.trim() || null,
        cues: (input.cues ?? []).map((c) => c.trim()).filter(Boolean),
        notes: input.notes?.trim() || null,
      }
      const client = createClient()
      const res = input.id
        ? await client.from("custom_exercises").update(payload).eq("id", input.id).select("*").single()
        : await client.from("custom_exercises").upsert(payload, { onConflict: "user_id,code" }).select("*").single()
      if (res.error) {
        if (isMissingTable(res.error.code)) {
          const list = readLocal(user.id)
          const now = new Date().toISOString()
          const existingIdx = input.id ? list.findIndex((x) => x.id === input.id) : list.findIndex((x) => x.code === code)
          const row: CustomExercise = {
            id: existingIdx >= 0 ? list[existingIdx]!.id : newId(),
            user_id: user.id,
            ...payload,
            created_at: existingIdx >= 0 ? list[existingIdx]!.created_at : now,
            updated_at: now,
          }
          const next = existingIdx >= 0 ? list.map((x, i) => (i === existingIdx ? row : x)) : [row, ...list]
          writeLocal(user.id, next)
          return row
        }
        throw new Error(res.error.message)
      }
      return res.data as CustomExercise
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.training.customExercises }),
  })
}

export function useDeleteCustomExercise() {
  const qc = useQueryClient()
  const user = useSessionUser()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("custom_exercises").delete().eq("id", id)
      if (error) {
        if (isMissingTable(error.code)) {
          writeLocal(user.id, readLocal(user.id).filter((x) => x.id !== id))
          return
        }
        throw new Error(error.message)
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.training.customExercises }),
  })
}
