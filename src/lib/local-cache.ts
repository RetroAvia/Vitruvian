"use client"

/**
 * Cache locale della sessione (Local-First Light · IndexedDB asincrono).
 * Salva in IndexedDB lo stato delle query riuscite, legato all'utente e
 * valido 7 giorni (avvio istantaneo e apertura offline in palestra).
 * Migra automaticamente ed elimina eventuali vecchie copie in localStorage.
 * Cancellata integralmente al logout e alla disconnessione automatica.
 */
import { dehydrate, hydrate, type QueryClient } from "@tanstack/react-query"

import { idbClearAllStores, idbDelete, idbGet, idbSet } from "@/core/offline/idb"
import { OUTBOX_CHANGED_EVENT } from "@/core/offline/outbox"
import { clearTrainingStorage } from "@/features/training/session/storage"
import { DEFAULT_UI_STATE, useUiStore } from "@/stores/ui-store"

const LEGACY_LS_KEY = "vitruvian-cache-v1"
const IDB_CACHE_KEY = "query-cache"
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const USER_SCOPED_PREFIXES = [
  "vitruvian-report-questions",
  "vitruvian-coach",
  "vitruvian-celebrated",
  "vitruvian-push",
  "vitruvian-last-activity",
  "vitruvian-diet-pdf-options",
  "vitruvian-deload-snooze-until",
  "vitruvian-mind-guide-dismissed",
  "vitruvian-sup-stock",
  "vitruvian-sup-training-day",
  "vitruvian-nutrition-saved",
  "vitruvian-nutrition-custom-foods",
  "vitruvian-nutrition-hydration",
  "vitruvian:mesocycles",
  "vitruvian:custom-exercises",
  "vitruvian:exercise-cues",
]

interface Stored {
  userId: string
  savedAt: number
  state: ReturnType<typeof dehydrate>
}

function isValidStored(s: Stored | null | undefined, userId: string): s is Stored {
  if (!s || typeof s !== "object") return false
  return s.userId === userId && typeof s.savedAt === "number" && Date.now() - s.savedAt <= MAX_AGE_MS
}

export async function restoreCache(qc: QueryClient, userId: string): Promise<boolean> {
  try {
    let stored = await idbGet<Stored>("kv", IDB_CACHE_KEY)

    // Migrazione one-shot da localStorage sincrono legacy → IndexedDB asincrono
    if (!stored && typeof localStorage !== "undefined") {
      const legacyRaw = localStorage.getItem(LEGACY_LS_KEY)
      if (legacyRaw) {
        try {
          const parsed = JSON.parse(legacyRaw) as Stored
          localStorage.removeItem(LEGACY_LS_KEY)
          if (isValidStored(parsed, userId)) {
            stored = parsed
            await idbSet("kv", IDB_CACHE_KEY, parsed)
          }
        } catch {
          localStorage.removeItem(LEGACY_LS_KEY)
        }
      }
    }

    if (!stored) return false
    if (!isValidStored(stored, userId)) {
      await idbDelete("kv", IDB_CACHE_KEY)
      return false
    }

    hydrate(qc, stored.state)
    return true
  } catch {
    return false
  }
}

export async function saveCache(qc: QueryClient, userId: string): Promise<void> {
  try {
    const state = dehydrate(qc, {
      shouldDehydrateQuery: (q) =>
        q.state.status === "success" && !(q.queryKey[0] === "photos" && q.queryKey[1] === "urls"),
    })
    await idbSet<Stored>("kv", IDB_CACHE_KEY, { userId, savedAt: Date.now(), state })
    try {
      localStorage.removeItem(LEGACY_LS_KEY)
    } catch {
      /* ignore */
    }
  } catch {
    /* storage bloccato: si continua online */
  }
}

/** Rimuove solo la cache offline delle pagine/query senza toccare timer o outbox. */
export async function clearOfflineCacheOnly(): Promise<void> {
  try {
    await idbDelete("kv", IDB_CACHE_KEY)
    localStorage.removeItem(LEGACY_LS_KEY)
    localStorage.removeItem("vitruvian-sw-warm")
    navigator.serviceWorker?.controller?.postMessage({ type: "clear" })
    void caches?.keys().then((names) => Promise.all(names.filter((n) => n.startsWith("vt-pages-")).map((n) => caches.delete(n))))
  } catch {
    /* ignore */
  }
}

/** Rimuove TUTTI i dati sanitari, outbox e preferenze personali dal dispositivo (logout / cambio account). */
export function clearLocalData(qc?: QueryClient): Promise<void> {
  try {
    localStorage.removeItem(LEGACY_LS_KEY)
    localStorage.removeItem("vitruvian-sw-warm")
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i)
      if (k && USER_SCOPED_PREFIXES.some((p) => k.startsWith(p))) {
        localStorage.removeItem(k)
      }
    }
    clearTrainingStorage()
    localStorage.removeItem("vitruvian-ui")
    useUiStore.setState({
      ...DEFAULT_UI_STATE,
      checkupColumns: [...DEFAULT_UI_STATE.checkupColumns],
      availablePlates: [...DEFAULT_UI_STATE.availablePlates],
      dismissedAdvice: {},
    })
  } catch {
    /* ignore */
  }
  qc?.clear()
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "clear" })
    navigator.serviceWorker?.controller?.postMessage({ type: "rest-clear" })
    void caches?.keys().then((names) => Promise.all(names.filter((n) => n.startsWith("vt-pages-")).map((n) => caches.delete(n))))
  } catch {
    /* ignore */
  }
  return idbClearAllStores()
    .catch(() => {})
    .finally(() => {
      try {
        window.dispatchEvent(new Event(OUTBOX_CHANGED_EVENT))
      } catch {
        /* SSR */
      }
    })
}
