"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useSessionUser } from "@/components/layout/session-user-context"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"
import type { TablesInsert, TablesUpdate } from "@/types/database.types"
import type { CalendarPeriod, WellbeingCheckin } from "@/types/domain"

const missingTable = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703"

export function useCheckins() {
  return useQuery({
    queryKey: queryKeys.checkin.all,
    staleTime: 2 * 60_000,
    queryFn: async (): Promise<WellbeingCheckin[]> => {
      const { data, error } = await createClient()
        .from("wellbeing_checkins")
        .select("*")
        .order("checkin_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(50)
      if (error) {
        if (missingTable(error.code)) return []
        throw new Error(error.message)
      }
      return data ?? []
    },
  })
}

export function useAddCheckin() {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Omit<TablesInsert<"wellbeing_checkins">, "user_id">) => {
      const { data, error } = await createClient()
        .from("wellbeing_checkins")
        .insert({ ...input, user_id: user.id })
        .select("*")
        .single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.checkin.all }),
  })
}

export function useDeleteCheckin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("wellbeing_checkins").delete().eq("id", id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.checkin.all }),
  })
}

export function useCalendarPeriods() {
  return useQuery({
    queryKey: queryKeys.checkin.periods,
    staleTime: 2 * 60_000,
    queryFn: async (): Promise<CalendarPeriod[]> => {
      const { data, error } = await createClient()
        .from("calendar_periods")
        .select("*")
        .order("start_date", { ascending: true })
        .limit(100)
      if (error) {
        if (missingTable(error.code)) return []
        throw new Error(error.message)
      }
      return data ?? []
    },
  })
}

export function useAddCalendarPeriod() {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Omit<TablesInsert<"calendar_periods">, "user_id">) => {
      const { data, error } = await createClient()
        .from("calendar_periods")
        .insert({ ...input, user_id: user.id })
        .select("*")
        .single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.checkin.periods }),
  })
}

export function useUpdateCalendarPeriod() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Omit<TablesUpdate<"calendar_periods">, "id" | "user_id"> }) => {
      const { data, error } = await createClient()
        .from("calendar_periods")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.checkin.periods }),
  })
}

export function useDeleteCalendarPeriod() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("calendar_periods").delete().eq("id", id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.checkin.periods }),
  })
}
