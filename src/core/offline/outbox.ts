/**
 * Universal Idempotent Outbox (Local-First Light · IndexedDB).
 * Coda mutazioni multi-dominio persistente, isolata per userId, con backoff
 * esponenziale per errori di rete e stato esplicito `failed` per rifiuti server.
 */
import { isNetworkError, newId } from "@/features/training/session/storage"

import { idbDelete, idbGet, idbGetAll, idbSet } from "./idb"

export type OutboxDomain = "workout" | "meal" | "hydration" | "supplement" | "skincare" | "mental" | "checkin"

export interface OutboxEntry<T = unknown> {
  id: string
  userId: string
  domain: OutboxDomain
  action: string
  label?: string
  payload: T
  createdAt: number
  attempts: number
  nextRetryAt: number
  status: "pending" | "failed"
  lastError?: string
}

export type OutboxHandler<T = unknown> = (entry: OutboxEntry<T>) => Promise<void>

export const OUTBOX_CHANGED_EVENT = "vitruvian:universal-outbox"

const handlers = new Map<string, OutboxHandler>()

function handlerKey(domain: OutboxDomain, action: string) {
  return `${domain}:${action}`
}

function emitOutboxChanged() {
  try {
    window.dispatchEvent(new Event(OUTBOX_CHANGED_EVENT))
  } catch {
    /* SSR */
  }
}

export function registerOutboxHandler<T = unknown>(
  domain: OutboxDomain,
  action: string,
  handler: OutboxHandler<T>,
): void {
  handlers.set(handlerKey(domain, action), handler as OutboxHandler)
}

export function clearOutboxHandlers(): void {
  handlers.clear()
}

/** Backoff esponenziale: 15s, 30s, 60s, 120s, 240s, max 5 min. */
export function computeBackoffMs(attempts: number): number {
  return Math.min(300_000, 15_000 * 2 ** Math.max(0, attempts - 1))
}

export async function enqueueOutboxMutation<T>(input: {
  id?: string
  userId: string
  domain: OutboxDomain
  action: string
  label?: string
  payload: T
  createdAt?: number
  status?: "pending" | "failed"
  lastError?: string
}): Promise<OutboxEntry<T>> {
  const id = input.id ?? newId()
  const entry: OutboxEntry<T> = {
    id,
    userId: input.userId,
    domain: input.domain,
    action: input.action,
    label: input.label,
    payload: input.payload,
    createdAt: input.createdAt ?? Date.now(),
    attempts: 0,
    nextRetryAt: 0,
    status: input.status ?? "pending",
    lastError: input.lastError,
  }
  // Idempotenza: stesso id sostituisce la voce esistente senza creare duplicati
  await idbSet("outbox", id, entry)
  emitOutboxChanged()
  return entry
}

export async function listOutbox(userId: string): Promise<OutboxEntry[]> {
  const all = await idbGetAll<OutboxEntry>("outbox")
  return all
    .filter((entry) => entry && entry.userId === userId)
    .toSorted((a, b) => a.createdAt - b.createdAt)
}

export async function retryOutboxEntry(userId: string, id: string): Promise<void> {
  const entry = await idbGet<OutboxEntry>("outbox", id)
  if (!entry || entry.userId !== userId) return
  await idbSet("outbox", id, { ...entry, status: "pending", nextRetryAt: 0, lastError: undefined })
  emitOutboxChanged()
}

export async function retryAllOutbox(userId: string): Promise<void> {
  const entries = await listOutbox(userId)
  await Promise.all(
    entries.map((entry) =>
      idbSet("outbox", entry.id, { ...entry, status: "pending", nextRetryAt: 0, lastError: undefined }),
    ),
  )
  emitOutboxChanged()
}

export async function discardOutboxEntry(userId: string, id: string): Promise<void> {
  const entry = await idbGet<OutboxEntry>("outbox", id)
  if (!entry || entry.userId !== userId) return
  await idbDelete("outbox", id)
  emitOutboxChanged()
}

export interface FlushOutboxResult {
  synced: number
  failed: number
  pending: number
  invalidatedDomains: OutboxDomain[]
}

export async function flushOutbox(userId: string, now = Date.now()): Promise<FlushOutboxResult> {
  const entries = await listOutbox(userId)
  const due = entries.filter((e) => e.status === "pending" && e.nextRetryAt <= now)
  let synced = 0
  let failed = 0
  let pending = 0
  const invalidated = new Set<OutboxDomain>()

  for (const entry of due) {
    const handler = handlers.get(handlerKey(entry.domain, entry.action))
    if (!handler) {
      pending++
      continue
    }
    try {
      await handler(entry)
      await idbDelete("outbox", entry.id)
      synced++
      invalidated.add(entry.domain)
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      if (isNetworkError(error)) {
        const attempts = entry.attempts + 1
        await idbSet("outbox", entry.id, {
          ...entry,
          attempts,
          status: "pending",
          nextRetryAt: now + computeBackoffMs(attempts),
          lastError: msg,
        } satisfies OutboxEntry)
        pending++
        break
      }
      await idbSet("outbox", entry.id, {
        ...entry,
        attempts: entry.attempts + 1,
        status: "failed",
        lastError: msg,
      } satisfies OutboxEntry)
      failed++
    }
  }

  if (synced > 0 || failed > 0 || pending > 0) emitOutboxChanged()

  return {
    synced,
    failed,
    pending,
    invalidatedDomains: [...invalidated],
  }
}
