import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { __resetIdbForTests } from "../idb"
import {
  clearOutboxHandlers,
  computeBackoffMs,
  discardOutboxEntry,
  enqueueOutboxMutation,
  flushOutbox,
  listOutbox,
  registerOutboxHandler,
  retryOutboxEntry,
} from "../outbox"

describe("universal outbox", () => {
  beforeEach(() => {
    __resetIdbForTests()
    clearOutboxHandlers()
    vi.stubGlobal("window", { dispatchEvent: vi.fn() })
  })

  afterEach(() => {
    __resetIdbForTests()
    clearOutboxHandlers()
    vi.unstubAllGlobals()
  })

  it("accoda in modo idempotente e isola gli utenti", async () => {
    await enqueueOutboxMutation({
      id: "mut-1",
      userId: "u1",
      domain: "meal",
      action: "toggle",
      payload: { done: false },
      createdAt: 100,
    })
    await enqueueOutboxMutation({
      id: "mut-1",
      userId: "u1",
      domain: "meal",
      action: "toggle",
      payload: { done: true },
      createdAt: 101,
    })
    await enqueueOutboxMutation({
      id: "mut-2",
      userId: "u2",
      domain: "supplement",
      action: "take",
      payload: { id: "creatine" },
      createdAt: 102,
    })

    const u1 = await listOutbox("u1")
    const u2 = await listOutbox("u2")
    expect(u1).toHaveLength(1)
    expect(u1[0]?.payload).toEqual({ done: true })
    expect(u2).toHaveLength(1)
    expect(u2[0]?.domain).toBe("supplement")
  })

  it("esegue il flush in ordine FIFO e gestisce backoff di rete ed errori server", async () => {
    const order: string[] = []
    registerOutboxHandler("hydration", "log", async (entry) => {
      order.push(entry.id)
    })
    registerOutboxHandler("mental", "save", async () => {
      throw new Error("Validation failed: mood out of range")
    })
    registerOutboxHandler("skincare", "tick", async () => {
      throw new Error("Failed to fetch")
    })

    await enqueueOutboxMutation({ id: "h1", userId: "u1", domain: "hydration", action: "log", payload: { ml: 300 }, createdAt: 10 })
    await enqueueOutboxMutation({ id: "m1", userId: "u1", domain: "mental", action: "save", payload: { mood: 99 }, createdAt: 20 })
    await enqueueOutboxMutation({ id: "s1", userId: "u1", domain: "skincare", action: "tick", payload: { step: "spf" }, createdAt: 30 })

    const res = await flushOutbox("u1", 1_000)
    expect(order).toEqual(["h1"])
    expect(res.synced).toBe(1)
    expect(res.failed).toBe(1)
    expect(res.pending).toBe(1)
    expect(res.invalidatedDomains).toEqual(["hydration"])

    const remaining = await listOutbox("u1")
    expect(remaining.find((e) => e.id === "m1")?.status).toBe("failed")
    const netEntry = remaining.find((e) => e.id === "s1")
    expect(netEntry?.status).toBe("pending")
    expect(netEntry?.nextRetryAt).toBe(1_000 + computeBackoffMs(1))

    // Retry manuale e discard
    await retryOutboxEntry("u1", "m1")
    expect((await listOutbox("u1")).find((e) => e.id === "m1")?.status).toBe("pending")

    await discardOutboxEntry("u1", "m1")
    expect((await listOutbox("u1")).find((e) => e.id === "m1")).toBeUndefined()
  })

  it("limita il backoff esponenziale a 5 minuti", () => {
    expect(computeBackoffMs(1)).toBe(15_000)
    expect(computeBackoffMs(2)).toBe(30_000)
    expect(computeBackoffMs(10)).toBe(300_000)
  })
})
