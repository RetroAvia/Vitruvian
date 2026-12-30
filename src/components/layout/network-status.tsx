"use client"

import { CloudOff, RefreshCw } from "lucide-react"
import { useEffect, useRef } from "react"
import { toast } from "sonner"

import { useOutboxSummary } from "@/core/offline/outbox-provider"
import { useOnline } from "@/lib/use-online"
import { cn } from "@/lib/utils"

import { useSessionUser } from "./session-user-context"

const WARM_HUB_URLS = ["/dashboard", "/training", "/nutrition", "/body", "/mind", "/coach"]

/**
 * Funzionamento offline:
 *  - registra il service worker (solo in produzione);
 *  - riscalda in background i 6 Hub principali ogni 12 ore;
 *  - mostra la barra offline e il badge di coda sync solo quando ci sono voci in sospeso o errori.
 */
export function NetworkStatus() {
  const user = useSessionUser()
  const online = useOnline()
  const wasOffline = useRef(false)
  const { pendingCount, failedCount, retryAll } = useOutboxSummary(user.id)

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()))
      return
    }
    let regRef: ServiceWorkerRegistration | null = null
    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          regRef = reg
          reg.update().catch(() => {})
          const warm = () => {
            try {
              const last = Number(localStorage.getItem("vitruvian-sw-warm") ?? 0)
              if (Date.now() - last < 12 * 3600_000) return
              localStorage.setItem("vitruvian-sw-warm", String(Date.now()))
            } catch {
              /* ignore */
            }
            reg.active?.postMessage({ type: "warm", urls: WARM_HUB_URLS })
          }
          if (reg.active) warm()
          else navigator.serviceWorker.ready.then(warm).catch(() => {})
        })
        .catch(() => {
          /* browser senza supporto o modalità privata */
        })
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") regRef?.update().catch(() => {})
    }
    document.addEventListener("visibilitychange", onVisible)
    if (document.readyState === "complete") {
      register()
      return () => document.removeEventListener("visibilitychange", onVisible)
    }
    window.addEventListener("load", register, { once: true })
    return () => {
      window.removeEventListener("load", register)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [])

  useEffect(() => {
    if (!online) wasOffline.current = true
    else if (wasOffline.current) {
      wasOffline.current = false
      toast.success("Di nuovo online", { description: "Sincronizzo i dati salvati sul dispositivo." })
    }
  }, [online])

  const showQueueBadge = pendingCount > 0 || failedCount > 0

  return (
    <>
      {!online && (
        <div
          role="status"
          className="no-print fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 bg-bia/95 px-3 pb-1.5 pt-[calc(env(safe-area-inset-top)+0.375rem)] text-xs font-medium text-background"
        >
          <CloudOff className="size-3.5" />
          Offline · tutto viene salvato sul dispositivo
        </div>
      )}

      {showQueueBadge && (
        <button
          type="button"
          onClick={() => void retryAll()}
          className={cn(
            "no-print spatial-pill fixed right-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring lg:right-5 lg:bottom-5",
            failedCount > 0 ? "border-danger/45 text-danger" : "border-primary/40 text-foreground",
          )}
        >
          <RefreshCw className="size-3.5" />
          <span>
            {failedCount > 0
              ? `${failedCount} errori sync · Riprova`
              : `${pendingCount} in coda sync`}
          </span>
        </button>
      )}
    </>
  )
}
