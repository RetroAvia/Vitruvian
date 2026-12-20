import { describe, expect, it } from "vitest"

import { TABLE_ORDER } from "../backup"

describe("backup TABLE_ORDER", () => {
  it("uses real primary/sort keys for tables without an id column", () => {
    expect(TABLE_ORDER.health_daily).toBe("day")
    expect(TABLE_ORDER.bia_readings).toBe("checkup_id")
    expect(TABLE_ORDER.reminder_preferences).toBe("user_id")
  })
})
