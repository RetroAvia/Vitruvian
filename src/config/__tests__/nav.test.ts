import { describe, expect, it } from "vitest"

import { findHubForPath, HUBS, isActivePath, NAV } from "../nav"

describe("6-Hub navigation", () => {
  it("definisce esattamente 6 Hub principali", () => {
    expect(HUBS.map((h) => h.id)).toEqual(["today", "training", "nutrition", "body", "mind", "coach"])
  })

  it("collega ogni route (eccetto settings) al rispettivo Hub", () => {
    for (const [key, item] of Object.entries(NAV)) {
      if (key === "settings") {
        expect(findHubForPath(item.href)).toBeUndefined()
        continue
      }
      const hub = findHubForPath(item.href)
      expect(hub, `route ${item.href} deve appartenere a un Hub`).toBeDefined()
    }
  })

  it("riconosce correttamente le sotto-route", () => {
    expect(isActivePath("/nutrition/pdf", "/nutrition")).toBe(true)
    expect(findHubForPath("/nutrition/pdf")?.id).toBe("nutrition")
    expect(findHubForPath("/labs")?.id).toBe("body")
    expect(findHubForPath("/skincare")?.id).toBe("mind")
    expect(findHubForPath("/bridge")?.id).toBe("coach")
  })
})
