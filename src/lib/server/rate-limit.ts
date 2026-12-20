/**
 * Simple sliding-window in-memory rate limiter for API routes.
 * Keeps single-user Vercel Hobby endpoints protected against bursts
 * without requiring external Redis infrastructure.
 */
interface Bucket {
  timestamps: number[]
}

const buckets = new Map<string, Bucket>()
const MAX_BUCKETS = 2000

export interface RateLimitResult {
  ok: boolean
  remaining: number
  retryAfterSec: number
}

export function clientKeyFromRequest(request: Request, route: string): string {
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const realIp = request.headers.get("x-real-ip")?.trim()
  const ip = fwd || realIp || "unknown"
  return `${route}:${ip}`
}

export function checkRateLimit(key: string, maxRequests: number, windowMs: number, now = Date.now()): RateLimitResult {
  if (buckets.size > MAX_BUCKETS) {
    for (const [k, b] of buckets) {
      const fresh = b.timestamps.filter((t) => now - t < windowMs)
      if (fresh.length === 0) buckets.delete(k)
      else b.timestamps = fresh
    }
  }

  const bucket = buckets.get(key) ?? { timestamps: [] }
  const active = bucket.timestamps.filter((t) => now - t < windowMs)

  if (active.length >= maxRequests) {
    const oldest = active[0] ?? now
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000))
    bucket.timestamps = active
    buckets.set(key, bucket)
    return { ok: false, remaining: 0, retryAfterSec }
  }

  active.push(now)
  bucket.timestamps = active
  buckets.set(key, bucket)
  return { ok: true, remaining: Math.max(0, maxRequests - active.length), retryAfterSec: 0 }
}

export function rateLimitResponse(retryAfterSec: number): Response {
  return Response.json(
    { ok: false, error: "Troppi tentativi: riprova tra poco." },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  )
}
