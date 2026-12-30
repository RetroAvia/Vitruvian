"use client"

/**
 * Store user-scoped per le scorte degli integratori con sincronizzazione cloud
 * su `public.supplements` (`servings_remaining`, `servings_per_pack`) e cache
 * locale istantanea (zero-downtime & offline-safe).
 * Cancellato automaticamente da clearLocalData() al logout.
 */
import { useCallback, useEffect, useState } from "react"

import { createClient } from "@/lib/supabase/client"

import { applyStockDelta, type SupplementStockEntry, type SupplementStockMap } from "../engine/stock"

const STOCK_PREFIX = "vitruvian-sup-stock:"
const STOCK_EVENT = "vitruvian-sup-stock-changed"
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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

function pushStockRemote(supplementId: string, servingsRemaining: number | null, servingsPerPack: number | null) {
  if (!UUID_RE.test(supplementId)) return
  void Promise.resolve(
    createClient()
      .from("supplements")
      .update({
        servings_remaining: servingsRemaining,
        servings_per_pack: servingsPerPack,
      })
      .eq("id", supplementId),
  ).catch(() => {
    /* offline o colonna mancante: resta salvato in locale */
  })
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

    void Promise.resolve(
      createClient()
        .from("supplements")
        .select("id, servings_remaining, servings_per_pack, updated_at")
        .not("servings_remaining", "is", null),
    )
      .then(({ data, error }) => {
        if (!active || error || !data || data.length === 0) return
        const local = readSupplementStock(userId)
        const merged: SupplementStockMap = { ...local }
        let changed = false
        for (const row of data) {
          if (row.servings_remaining === null || row.servings_remaining === undefined) continue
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
      pushStockRemote(supplementId, entry.servingsRemaining, entry.servingsPerPack ?? null)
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
      pushStockRemote(supplementId, entry.servingsRemaining, entry.servingsPerPack ?? null)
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
      pushStockRemote(supplementId, null, null)
    },
    [userId],
  )

  return { stockMap, setServings, adjustServings, removeStock }
}
