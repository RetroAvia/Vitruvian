"use client"

/**
 * API Diario dei Sogni con fallback zero-downtime su localStorage
 * (scoped per userId) se la migrazione `20261231000001_dream_journal.sql`
 * non è ancora stata eseguita su Supabase.
 *
 * PRIVACY: i sogni restano strettamente privati dentro Vitruvian
 * (nessuna chiamata a `triggerBridgePush` verso ArachnoForge/Hub).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useSessionUser } from "@/components/layout/session-user-context"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"
import type { Tables } from "@/types/database.types"

import { autoTitleFromDream, type DreamEmotionId, type DreamEntry } from "../engine/dreams"

const isMissingDreamTable = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703"
const storageKey = (userId: string) => `vitruvian:dreams:${userId}`

const CANONICAL_DREAMS_LIMIT = 60

function createLocalId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === "x" ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

function normalizeRow(row: Tables<"dream_journal_entries">): DreamEntry {
  return {
    ...row,
    waking_emotion: row.waking_emotion as DreamEmotionId,
    tags: Array.isArray(row.tags) ? row.tags : [],
    action_items: Array.isArray(row.action_items) ? row.action_items : [],
  }
}

function sortDreams(rows: DreamEntry[]): DreamEntry[] {
  return rows.toSorted(
    (a, b) => b.dream_date.localeCompare(a.dream_date) || b.recorded_at.localeCompare(a.recorded_at),
  )
}

function readLocal(userId: string): DreamEntry[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(storageKey(userId))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? sortDreams(parsed as DreamEntry[]) : []
  } catch {
    return []
  }
}

function writeLocal(userId: string, rows: DreamEntry[]) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(sortDreams(rows)))
  } catch {
    // ignora errori di quota localStorage
  }
}

export interface DreamJournalData {
  rows: DreamEntry[]
  usingLocalFallback: boolean
}

export interface SaveDreamInput {
  id?: string
  dream_date: string
  recorded_at?: string
  title?: string | null
  content: string
  waking_emotion: DreamEmotionId
  emotion_intensity: number
  is_lucid?: boolean
  has_multiple_awakenings?: boolean
  is_nightmare?: boolean
  is_recurring?: boolean
  tags?: string[]
  ai_analysis?: string | null
  action_items?: string[]
  linked_thought_id?: string | null
}

export function useDreamJournal(limit = CANONICAL_DREAMS_LIMIT) {
  const user = useSessionUser()
  const canonical = limit <= CANONICAL_DREAMS_LIMIT
  const fetchLimit = canonical ? CANONICAL_DREAMS_LIMIT : limit

  return useQuery({
    queryKey: canonical ? queryKeys.mental.dreams : [...queryKeys.mental.dreams, limit],
    staleTime: 60_000,
    queryFn: async (): Promise<DreamJournalData> => {
      const { data, error } = await createClient()
        .from("dream_journal_entries")
        .select("*")
        .order("dream_date", { ascending: false })
        .order("recorded_at", { ascending: false })
        .limit(fetchLimit)

      if (error) {
        if (isMissingDreamTable(error.code)) {
          return { rows: readLocal(user.id).slice(0, fetchLimit), usingLocalFallback: true }
        }
        throw new Error(error.message)
      }
      return { rows: (data ?? []).map(normalizeRow), usingLocalFallback: false }
    },
    select: (d) => (limit < d.rows.length ? { ...d, rows: d.rows.slice(0, limit) } : d),
  })
}

export function useSaveDreamEntry() {
  const user = useSessionUser()
  const qc = useQueryClient()

  return useMutation({
    mutationFn: async (input: SaveDreamInput): Promise<DreamEntry> => {
      const client = createClient()
      const cleanContent = input.content.trim()
      const cleanTitle = input.title?.trim() || autoTitleFromDream(cleanContent)
      const cleanTags = Array.from(
        new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean)),
      )
      const cleanActions = (input.action_items ?? []).map((a) => a.trim()).filter(Boolean).slice(0, 5)
      const nowIso = new Date().toISOString()

      if (input.id) {
        const patch = {
          dream_date: input.dream_date,
          recorded_at: input.recorded_at ?? nowIso,
          title: cleanTitle,
          content: cleanContent,
          waking_emotion: input.waking_emotion,
          emotion_intensity: Math.max(1, Math.min(5, Math.round(input.emotion_intensity))),
          is_lucid: Boolean(input.is_lucid),
          has_multiple_awakenings: Boolean(input.has_multiple_awakenings),
          is_nightmare: Boolean(input.is_nightmare),
          is_recurring: Boolean(input.is_recurring),
          tags: cleanTags,
          ai_analysis: input.ai_analysis === undefined ? undefined : input.ai_analysis?.trim() || null,
          action_items: input.action_items === undefined ? undefined : cleanActions,
          linked_thought_id: input.linked_thought_id === undefined ? undefined : input.linked_thought_id,
        }

        const { data, error } = await client
          .from("dream_journal_entries")
          .update(patch)
          .eq("id", input.id)
          .select("*")
          .single()

        if (error) {
          if (isMissingDreamTable(error.code)) {
            const list = readLocal(user.id)
            const idx = list.findIndex((r) => r.id === input.id)
            if (idx < 0) throw new Error("Sogno locale non trovato.")
            const current = list[idx]!
            const updated: DreamEntry = {
              ...current,
              dream_date: patch.dream_date,
              recorded_at: patch.recorded_at,
              title: patch.title,
              content: patch.content,
              waking_emotion: patch.waking_emotion,
              emotion_intensity: patch.emotion_intensity,
              is_lucid: patch.is_lucid,
              has_multiple_awakenings: patch.has_multiple_awakenings,
              is_nightmare: patch.is_nightmare,
              is_recurring: patch.is_recurring,
              tags: patch.tags,
              ai_analysis: patch.ai_analysis === undefined ? current.ai_analysis : patch.ai_analysis,
              action_items: patch.action_items === undefined ? current.action_items : patch.action_items,
              linked_thought_id:
                patch.linked_thought_id === undefined ? current.linked_thought_id : patch.linked_thought_id,
              updated_at: nowIso,
            }
            const next = [...list]
            next[idx] = updated
            writeLocal(user.id, next)
            return updated
          }
          throw new Error(error.message)
        }
        return normalizeRow(data)
      }

      const payload = {
        user_id: user.id,
        dream_date: input.dream_date,
        recorded_at: input.recorded_at ?? nowIso,
        title: cleanTitle,
        content: cleanContent,
        waking_emotion: input.waking_emotion,
        emotion_intensity: Math.max(1, Math.min(5, Math.round(input.emotion_intensity))),
        is_lucid: Boolean(input.is_lucid),
        has_multiple_awakenings: Boolean(input.has_multiple_awakenings),
        is_nightmare: Boolean(input.is_nightmare),
        is_recurring: Boolean(input.is_recurring),
        tags: cleanTags,
        ai_analysis: input.ai_analysis?.trim() || null,
        action_items: cleanActions,
        linked_thought_id: input.linked_thought_id ?? null,
      }

      const { data, error } = await client
        .from("dream_journal_entries")
        .insert(payload)
        .select("*")
        .single()

      if (error) {
        if (isMissingDreamTable(error.code)) {
          const row: DreamEntry = {
            id: createLocalId(),
            ...payload,
            created_at: nowIso,
            updated_at: nowIso,
          }
          writeLocal(user.id, [row, ...readLocal(user.id)])
          return row
        }
        throw new Error(error.message)
      }
      return normalizeRow(data)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.mental.dreams })
    },
  })
}

export function useDeleteDreamEntry() {
  const user = useSessionUser()
  const qc = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("dream_journal_entries").delete().eq("id", id)
      if (error) {
        if (isMissingDreamTable(error.code)) {
          writeLocal(
            user.id,
            readLocal(user.id).filter((r) => r.id !== id),
          )
          return
        }
        throw new Error(error.message)
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.mental.dreams })
    },
  })
}
