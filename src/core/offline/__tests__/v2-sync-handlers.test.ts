import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mockFrom = vi.fn()

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ from: mockFrom }),
}))

import { __resetIdbForTests } from "../idb"
import { clearOutboxHandlers, flushOutbox, listOutbox } from "../outbox"
import {
  __resetV2OutboxHandlersRegistration,
  customFoodOutboxId,
  hydrationOutboxId,
  registerV2OutboxHandlers,
  savedMealDeleteOutboxId,
  savedMealSaveOutboxId,
  supplementStockOutboxId,
  syncCustomFoodRemote,
  syncDeleteSavedMealRemote,
  syncHydrationLogRemote,
  syncSavedMealRemote,
  syncSupplementStockRemote,
} from "../v2-sync-handlers"

const SUP_ID = "11111111-1111-4111-8111-111111111111"
const MEAL_ID = "22222222-2222-4222-8222-222222222222"
const FOOD_ID = "33333333-3333-4333-8333-333333333333"
const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"

function setNavigatorOnline(online: boolean) {
  vi.stubGlobal("navigator", { onLine: online })
}

describe("v2 sync handlers & outbox integration", () => {
  beforeEach(() => {
    __resetIdbForTests()
    clearOutboxHandlers()
    __resetV2OutboxHandlersRegistration()
    mockFrom.mockReset()
    vi.stubGlobal("window", { dispatchEvent: vi.fn() })
    setNavigatorOnline(true)
  })

  afterEach(() => {
    __resetIdbForTests()
    clearOutboxHandlers()
    __resetV2OutboxHandlersRegistration()
    vi.unstubAllGlobals()
  })

  it("accoda offline con ID deterministici e coalesce modifiche ripetute sullo stesso record", async () => {
    setNavigatorOnline(false)

    await syncSupplementStockRemote(USER_ID, {
      supplementId: SUP_ID,
      servingsRemaining: 20,
      servingsPerPack: 60,
    })
    await syncSupplementStockRemote(USER_ID, {
      supplementId: SUP_ID,
      servingsRemaining: 19,
      servingsPerPack: 60,
    })

    await syncHydrationLogRemote(USER_ID, {
      userId: USER_ID,
      logDate: "2026-12-30",
      waterMl: 500,
      caffeineMg: 80,
      lastCaffeineHour: 9,
      electrolytesTaken: false,
    })
    await syncHydrationLogRemote(USER_ID, {
      userId: USER_ID,
      logDate: "2026-12-30",
      waterMl: 1000,
      caffeineMg: 160,
      lastCaffeineHour: 13,
      electrolytesTaken: true,
    })

    const queued = await listOutbox(USER_ID)
    expect(queued).toHaveLength(2)
    expect(queued.find((e) => e.id === supplementStockOutboxId(SUP_ID))?.payload).toMatchObject({
      servingsRemaining: 19,
    })
    expect(queued.find((e) => e.id === hydrationOutboxId("2026-12-30"))?.payload).toMatchObject({
      waterMl: 1000,
      electrolytesTaken: true,
    })
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it("accoda come pending su errore di rete e ripulisce la coda al flush", async () => {
    const eqMock = vi.fn().mockRejectedValueOnce(new Error("Failed to fetch")).mockResolvedValueOnce({ error: null })
    const updateMock = vi.fn(() => ({ eq: eqMock }))
    mockFrom.mockReturnValue({ update: updateMock })

    await syncSupplementStockRemote(USER_ID, {
      supplementId: SUP_ID,
      servingsRemaining: 14,
      servingsPerPack: 30,
    })

    let queued = await listOutbox(USER_ID)
    expect(queued).toHaveLength(1)
    expect(queued[0]?.status).toBe("pending")

    registerV2OutboxHandlers()
    const res = await flushOutbox(USER_ID, Date.now() + 60_000)
    expect(res.synced).toBe(1)
    expect(res.failed).toBe(0)
    expect(res.invalidatedDomains).toEqual(["supplement"])

    queued = await listOutbox(USER_ID)
    expect(queued).toHaveLength(0)
  })

  it("marca subito come failed gli errori server PostgREST preservando il messaggio", async () => {
    const upsertMock = vi.fn().mockResolvedValue({ error: { message: "check_violation: water_ml" } })
    mockFrom.mockReturnValue({ upsert: upsertMock })

    await syncHydrationLogRemote(USER_ID, {
      userId: USER_ID,
      logDate: "2026-12-30",
      waterMl: 25000,
      caffeineMg: 0,
      lastCaffeineHour: null,
      electrolytesTaken: false,
    })

    const queued = await listOutbox(USER_ID)
    expect(queued).toHaveLength(1)
    expect(queued[0]?.status).toBe("failed")
    expect(queued[0]?.lastError).toBe("check_violation: water_ml")
  })

  it("rimuovendo un pasto preferito offline scarta la creazione pendente prima di accodare la delete", async () => {
    setNavigatorOnline(false)

    await syncSavedMealRemote(USER_ID, {
      id: MEAL_ID,
      userId: USER_ID,
      title: "Colazione rapida",
      items: [],
      totalKcal: 420,
    })
    expect((await listOutbox(USER_ID)).map((e) => e.id)).toEqual([savedMealSaveOutboxId(MEAL_ID)])

    await syncDeleteSavedMealRemote(USER_ID, MEAL_ID, "Colazione rapida")
    const queued = await listOutbox(USER_ID)
    expect(queued.map((e) => e.id)).toEqual([savedMealDeleteOutboxId(MEAL_ID)])
    expect(queued[0]?.label).toBe("Rimozione pasto: Colazione rapida")
  })

  it("gestisce il fallback select -> update per barcode quando onConflict fallisce sull'indice parziale", async () => {
    const upsertMock = vi.fn().mockResolvedValue({ error: { message: "no unique constraint matching ON CONFLICT" } })
    const maybeSingleMock = vi.fn().mockResolvedValue({ data: { id: "existing-row-id" }, error: null })
    const eqBarcodeMock = vi.fn(() => ({ maybeSingle: maybeSingleMock }))
    const eqUserMock = vi.fn(() => ({ eq: eqBarcodeMock }))
    const selectMock = vi.fn(() => ({ eq: eqUserMock }))
    const updateEqMock = vi.fn().mockResolvedValue({ error: null })
    const updateMock = vi.fn(() => ({ eq: updateEqMock }))

    mockFrom.mockReturnValue({
      upsert: upsertMock,
      select: selectMock,
      update: updateMock,
    })

    await syncCustomFoodRemote(USER_ID, {
      id: FOOD_ID,
      userId: USER_ID,
      name: "Yogurt Greco",
      brand: "Test",
      barcode: "8001234567890",
      kcal100g: 59,
      protein100g: 10,
      carbs100g: 3.6,
      fat100g: 0.4,
      fiber100g: 0,
      servingG: 170,
    })

    expect(updateEqMock).toHaveBeenCalledWith("id", "existing-row-id")
    expect(await listOutbox(USER_ID)).toHaveLength(0)
    expect(customFoodOutboxId(FOOD_ID, "8001234567890")).toBe("custom-food-bc:8001234567890")
  })
})
