"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useSessionUser } from "@/components/layout/session-user-context"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"
import type { Tables, TablesInsert } from "@/types/database.types"

import {
  encodeMeditationNote,
  mapStress10To5,
  type MeditationEyeMode,
  type MeditationLevel,
} from "../engine/meditation"

export type MentalDailyLog = Tables<"mental_daily_logs">
export type ThoughtJournalEntry = Tables<"thought_journal_entries">
export type MindRegulationSession = Tables<"mind_regulation_sessions">
export type CognitiveDailyLoad = Tables<"cognitive_daily_load">

const isMissingTable = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703"

function triggerBridgePush() {
  void fetch("/api/bridge/push-now", { method: "POST" }).catch(() => {})
}

const CANONICAL_MENTAL_LOGS_LIMIT = 60
const CANONICAL_THOUGHTS_LIMIT = 80
const CANONICAL_SESSIONS_LIMIT = 40
const CANONICAL_COGNITIVE_LIMIT = 60

export function useMentalDailyLogs(limit = CANONICAL_MENTAL_LOGS_LIMIT) {
  const canonical = limit <= CANONICAL_MENTAL_LOGS_LIMIT
  const fetchLimit = canonical ? CANONICAL_MENTAL_LOGS_LIMIT : limit
  return useQuery({
    queryKey: canonical ? queryKeys.mental.logs : [...queryKeys.mental.logs, limit],
    staleTime: 60_000,
    queryFn: async (): Promise<{ rows: MentalDailyLog[]; migrationMissing: boolean }> => {
      const { data, error } = await createClient()
        .from("mental_daily_logs")
        .select("*")
        .order("log_date", { ascending: false })
        .limit(fetchLimit)
      if (error) {
        if (isMissingTable(error.code)) return { rows: [], migrationMissing: true }
        throw new Error(error.message)
      }
      return { rows: data ?? [], migrationMissing: false }
    },
    select: (d) => (limit < d.rows.length ? { ...d, rows: d.rows.slice(0, limit) } : d),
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

export function useThoughtJournal(limit = CANONICAL_THOUGHTS_LIMIT) {
  const canonical = limit <= CANONICAL_THOUGHTS_LIMIT
  const fetchLimit = canonical ? CANONICAL_THOUGHTS_LIMIT : limit
  return useQuery({
    queryKey: canonical ? queryKeys.mental.thoughts : [...queryKeys.mental.thoughts, limit],
    staleTime: 60_000,
    queryFn: async (): Promise<{ rows: ThoughtJournalEntry[]; migrationMissing: boolean }> => {
      const { data, error } = await createClient()
        .from("thought_journal_entries")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(fetchLimit)
      if (error) {
        if (isMissingTable(error.code)) return { rows: [], migrationMissing: true }
        throw new Error(error.message)
      }
      return { rows: data ?? [], migrationMissing: false }
    },
    select: (d) => (limit < d.rows.length ? { ...d, rows: d.rows.slice(0, limit) } : d),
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

export function useRegulationSessions(limit = CANONICAL_SESSIONS_LIMIT) {
  const canonical = limit <= CANONICAL_SESSIONS_LIMIT
  const fetchLimit = canonical ? CANONICAL_SESSIONS_LIMIT : limit
  return useQuery({
    queryKey: canonical ? queryKeys.mental.sessions : [...queryKeys.mental.sessions, limit],
    staleTime: 60_000,
    queryFn: async (): Promise<MindRegulationSession[]> => {
      const { data, error } = await createClient()
        .from("mind_regulation_sessions")
        .select("*")
        .order("completed_at", { ascending: false })
        .limit(fetchLimit)
      if (error) {
        if (isMissingTable(error.code)) return []
        throw new Error(error.message)
      }
      return data ?? []
    },
    select: (rows) => (limit < rows.length ? rows.slice(0, limit) : rows),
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
      stress_before_10?: number | null
      stress_after_10?: number | null
      focus_before_10?: number | null
      focus_after_10?: number | null
      sleep_before_10?: number | null
      sleep_after_10?: number | null
      eye_mode?: MeditationEyeMode | null
      userNote?: string | null
    }) => {
      const client = createClient()
      const notes = encodeMeditationNote(
        {
          level: input.level,
          programId: input.programId,
          title: input.title,
          metrics: {
            stressBefore10: input.stress_before_10 ?? null,
            stressAfter10: input.stress_after_10 ?? null,
            focusBefore10: input.focus_before_10 ?? null,
            focusAfter10: input.focus_after_10 ?? null,
            sleepBefore10: input.sleep_before_10 ?? null,
            sleepAfter10: input.sleep_after_10 ?? null,
            eyeMode: input.eye_mode ?? null,
          },
        },
        input.userNote,
      )
      // Rispetta il vincolo Postgres CHECK (1..5) mappando in sicurezza la scala 1–10 dello stress
      const dbBefore = input.stress_before_10 != null ? mapStress10To5(input.stress_before_10) : input.anxiety_before
      const dbAfter = input.stress_after_10 != null ? mapStress10To5(input.stress_after_10) : input.anxiety_after
      const baseRow = {
        user_id: user.id,
        duration_sec: Math.min(7200, Math.max(10, Math.round(input.duration_sec))),
        anxiety_before: dbBefore,
        anxiety_after: dbAfter,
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

export function useCognitiveDailyLoad(limit = CANONICAL_COGNITIVE_LIMIT) {
  const canonical = limit <= CANONICAL_COGNITIVE_LIMIT
  const fetchLimit = canonical ? CANONICAL_COGNITIVE_LIMIT : limit
  return useQuery({
    queryKey: canonical ? queryKeys.mental.cognitive : [...queryKeys.mental.cognitive, limit],
    staleTime: 60_000,
    queryFn: async (): Promise<CognitiveDailyLoad[]> => {
      const { data, error } = await createClient()
        .from("cognitive_daily_load")
        .select("*")
        .order("day", { ascending: false })
        .limit(fetchLimit)
      if (error) {
        if (isMissingTable(error.code)) return []
        throw new Error(error.message)
      }
      return data ?? []
    },
    select: (rows) => (limit < rows.length ? rows.slice(0, limit) : rows),
  })
}
