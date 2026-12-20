"use client"

/**
 * Cache locale della sessione (avvio istantaneo).
 * Salva in localStorage lo stato delle query riuscite, legato all'utente e
 * valido 7 giorni (serve anche ad aprire l'app offline, es. in palestra); al riavvio i dati compaiono subito mentre arrivano quelli
 * aggiornati dal server. Cancellata al logout e alla disconnessione automatica.
 */
import { dehydrate, hydrate, type QueryClient } from "@tanstack/react-query"

import { clearTrainingStorage } from "@/features/training/session/storage"
import { DEFAULT_UI_STATE, useUiStore } from "@/stores/ui-store"

const KEY = "vitruvian-cache-v1"
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const USER_SCOPED_PREFIXES = [
  "vitruvian-report-questions",
  "vitruvian-coach",
  "vitruvian-celebrated",
  "vitruvian-push",
  "vitruvian-last-activity",
  "vitruvian-diet-pdf-options",
  "vitruvian-deload-snooze-until",
]

interface Stored {
  userId: string
  savedAt: number
  state: ReturnType<typeof dehydrate>
}

export function restoreCache(qc: QueryClient, userId: string) {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return
    const s = JSON.parse(raw) as Stored
    if (s.userId !== userId || Date.now() - s.savedAt > MAX_AGE_MS) {
      localStorage.removeItem(KEY)
      return
    }
    hydrate(qc, s.state)
  } catch {
    /* cache corrotta o storage non disponibile: si ignora */
  }
}

export function saveCache(qc: QueryClient, userId: string) {
  try {
    const state = dehydrate(qc, {
      shouldDehydrateQuery: (q) =>
        q.state.status === "success" && !(q.queryKey[0] === "photos" && q.queryKey[1] === "urls"),
    })
    localStorage.setItem(KEY, JSON.stringify({ userId, savedAt: Date.now(), state } satisfies Stored))
  } catch {
    /* quota piena o storage bloccato: nessun problema, si lavora solo online */
  }
}

/** Rimuove solo la cache offline delle pagine/query senza toccare timer o sessioni in corso (es. toggle Avvio istantaneo). */
export function clearOfflineCacheOnly() {
  try {
    localStorage.removeItem(KEY)
    localStorage.removeItem("vitruvian-sw-warm")
    navigator.serviceWorker?.controller?.postMessage({ type: "clear" })
    void caches?.keys().then((names) => Promise.all(names.filter((n) => n.startsWith("vt-pages-")).map((n) => caches.delete(n))))
  } catch {
    /* ignore */
  }
}

/** Rimuove TUTTI i dati sanitari e preferenze personali dal dispositivo (logout, uscita automatica, cambio account). */
export function clearLocalData(qc?: QueryClient) {
  try {
    localStorage.removeItem(KEY)
    localStorage.removeItem("vitruvian-sw-warm")
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i)
      if (k && USER_SCOPED_PREFIXES.some((p) => k.startsWith(p))) {
        localStorage.removeItem(k)
      }
    }
    clearTrainingStorage()
    // Ripristina le preferenze UI condivise per isolare account su dispositivi condivisi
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
  // copie delle pagine salvate dal service worker (funzionamento offline)
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "clear" })
    navigator.serviceWorker?.controller?.postMessage({ type: "rest-clear" })
    void caches?.keys().then((names) => Promise.all(names.filter((n) => n.startsWith("vt-pages-")).map((n) => caches.delete(n))))
  } catch {
    /* ignore */
  }
}
