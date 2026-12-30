import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  sendPush: vi.fn(),
  vapidFromEnv: vi.fn(),
  createAdminClient: vi.fn(),
}))

vi.mock("server-only", () => ({}))
vi.mock("@/lib/env", () => ({
  env: {
    supabaseUrl: "https://example.supabase.co",
    supabaseKey: "test-anon-key",
  },
}))
vi.mock("@/lib/server/web-push", () => ({
  sendPush: mocks.sendPush,
  vapidFromEnv: mocks.vapidFromEnv,
}))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}))

import { GET } from "../route"
import { isCheckinDue, romeDateISO, romeHour } from "../schedule"

describe("reminders schedule helpers", () => {
  it("calcola l'ora di Roma correttamente anche a mezzanotte (0, mai 24)", () => {
    // 2026-06-14T22:15:00Z = 2026-06-15 00:15 CEST (Europe/Rome)
    expect(romeHour(new Date("2026-06-14T22:15:00Z"))).toBe(0)
    expect(romeDateISO(new Date("2026-06-14T22:15:00Z"))).toBe("2026-06-15")
    // 2026-06-15T10:30:00Z = 2026-06-15 12:30 CEST
    expect(romeHour(new Date("2026-06-15T10:30:00Z"))).toBe(12)
  })

  it("valuta la scadenza check-in in base alla cadenza", () => {
    expect(isCheckinDue(null, "2026-06-15", 14)).toBe(true)
    expect(isCheckinDue("2026-06-02", "2026-06-15", 14)).toBe(false)
    expect(isCheckinDue("2026-06-01", "2026-06-15", 14)).toBe(true)
  })
})

