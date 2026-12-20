import { describe, expect, it } from "vitest"

import { safeEqualStrings, signBridgePayload } from "../bridge-crypto"

describe("bridge-auth", () => {
  it("compares strings in constant time accurately", () => {
    expect(safeEqualStrings("secret-123", "secret-123")).toBe(true)
    expect(safeEqualStrings("secret-123", "secret-124")).toBe(false)
    expect(safeEqualStrings("short", "longer-string")).toBe(false)
  })

  it("produces deterministic HMAC-SHA256 hex signatures", () => {
    const sig1 = signBridgePayload('{"a":1}', "1700000000", "my-secret")
    const sig2 = signBridgePayload('{"a":1}', "1700000000", "my-secret")
    const sig3 = signBridgePayload('{"a":2}', "1700000000", "my-secret")
    expect(sig1).toMatch(/^[0-9a-f]{64}$/)
    expect(sig1).toBe(sig2)
    expect(sig1).not.toBe(sig3)
  })
})
