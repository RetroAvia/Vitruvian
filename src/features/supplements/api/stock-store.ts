"use client"

/**
 * Store locale user-scoped per le scorte degli integratori.
 * Zero-downtime: funziona subito anche prima di applicare la migrazione SQL
 * 20261230000003_supplement_stock.sql su Supabase.
 * Cancellato automaticamente da clearLocalData() al logout.
 */
import { useCallback, useEffect, useState } from "react"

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
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<{ userId?: string }>).detail
      if (!detail?.userId || detail.userId === userId) {
        setStockMap(readSupplementStock(userId))
      }
    }
    window.addEventListener(STOCK_EVENT, onChange)
    window.addEventListener("storage", onChange)
    return () => {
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
    },
    [userId],
  )

  const adjustServings = useCallback(
    (supplementId: string, delta: number) => {
      const current = readSupplementStock(userId)
      if (!current[supplementId] && delta < 0) return
      const next = { ...current, [supplementId]: applyStockDelta(current[supplementId], delta) }
      writeSupplementStock(userId, next)
      setStockMap(next)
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
    },
    [userId],
  )

  return { stockMap, setServings, adjustServings, removeStock }
}
