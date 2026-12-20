import { createAdminClient } from "@/lib/supabase/admin"

import { safeEqualStrings, signBridgePayload } from "./bridge-crypto"

export { safeEqualStrings, signBridgePayload }

export function verifyBridgeBearer(request: Request): boolean {
  const secret = process.env.OS_BRIDGE_SECRET?.trim()
  if (!secret) return false
  const header = request.headers.get("authorization") ?? ""
  const token = header.replace(/^Bearer\s+/i, "").trim()
  if (!token) return false
  return safeEqualStrings(token, secret)
}

export async function resolveOwnerUserId(): Promise<string | null> {
  const envId = process.env.OS_OWNER_USER_ID?.trim()
  if (envId) return envId
  const admin = createAdminClient()
  if (!admin) return null
  const { data, error } = await admin.from("profiles").select("id").limit(2)
  if (error || !data || data.length !== 1) return null
  return data[0]?.id ?? null
}

/**
 * Sends a signed server-to-server event to Supabase Edge Function `os-bridge`
 * (`jmtqixgtuavpjwkurakt`). Safe no-op when OS_BRIDGE_URL / OS_BRIDGE_SECRET are unset.
 */
export async function pushToOsBridge(
  eventType: "vitruvian_sync" | "health_ingest" | "thought_sync",
  payload: Record<string, unknown>,
): Promise<{ sent: boolean; status?: number; reason?: string }> {
  const bridgeUrl = process.env.OS_BRIDGE_URL?.trim()
  const secret = process.env.OS_BRIDGE_SECRET?.trim()
  if (!bridgeUrl || !secret) return { sent: false, reason: "bridge_not_configured" }

  const timestamp = String(Math.floor(Date.now() / 1000))
  const bodyText = JSON.stringify({ event: eventType, payload, owner_user_id: process.env.OS_TARGET_USER_ID?.trim() || undefined })
  const signature = signBridgePayload(bodyText, timestamp, secret)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    const res = await fetch(bridgeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-OS-Bridge-Timestamp": timestamp,
        "X-OS-Bridge-Signature": signature,
        ...(process.env.OS_BRIDGE_APIKEY?.trim() ? { apikey: process.env.OS_BRIDGE_APIKEY.trim() } : {}),
      },
      body: bodyText,
      signal: controller.signal,
    })
    return { sent: res.ok, status: res.status }
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : "network_error" }
  } finally {
    clearTimeout(timer)
  }
}
