"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useSessionUser } from "@/components/layout/session-user-context"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"
import type { Tables, TablesInsert } from "@/types/database.types"

import { encodeMeditationNote, type MeditationLevel } from "../engine/meditation"

export type MentalDailyLog = Tables<"mental_daily_logs">
export type ThoughtJournalEntry = Tables<"thought_journal_entries">
export type MindRegulationSession = Tables<"mind_regulation_sessions">
export type CognitiveDailyLoad = Tables<"cognitive_daily_load">

const isMissingTable = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703"

function triggerBridgePush() {
  void fetch("/api/bridge/push-now", { method: "POST" }).catch(() => {})
}

export function useMentalDailyLogs(limit = 60) {
  return useQuery({
    queryKey: [...queryKeys.mental.logs, limit],
    staleTime: 60_000,
    queryFn: async (): Promise<{ rows: MentalDailyLog[]; migrationMissing: boolean }> => {
      const { data, error } = await createClient()
        .from("mental_daily_logs")
        .select("*")
        .order("log_date", { ascending: false })
        .limit(limit)
      if (error) {
        if (isMissingTable(error.code)) return { rows: [], migrationMissing: true }
        throw new Error(error.message)
      }
      return { rows: data ?? [], migrationMissing: false }
    },
  })
}

export function useUpsertMentalDailyLog() {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Omit<TablesInsert<"mental_daily_logs">, "user_id">) => {
      const { data, error } = await createClient()
        .from("mental_daily_logs")
        .upsert({ ...input, user_id: user.id, source_app: input.source_app ?? "vitruvian" }, { onConflict: "user_id,log_date" })
        .select("*")
        .single()
      if (error) {
        if (isMissingTable(error.code)) {
          throw new Error("Applica prima la migrazione 20261221000001_mental_wellness_and_bridge.sql su Supabase.")
        }
        throw new Error(error.message)
      }
      return data
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.mental.logs })
      triggerBridgePush()
    },
  })
}

export function useThoughtJournal(limit = 80) {
  return useQuery({
    queryKey: [...queryKeys.mental.thoughts, limit],
    staleTime: 60_000,
    queryFn: async (): Promise<{ rows: ThoughtJournalEntry[]; migrationMissing: boolean }> => {
      const { data, error } = await createClient()
        .from("thought_journal_entries")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit)
      if (error) {
        if (isMissingTable(error.code)) return { rows: [], migrationMissing: true }
        throw new Error(error.message)
      }
      return { rows: data ?? [], migrationMissing: false }
    },
  })
}

export function useSaveThoughtEntry() {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Omit<TablesInsert<"thought_journal_entries">, "user_id">) => {
      const client = createClient()
      if (input.id) {
        const { data, error } = await client
          .from("thought_journal_entries")
          .update(input)
          .eq("id", input.id)
          .select("*")
          .single()
        if (error) throw new Error(error.message)
        return data
      }
      const { data, error } = await client
        .from("thought_journal_entries")
        .insert({ ...input, user_id: user.id, source_app: input.source_app ?? "vitruvian" })
        .select("*")
        .single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.mental.thoughts })
      triggerBridgePush()
    },
  })
}

export function useDeleteThoughtEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("thought_journal_entries").delete().eq("id", id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.mental.thoughts })
      triggerBridgePush()
    },
  })
}

export function useRegulationSessions(limit = 40) {
  return useQuery({
    queryKey: [...queryKeys.mental.sessions, limit],
    staleTime: 60_000,
    queryFn: async (): Promise<MindRegulationSession[]> => {
      const { data, error } = await createClient()
        .from("mind_regulation_sessions")
        .select("*")
        .order("completed_at", { ascending: false })
        .limit(limit)
      if (error) {
        if (isMissingTable(error.code)) return []
        throw new Error(error.message)
      }
      return data ?? []
    },
  })
}

export function useLogRegulationSession() {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Omit<TablesInsert<"mind_regulation_sessions">, "user_id">) => {
      const { data, error } = await createClient()
        .from("mind_regulation_sessions")
        .insert({ ...input, user_id: user.id, source_app: input.source_app ?? "vitruvian" })
        .select("*")
        .single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.mental.sessions }),
  })
}

export function useLogMeditationSession() {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      level: MeditationLevel
      programId: string
      title: string
      duration_sec: number
      anxiety_before: number | null
      anxiety_after: number | null
      userNote?: string | null
    }) => {
      const client = createClient()
      const notes = encodeMeditationNote(
        { level: input.level, programId: input.programId, title: input.title },
        input.userNote,
      )
      const baseRow = {
        user_id: user.id,
        duration_sec: Math.min(7200, Math.max(10, Math.round(input.duration_sec))),
        anxiety_before: input.anxiety_before,
        anxiety_after: input.anxiety_after,
        notes,
        source_app: "vitruvian",
      }
      // Prima prova con il protocollo nativo meditation_<level>; se il DB ha ancora il vecchio CHECK, ripiega su worry_window
      const first = await client
        .from("mind_regulation_sessions")
        .insert({ ...baseRow, protocol: `meditation_${input.level}` })
        .select("*")
        .single()
      if (!first.error) return first.data
      if (first.error.code === "23514") {
        const fallback = await client
          .from("mind_regulation_sessions")
          .insert({ ...baseRow, protocol: "worry_window" })
          .select("*")
          .single()
        if (fallback.error) throw new Error(fallback.error.message)
        return fallback.data
      }
      throw new Error(first.error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.mental.sessions }),
  })
}

export function useCognitiveDailyLoad(limit = 60) {
  return useQuery({
    queryKey: [...queryKeys.mental.cognitive, limit],
    staleTime: 60_000,
    queryFn: async (): Promise<CognitiveDailyLoad[]> => {
      const { data, error } = await createClient()
        .from("cognitive_daily_load")
        .select("*")
        .order("day", { ascending: false })
        .limit(limit)
      if (error) {
        if (isMissingTable(error.code)) return []
        throw new Error(error.message)
      }
      return data ?? []
    },
  })
}
