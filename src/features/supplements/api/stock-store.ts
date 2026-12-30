"use client"

/**
 * Store user-scoped per le scorte degli integratori con sincronizzazione cloud
 * su `public.supplements` (`servings_remaining`, `servings_per_pack`) e cache
 * locale istantanea (zero-downtime & offline-safe).
 * Cancellato automaticamente da clearLocalData() al logout.
 */
import { useCallback, useEffect, useState } from "react"

import { listOutbox } from "@/core/offline/outbox"
import { supplementStockOutboxId, syncSupplementStockRemote } from "@/core/offline/v2-sync-handlers"
import { createClient } from "@/lib/supabase/client"

import { applyStockDelta, type SupplementStockEntry, type SupplementStockMap } from "../engine/stock"

const STOCK_PREFIX = "vitruvian-sup-stock:"
const STOCK_EVENT = "vitruvian-sup-stock-changed"

function storageKey(userId: string) {
  return `${STOCK_PREFIX}${userId}`
}

export function readSupplementStock(userId: string): SupplementStockMap {
  if (typeof window === "undefined" || !userId) return {}
  try {
    const raw = localStorage.getItem(storageKey(userId))
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object") return {}
    return parsed as SupplementStockMap
  } catch {
    return {}
  }
}

export function writeSupplementStock(userId: string, map: SupplementStockMap) {
  if (typeof window === "undefined" || !userId) return
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(map))
    window.dispatchEvent(new CustomEvent(STOCK_EVENT, { detail: { userId } }))
  } catch {
    /* ignore */
  }
}

export function useSupplementStock(userId: string) {
  const [stockMap, setStockMap] = useState<SupplementStockMap>(() => readSupplementStock(userId))

  useEffect(() => {
    setStockMap(readSupplementStock(userId))
    if (!userId) return

    let active = true
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<{ userId?: string }>).detail
      if (!detail?.userId || detail.userId === userId) {
        setStockMap(readSupplementStock(userId))
      }
    }
    window.addEventListener(STOCK_EVENT, onChange)
    window.addEventListener("storage", onChange)

    void Promise.all([
      Promise.resolve(
        createClient()
          .from("supplements")
          .select("id, servings_remaining, servings_per_pack, updated_at")
          .not("servings_remaining", "is", null),
      ),
      listOutbox(userId),
    ])
      .then(([{ data, error }, outbox]) => {
        if (!active || error || !data || data.length === 0) return
        const queuedIds = new Set(outbox.map((item) => item.id))
        const local = readSupplementStock(userId)
        const merged: SupplementStockMap = { ...local }
        let changed = false
        for (const row of data) {
          if (row.servings_remaining === null || row.servings_remaining === undefined) continue
          if (queuedIds.has(supplementStockOutboxId(row.id))) continue
          const nextEntry: SupplementStockEntry = {
            servingsRemaining: Number(row.servings_remaining),
            servingsPerPack: row.servings_per_pack !== null && row.servings_per_pack !== undefined ? Number(row.servings_per_pack) : null,
            updatedAt: row.updated_at,
          }
          const prev = local[row.id]
          if (
            !prev ||
            prev.servingsRemaining !== nextEntry.servingsRemaining ||
            prev.servingsPerPack !== nextEntry.servingsPerPack
          ) {
            merged[row.id] = nextEntry
            changed = true
          }
        }
        if (changed) {
          writeSupplementStock(userId, merged)
          setStockMap(merged)
        }
      })
      .catch(() => {
        /* offline: usa cache locale */
      })

    return () => {
      active = false
      window.removeEventListener(STOCK_EVENT, onChange)
      window.removeEventListener("storage", onChange)
    }
  }, [userId])

  const setServings = useCallback(
    (supplementId: string, servingsRemaining: number, servingsPerPack?: number | null) => {
      const current = readSupplementStock(userId)
      const prev = current[supplementId]
      const entry: SupplementStockEntry = {
        servingsRemaining: Math.max(0, Math.round(servingsRemaining * 10) / 10),
        servingsPerPack: servingsPerPack !== undefined ? servingsPerPack : (prev?.servingsPerPack ?? null),
        updatedAt: new Date().toISOString(),
      }
      const next = { ...current, [supplementId]: entry }
      writeSupplementStock(userId, next)
      setStockMap(next)
      void syncSupplementStockRemote(userId, {
        supplementId,
        servingsRemaining: entry.servingsRemaining,
        servingsPerPack: entry.servingsPerPack ?? null,
      })
    },
    [userId],
  )

  const adjustServings = useCallback(
    (supplementId: string, delta: number) => {
      const current = readSupplementStock(userId)
      if (!current[supplementId] && delta < 0) return
      const entry = applyStockDelta(current[supplementId], delta)
      const next = { ...current, [supplementId]: entry }
      writeSupplementStock(userId, next)
      setStockMap(next)
      void syncSupplementStockRemote(userId, {
        supplementId,
        servingsRemaining: entry.servingsRemaining,
        servingsPerPack: entry.servingsPerPack ?? null,
      })
    },
    [userId],
  )

  const removeStock = useCallback(
    (supplementId: string) => {
      const current = readSupplementStock(userId)
      if (!(supplementId in current)) return
      const next = { ...current }
      delete next[supplementId]
      writeSupplementStock(userId, next)
      setStockMap(next)
      void syncSupplementStockRemote(userId, {
        supplementId,
        servingsRemaining: null,
        servingsPerPack: null,
      })
    },
    [userId],
  )

  return { stockMap, setServings, adjustServings, removeStock }
}
