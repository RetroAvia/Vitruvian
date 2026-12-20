import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/env", () => ({
  env: {
    supabaseUrl: "https://example.supabase.co",
    supabaseKey: "test-anon-key",
  },
}))

import { GET } from "../route"

describe("GET /api/keepalive", () => {
  const originalSecret = process.env.CRON_SECRET

  beforeEach(() => {
    process.env.CRON_SECRET = "super-secret-cron-token"
  })

  afterEach(() => {
    process.env.CRON_SECRET = originalSecret
    vi.unstubAllGlobals()
  })

  it("rifiuta chiamate senza header Authorization o con segreto errato", async () => {
    const resMissing = await GET(new Request("https://app.test/api/keepalive"))
    expect(resMissing.status).toBe(401)

    const resWrong = await GET(
      new Request("https://app.test/api/keepalive", {
        headers: { Authorization: "Bearer wrong-token" },
      }),
    )
    expect(resWrong.status).toBe(401)
  })

  it("restituisce 200 e ok:true quando Supabase risponde 200", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("[]", { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)

    const res = await GET(
      new Request("https://app.test/api/keepalive", {
        headers: { Authorization: "Bearer super-secret-cron-token" },
      }),
    )

    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean; status: number; at: string }
    expect(body.ok).toBe(true)
    expect(body.status).toBe(200)
    expect(typeof body.at).toBe("string")
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it("restituisce 503 e ok:false quando Supabase risponde 500 o fetch fallisce", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("error", { status: 500 })))

    const resErr = await GET(
      new Request("https://app.test/api/keepalive", {
        headers: { Authorization: "Bearer super-secret-cron-token" },
      }),
    )
    expect(resErr.status).toBe(503)
    const errBody = (await resErr.json()) as { ok: boolean; status: number }
    expect(errBody.ok).toBe(false)
    expect(errBody.status).toBe(500)

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")))
    const resReject = await GET(
      new Request("https://app.test/api/keepalive", {
        headers: { Authorization: "Bearer super-secret-cron-token" },
      }),
    )
    expect(resReject.status).toBe(503)
    const rejectBody = (await resReject.json()) as { ok: boolean; status: number }
    expect(rejectBody.ok).toBe(false)
    expect(rejectBody.status).toBe(0)
  })
})
