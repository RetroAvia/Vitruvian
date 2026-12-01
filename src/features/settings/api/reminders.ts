"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useSessionUser } from "@/components/layout/session-user-context"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"
import type { ReminderPreferences } from "@/types/domain"

const missingSchema = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703"

export const DEFAULT_REMINDER_PREFS: Omit<ReminderPreferences, "user_id" | "updated_at"> = {
  supplements_evening: false,
  supplements_hour: 21,
  skincare_pm: false,
  skincare_hour: 22,
  checkin_due: false,
}

export function useReminderPreferences() {
  const user = useSessionUser()
  return useQuery({
    queryKey: queryKeys.reminders,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Omit<ReminderPreferences, "user_id" | "updated_at">> => {
      const { data, error } = await createClient()
        .from("reminder_preferences")
        .select("supplements_evening, supplements_hour, skincare_pm, skincare_hour, checkin_due")
        .eq("user_id", user.id)
        .maybeSingle()
      if (error) {
        if (missingSchema(error.code)) return DEFAULT_REMINDER_PREFS
        throw new Error(error.message)
      }
      return data ?? DEFAULT_REMINDER_PREFS
    },
  })
}

export function useSaveReminderPreferences() {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: Partial<Omit<ReminderPreferences, "user_id" | "updated_at">>) => {
      const cur = qc.getQueryData<Omit<ReminderPreferences, "user_id" | "updated_at">>(queryKeys.reminders) ?? DEFAULT_REMINDER_PREFS
      const next = { ...cur, ...patch }
      const { data, error } = await createClient()
        .from("reminder_preferences")
        .upsert({ user_id: user.id, ...next }, { onConflict: "user_id" })
        .select("supplements_evening, supplements_hour, skincare_pm, skincare_hour, checkin_due")
        .single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: (data) => qc.setQueryData(queryKeys.reminders, data),
  })
}
