"use client"

import { onlineManager, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { queryKeys } from "@/lib/query-keys"

import {
  discardOutboxEntry,
  flushOutbox,
  listOutbox,
  OUTBOX_CHANGED_EVENT,
  retryAllOutbox,
  retryOutboxEntry,
  type OutboxDomain,
  type OutboxEntry,
} from "./outbox"
import { registerV2OutboxHandlers } from "./v2-sync-handlers"

export const OUTBOX_MANUAL_FLUSH_EVENT = "vitruvian:universal-outbox-flush"

export function triggerOutboxFlush() {
  try {
    window.dispatchEvent(new Event(OUTBOX_MANUAL_FLUSH_EVENT))
  } catch {
    /* SSR */
  }
}

function invalidateDomains(qc: ReturnType<typeof useQueryClient>, domains: OutboxDomain[]) {
  for (const domain of domains) {
    switch (domain) {
      case "workout":
        void qc.invalidateQueries({ queryKey: queryKeys.training.workouts })
        void qc.invalidateQueries({ queryKey: queryKeys.training.recent })
        break
      case "meal":
      case "hydration":
        void qc.invalidateQueries({ queryKey: queryKeys.diet.allLogs })
        break
      case "supplement":
        void qc.invalidateQueries({ queryKey: queryKeys.supplements.all })
        break
      case "skincare":
        void qc.invalidateQueries({ queryKey: queryKeys.skincare.logs })
        break
      case "mental":
        void qc.invalidateQueries({ queryKey: queryKeys.mental.logs })
        void qc.invalidateQueries({ queryKey: queryKeys.mental.sessions })
        break
      case "checkin":
        void qc.invalidateQueries({ queryKey: queryKeys.checkin.all })
        break
    }
  }
}

/**
 * Motore di sincronizzazione dell'outbox universale IndexedDB.
 * Esegue il flush all'avvio, al ritorno della rete e al ritorno in primo piano.
 */
export function UniversalOutboxProvider({ userId }: { userId: string }) {
  const qc = useQueryClient()
  const running = useRef(false)

  useEffect(() => {
    registerV2OutboxHandlers()
    let timer: ReturnType<typeof setTimeout> | undefined

    async function runFlush() {
      if (running.current || (typeof navigator !== "undefined" && navigator.onLine === false)) return
      running.current = true
      try {
        const res = await flushOutbox(userId)
        if (res.synced > 0) {
          invalidateDomains(qc, res.invalidatedDomains)
          toast.success(res.synced === 1 ? "1 modifica offline sincronizzata" : `${res.synced} modifiche offline sincronizzate`)
        }
        if (res.failed > 0) {
          toast.error(
            res.failed === 1 ? "1 modifica offline non accettata" : `${res.failed} modifiche offline non accettate`,
            { description: "Apri il badge di sincronizzazione per riprovare o rimuoverla." },
          )
        }
        if (res.pending > 0) {
          clearTimeout(timer)
          timer = setTimeout(() => void runFlush(), 30_000)
        }
      } finally {
        running.current = false
      }
    }

    void runFlush()
    const onVisible = () => {
      if (document.visibilityState === "visible") void runFlush()
    }
    const unsub = onlineManager.subscribe((online) => {
      if (online) void runFlush()
    })
    window.addEventListener("online", runFlush)
    window.addEventListener(OUTBOX_MANUAL_FLUSH_EVENT, runFlush)
    document.addEventListener("visibilitychange", onVisible)

    return () => {
      clearTimeout(timer)
      unsub()
      window.removeEventListener("online", runFlush)
      window.removeEventListener(OUTBOX_MANUAL_FLUSH_EVENT, runFlush)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [userId, qc])

  return null
}

/** Stato live della coda offline universale per l'utente corrente. */
export function useOutboxSummary(userId: string) {
  const [items, setItems] = useState<OutboxEntry[]>([])

  const refresh = useCallback(async () => {
    const list = await listOutbox(userId)
    setItems(list)
  }, [userId])

  useEffect(() => {
    void refresh()
    const onChange = () => void refresh()
    window.addEventListener(OUTBOX_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(OUTBOX_CHANGED_EVENT, onChange)
  }, [refresh])

  const retryOne = useCallback(
    async (id: string) => {
      await retryOutboxEntry(userId, id)
      triggerOutboxFlush()
    },
    [userId],
  )

  const retryAll = useCallback(async () => {
    await retryAllOutbox(userId)
    triggerOutboxFlush()
  }, [userId])

  const discard = useCallback(
    async (id: string) => {
      await discardOutboxEntry(userId, id)
    },
    [userId],
  )

  const pendingCount = items.filter((i) => i.status === "pending").length
  const failedCount = items.filter((i) => i.status === "failed").length

  return {
    items,
    pendingCount,
    failedCount,
    retryOne,
    retryAll,
    discard,
  }
}
