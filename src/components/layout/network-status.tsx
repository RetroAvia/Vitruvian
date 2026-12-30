"use client"

import { AlertTriangle, CloudOff, CloudUpload, RefreshCw, Trash2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { OutboxDomain } from "@/core/offline/outbox"
import { useOutboxSummary } from "@/core/offline/outbox-provider"
import { useOnline } from "@/lib/use-online"
import { cn } from "@/lib/utils"

import { useSessionUser } from "./session-user-context"

const WARM_HUB_URLS = ["/dashboard", "/training", "/nutrition", "/body", "/mind", "/coach"]

const DOMAIN_LABELS: Record<OutboxDomain, string> = {
  workout: "Allenamento",
  meal: "Nutrizione",
  hydration: "Idratazione",
  supplement: "Integratori",
  skincare: "Skincare",
  mental: "Mente",
  checkin: "Check-in",
}

function formatQueuedTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat("it-IT", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(timestamp))
  } catch {
    return ""
  }
}

/**
 * Funzionamento offline:
 *  - registra il service worker (solo in produzione);
 *  - riscalda in background i 6 Hub principali ogni 12 ore;
 *  - mostra la barra offline e la pillola/dialog "Sincronizzazione in sospeso" solo quando ci sono voci in coda o errori.
 */
export function NetworkStatus() {
  const user = useSessionUser()
  const online = useOnline()
  const wasOffline = useRef(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const { items, pendingCount, failedCount, retryOne, retryAll, discard } = useOutboxSummary(user.id)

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

  useEffect(() => {
    if (dialogOpen && items.length === 0) {
      setDialogOpen(false)
    }
  }, [dialogOpen, items.length])

  const totalCount = pendingCount + failedCount
  const showQueueBadge = totalCount > 0

  const statusAnnouncement =
    failedCount > 0
      ? `${failedCount} ${failedCount === 1 ? "modifica non sincronizzata" : "modifiche non sincronizzate"}`
      : pendingCount > 0
        ? `${pendingCount} ${pendingCount === 1 ? "modifica in attesa di sincronizzazione" : "modifiche in attesa di sincronizzazione"}`
        : ""

  return (
    <>
      {!online && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 bg-bia/95 px-3 pb-1.5 pt-[calc(env(safe-area-inset-top)+0.375rem)] text-xs font-medium text-background"
        >
          <CloudOff aria-hidden="true" className="size-3.5 shrink-0" />
          <span>Offline · tutto viene salvato sul dispositivo</span>
        </div>
      )}

      <div className="sr-only" role="status" aria-live="polite">
        {statusAnnouncement}
      </div>

      {showQueueBadge && (
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={dialogOpen}
          className={cn(
            "no-print spatial-pill fixed right-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 inline-flex min-h-9 max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium outline-none transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:right-5 lg:bottom-5",
            failedCount > 0 ? "border-danger/45 text-danger" : "border-primary/40 text-foreground",
          )}
        >
          {failedCount > 0 ? (
            <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0" />
          ) : (
            <CloudUpload aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
          )}
          <span className="truncate">
            {failedCount > 0
              ? `${failedCount} ${failedCount === 1 ? "errore sync" : "errori sync"}`
              : `Sync in sospeso (${pendingCount})`}
          </span>
        </button>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Sincronizzazione in sospeso</DialogTitle>
            <DialogDescription>
              Le modifiche effettuate offline sono al sicuro su questo dispositivo e vengono inviate automaticamente appena torna la connessione.
            </DialogDescription>
          </DialogHeader>

          {items.length > 0 && (
            <ul className="max-h-[45dvh] space-y-2 overflow-y-auto pr-1">
              {items.map((entry) => {
                const domainLabel = DOMAIN_LABELS[entry.domain] ?? entry.domain
                const itemLabel = entry.label?.trim() || `${domainLabel} (${entry.action})`
                const isFailed = entry.status === "failed"
                const queuedAt = formatQueuedTime(entry.createdAt)

                return (
                  <li
                    key={entry.id}
                    className={cn(
                      "rounded-xl border p-3 text-sm",
                      isFailed ? "border-danger/35 bg-danger/5" : "border-border bg-card/60",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded-md border border-border bg-background/60 px-1.5 py-0.5 font-medium text-muted-foreground">
                            {domainLabel}
                          </span>
                          <span
                            className={cn(
                              "rounded-md px-1.5 py-0.5 font-medium",
                              isFailed ? "bg-danger/15 text-danger" : "bg-primary/15 text-primary",
                            )}
                          >
                            {isFailed ? "Errore" : "In attesa"}
                          </span>
                          {queuedAt && (
                            <span className="tabular-nums text-muted-foreground">{queuedAt}</span>
                          )}
                        </div>
                        <p className="break-words font-medium text-foreground">{itemLabel}</p>
                        {isFailed && entry.lastError && (
                          <p className="break-words text-xs text-danger/90">{entry.lastError}</p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={`Riprova ${itemLabel}`}
                          onClick={() => {
                            if (!online) {
                              toast.info("Sei ancora offline", {
                                description: "La modifica verrà inviata appena torna la connessione.",
                              })
                              return
                            }
                            void retryOne(entry.id)
                          }}
                        >
                          <RefreshCw aria-hidden="true" className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Scarta ${itemLabel}`}
                          className="size-8 text-muted-foreground hover:text-danger"
                          onClick={() => void discard(entry.id)}
                        >
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              Chiudi
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!online) {
                  toast.info("Sei ancora offline", {
                    description: "La coda verrà sincronizzata automaticamente appena torna la rete.",
                  })
                  return
                }
                void retryAll()
              }}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Sincronizza ora
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
