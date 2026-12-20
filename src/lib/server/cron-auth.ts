import { timingSafeEqual } from "node:crypto"

/**
 * Confronta in tempo costante il token Bearer ricevuto nell'header Authorization
 * con il segreto atteso (es. CRON_SECRET).
 */
export function verifyBearerSecret(authHeader: string | null, secret: string | undefined): boolean {
  const token = authHeader?.replace(/^Bearer\s+/i, "").trim() ?? ""
  if (!secret || !token) return false
  const bufA = Buffer.from(token, "utf8")
  const bufB = Buffer.from(secret, "utf8")
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB)
}