describe("GET /api/push/reminders", () => {
  const originalSecret = process.env.CRON_SECRET

  beforeEach(() => {
    process.env.CRON_SECRET = "cron-secret-123"
    mocks.sendPush.mockReset()
    mocks.vapidFromEnv.mockReturnValue({
      publicKey: "pub",
      privateKey: "priv",
      subject: "mailto:test@example.com",
    })
  })

  afterEach(() => {
    process.env.CRON_SECRET = originalSecret
    vi.useRealTimers()
  })

  it("restituisce 401 con segreto mancante o errato", async () => {
    const res = await GET(
      new Request("https://app.test/api/push/reminders", {
        headers: { Authorization: "Bearer nope" },
      }),
    )
    expect(res.status).toBe(401)
  })

  it("salta utenti check-in non in scadenza, invia in batch agli utenti dovuti e pulisce endpoint 410", async () => {
    // 2026-06-15T08:15:00Z = 10:15 Europe/Rome (ora 10 per check-in)
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-06-15T08:15:00Z"))

    const deleteIn = vi.fn().mockResolvedValue({ error: null })
    const deleteFn = vi.fn(() => ({ in: deleteIn }))
    const subsIn = vi.fn().mockResolvedValue({
      data: [
        { user_id: "u-due", endpoint: "https://fcm.googleapis.com/ok", p256dh: "k1", auth: "a1" },
        { user_id: "u-due", endpoint: "https://fcm.googleapis.com/gone", p256dh: "k2", auth: "a2" },
      ],
      error: null,
    })
    const profilesIn = vi.fn().mockResolvedValue({
      data: [
        { id: "u-due", checkin_cadence_days: 14 },
        { id: "u-fresh", checkin_cadence_days: 14 },
      ],
      error: null,
    })
    const checkinsOrder = vi.fn().mockResolvedValue({
      data: [
        { user_id: "u-fresh", checkin_date: "2026-06-10" }, // 5 giorni fa -> non dovuto
        { user_id: "u-due", checkin_date: "2026-05-30" }, // 16 giorni fa -> dovuto
      ],
      error: null,
    })

    const fromMock = vi.fn((table: string) => {
      if (table === "reminder_preferences") {
        return {
          select: () =>
            Promise.resolve({
              data: [
                {
                  user_id: "u-due",
                  supplements_evening: false,
                  supplements_hour: 21,
                  skincare_pm: false,
                  skincare_hour: 22,
                  checkin_due: true,
                },
                {
                  user_id: "u-fresh",
                  supplements_evening: false,
                  supplements_hour: 21,
                  skincare_pm: false,
                  skincare_hour: 22,
                  checkin_due: true,
                },
              ],
              error: null,
            }),
        }
      }
      if (table === "profiles") {
        return { select: () => ({ in: profilesIn }) }
      }
      if (table === "wellbeing_checkins") {
        return { select: () => ({ in: () => ({ order: checkinsOrder }) }) }
      }
      if (table === "push_subscriptions") {
        return {
          select: () => ({ in: subsIn }),
          delete: deleteFn,
        }
      }
      throw new Error(`Unexpected table: ${table}`)
    })

    mocks.createAdminClient.mockReturnValue({ from: fromMock })
    mocks.sendPush.mockImplementation(async (sub: { endpoint: string }) => {
      return sub.endpoint.endsWith("/gone") ? 410 : 201
    })

    const res = await GET(
      new Request("https://app.test/api/push/reminders", {
        headers: { Authorization: "Bearer cron-secret-123" },
      }),
    )

    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean; hour: number; dispatched: number }
    expect(body).toEqual({ ok: true, hour: 10, dispatched: 1 })
    // batch query solo per u-due, u-fresh filtrato fuori
    expect(subsIn).toHaveBeenCalledWith("user_id", ["u-due"])
    expect(mocks.sendPush).toHaveBeenCalledTimes(2)
    expect(deleteIn).toHaveBeenCalledWith("endpoint", ["https://fcm.googleapis.com/gone"])
  })

  it("salta i promemoria integratori e skincare se già completati oggi", async () => {
    // 2026-06-15T19:15:00Z = 21:15 Europe/Rome
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-06-15T19:15:00Z"))

    const subsIn = vi.fn().mockResolvedValue({
      data: [{ user_id: "u-pending", endpoint: "https://fcm.googleapis.com/ok", p256dh: "k1", auth: "a1" }],
      error: null,
    })

    const fromMock = vi.fn((table: string) => {
      if (table === "reminder_preferences") {
        return {
          select: () =>
            Promise.resolve({
              data: [
                {
                  user_id: "u-done",
                  supplements_evening: true,
                  supplements_hour: 21,
                  skincare_pm: true,
                  skincare_hour: 21,
                  checkin_due: false,
                },
                {
                  user_id: "u-pending",
                  supplements_evening: true,
                  supplements_hour: 21,
                  skincare_pm: false,
                  skincare_hour: 22,
                  checkin_due: false,
                },
              ],
              error: null,
            }),
        }
      }
      if (table === "supplement_logs") {
        return {
          select: () => ({
            in: () => ({
              eq: () => ({
                eq: () => Promise.resolve({ data: [{ user_id: "u-done" }], error: null }),
              }),
            }),
          }),
        }
      }
      if (table === "skincare_logs") {
        return {
          select: () => ({
            in: () => ({
              eq: () => ({
                eq: () => Promise.resolve({ data: [{ user_id: "u-done" }], error: null }),
              }),
            }),
          }),
        }
      }
      if (table === "push_subscriptions") {
        return { select: () => ({ in: subsIn }) }
      }
      throw new Error(`Unexpected table: ${table}`)
    })

    mocks.createAdminClient.mockReturnValue({ from: fromMock })
    mocks.sendPush.mockResolvedValue(201)

    const res = await GET(
      new Request("https://app.test/api/push/reminders", {
        headers: { Authorization: "Bearer cron-secret-123" },
      }),
    )

    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean; hour: number; dispatched: number }
    expect(body).toEqual({ ok: true, hour: 21, dispatched: 1 })
    expect(subsIn).toHaveBeenCalledWith("user_id", ["u-pending"])
  })
})
