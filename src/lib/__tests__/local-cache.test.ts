import { QueryClient } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { __resetIdbForTests } from "@/core/offline/idb"

function createStorageMock() {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    key(index: number) {
      return [...store.keys()][index] ?? null
    },
    getItem(key: string) {
      return store.get(key) ?? null
    },
    setItem(key: string, value: string) {
      store.set(key, value)
    },
    removeItem(key: string) {
      store.delete(key)
    },
    clear() {
      store.clear()
    },
  }
}

describe("local-cache (IndexedDB async)", () => {
  let storage: ReturnType<typeof createStorageMock>
  let postMessageMock: ReturnType<typeof vi.fn>
  let cacheDeleteMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    __resetIdbForTests()
    storage = createStorageMock()
    postMessageMock = vi.fn()
    cacheDeleteMock = vi.fn().mockResolvedValue(true)

    vi.stubGlobal("localStorage", storage)
    vi.stubGlobal("window", { dispatchEvent: vi.fn() })
    vi.stubGlobal("navigator", {
      serviceWorker: { controller: { postMessage: postMessageMock } },
    })
    vi.stubGlobal("caches", {
      keys: vi.fn().mockResolvedValue(["vt-pages-v10", "vt-static-v10"]),
      delete: cacheDeleteMock,
    })
  })

  afterEach(() => {
    __resetIdbForTests()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it("salva e ripristina la cache solo per lo stesso utente ed esclude photos/urls", async () => {
    const { restoreCache, saveCache } = await import("../local-cache")
    const qc = new QueryClient()
    qc.setQueryData(["profile", "u1"], { name: "Mario" })
    qc.setQueryData(["photos", "urls"], ["https://signed.url"])

    await saveCache(qc, "u1")

    const qcOther = new QueryClient()
    expect(await restoreCache(qcOther, "u2")).toBe(false)
    expect(qcOther.getQueryData(["profile", "u1"])).toBeUndefined()

    await saveCache(qc, "u1")
    const qcSame = new QueryClient()
    expect(await restoreCache(qcSame, "u1")).toBe(true)
    expect(qcSame.getQueryData(["profile", "u1"])).toEqual({ name: "Mario" })
    expect(qcSame.getQueryData(["photos", "urls"])).toBeUndefined()
  })

  it("migra automaticamente una cache legacy da localStorage ed elimina la chiave sincrona", async () => {
    const { restoreCache } = await import("../local-cache")
    const qcSource = new QueryClient()
    qcSource.setQueryData(["health", "days", 90], [{ day: "2026-06-01", steps: 8500 }])

    const { dehydrate } = await import("@tanstack/react-query")
    storage.setItem(
      "vitruvian-cache-v1",
      JSON.stringify({ userId: "u1", savedAt: Date.now(), state: dehydrate(qcSource) }),
    )

    const qcTarget = new QueryClient()
    const restored = await restoreCache(qcTarget, "u1")
    expect(restored).toBe(true)
    expect(qcTarget.getQueryData(["health", "days", 90])).toEqual([{ day: "2026-06-01", steps: 8500 }])
    expect(storage.getItem("vitruvian-cache-v1")).toBeNull()
  })

  it("scarta la cache scaduta dopo 7 giorni", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-06-01T10:00:00Z"))

    const { restoreCache, saveCache } = await import("../local-cache")
    const qc = new QueryClient()
    qc.setQueryData(["biometrics"], { weight: 75 })
    await saveCache(qc, "u1")

    vi.advanceTimersByTime(7 * 24 * 60 * 60 * 1000 + 1000)

    const qc2 = new QueryClient()
    expect(await restoreCache(qc2, "u1")).toBe(false)
    expect(qc2.getQueryData(["biometrics"])).toBeUndefined()
  })

  it("clearLocalData rimuove tutte le chiavi utente, outbox IDB e ripristina DEFAULT_UI_STATE", async () => {
    const { clearLocalData } = await import("../local-cache")
    const { enqueueOutboxMutation, listOutbox } = await import("@/core/offline/outbox")
    const { DEFAULT_UI_STATE, useUiStore } = await import("@/stores/ui-store")

    useUiStore.setState({
      restSound: false,
      soundEnabled: false,
      availablePlates: [20, 10],
      checkupColumns: ["index"],
      timeRange: "3m",
      dismissedAdvice: { "u1:tip": "2026-06-01" },
    })

    storage.setItem("vitruvian-cache-v1", "{}")
    storage.setItem("vitruvian-sw-warm", "123")
    storage.setItem("vitruvian-diet-pdf-options", "{}")
    storage.setItem("vitruvian-deload-snooze-until", "2026-06-20")
    storage.setItem("vitruvian-mind-guide-dismissed", "1")
    storage.setItem("vitruvian-workout-draft-v3:u1", "{}")
    storage.setItem("vitruvian-outbox-v1:u1", "[]")
    storage.setItem("vitruvian-ui", "{}")

    await enqueueOutboxMutation({ userId: "u1", domain: "hydration", action: "add", payload: { ml: 250 } })

    const qc = new QueryClient()
    qc.setQueryData(["test"], 1)

    await clearLocalData(qc)

    expect(storage.getItem("vitruvian-cache-v1")).toBeNull()
    expect(storage.getItem("vitruvian-diet-pdf-options")).toBeNull()
    expect(storage.getItem("vitruvian-deload-snooze-until")).toBeNull()
    expect(storage.getItem("vitruvian-mind-guide-dismissed")).toBeNull()
    expect(storage.getItem("vitruvian-workout-draft-v3:u1")).toBeNull()
    expect(storage.getItem("vitruvian-outbox-v1:u1")).toBeNull()
    expect(storage.getItem("vitruvian-ui")).toBeNull()
    expect(await listOutbox("u1")).toEqual([])

    const state = useUiStore.getState()
    expect(state.restSound).toBe(DEFAULT_UI_STATE.restSound)
    expect(state.soundEnabled).toBe(DEFAULT_UI_STATE.soundEnabled)
    expect(state.availablePlates).toEqual(DEFAULT_UI_STATE.availablePlates)
    expect(state.checkupColumns).toEqual(DEFAULT_UI_STATE.checkupColumns)
    expect(state.timeRange).toBe(DEFAULT_UI_STATE.timeRange)
    expect(state.dismissedAdvice).toEqual({})
    expect(postMessageMock).toHaveBeenCalledWith({ type: "clear" })
    expect(postMessageMock).toHaveBeenCalledWith({ type: "rest-clear" })
  })
})
