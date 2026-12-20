import { createHmac, timingSafeEqual } from "node:crypto"

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

export function signBridgePayload(bodyText: string, timestamp: string, secret: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${bodyText}`).digest("hex")
}
