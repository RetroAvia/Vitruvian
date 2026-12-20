import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { WorkoutPayload } from "../../types"
import {
  clearTrainingStorage,
  DRAFT_EVENT,
  draftInfo,
  isNetworkError,
  queueWorkout,
  readDraftRaw,
  readOutbox,
  updateOutbox,
  writeDraftRaw,
} from "../storage"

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

const samplePayload = (id: string, title = "Push A"): WorkoutPayload & { id: string } => ({
  id,
  is_new: true,
  workout_date: "2026-06-15",
  plan_day_id: null,
  plan_id: null,
  title,
  duration_min: 50,
  session_rpe: 8,
  notes: null,
  started_at: null,
  ended_at: null,
  activity_type: "strength",
  est_active_kcal: 300,
  is_deload: false,
  exercises: [],
})

describe("training session storage", () => {
  let storage: ReturnType<typeof createStorageMock>
  let dispatchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    storage = createStorageMock()
    dispatchMock = vi.fn()
    vi.stubGlobal("localStorage", storage)
    vi.stubGlobal("window", { dispatchEvent: dispatchMock })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("separa bozze live ed edit per utente e rimuove le chiavi legacy", () => {
    storage.setItem("vitruvian-workout-draft", "legacy1")
    storage.setItem("vitruvian-workout-draft-v2", "legacy2")

    expect(writeDraftRaw("u1", { title: "Giorno A", exercises: [{ sets: [{ done: true }, { done: false }] }] })).toBe(true)
    expect(writeDraftRaw("u1", { id: "w99", title: "Edit A" }, true)).toBe(true)
    expect(writeDraftRaw("u2", { title: "Altro utente", exercises: [] })).toBe(true)

    expect(readDraftRaw("u1")).toEqual({ title: "Giorno A", exercises: [{ sets: [{ done: true }, { done: false }] }] })
    expect(readDraftRaw("u1", true)).toEqual({ id: "w99", title: "Edit A" })
    expect(readDraftRaw("u2")).toEqual({ title: "Altro utente", exercises: [] })
    expect(storage.getItem("vitruvian-workout-draft")).toBeNull()
    expect(storage.getItem("vitruvian-workout-draft-v2")).toBeNull()

    expect(draftInfo("u1")).toMatchObject({ title: "Giorno A", done: 1, total: 2, editing: false })
    expect(dispatchMock).toHaveBeenCalled()
    expect(dispatchMock.mock.calls[0]?.[0]).toBeInstanceOf(Event)
    expect((dispatchMock.mock.calls[0]?.[0] as Event | undefined)?.type).toBe(DRAFT_EVENT)
  })

  it("deduplica per id in outbox, aggiorna e pulisce tutto con clearTrainingStorage", () => {
    queueWorkout("u1", samplePayload("w1", "Prima"))
    queueWorkout("u1", samplePayload("w1", "Aggiornata"))
    queueWorkout("u1", samplePayload("w2", "Seconda"))

    const list = readOutbox("u1")
    expect(list).toHaveLength(2)
    expect(list[0]?.id).toBe("w1")
    expect(list[0]?.payload.title).toBe("Aggiornata")
    expect(list[1]?.id).toBe("w2")

    updateOutbox("u1", (items) => items.filter((x) => x.id !== "w2"))
    expect(readOutbox("u1")).toHaveLength(1)

    writeDraftRaw("u1", { title: "Bozza" })
    clearTrainingStorage()
    expect(readOutbox("u1")).toEqual([])
    expect(readDraftRaw("u1")).toBeNull()
  })

  it("riconosce errori di rete e stato offline", () => {
    expect(isNetworkError(new Error("Failed to fetch"))).toBe(true)
    expect(isNetworkError(new Error("NetworkError when attempting to fetch resource"))).toBe(true)
    expect(isNetworkError(new Error("Validation error"))).toBe(false)

    vi.stubGlobal("navigator", { onLine: false })
    expect(isNetworkError(new Error("anything"))).toBe(true)
  })
})
