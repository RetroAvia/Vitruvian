import { describe, expect, it } from "vitest"

import { normalizePaletteId, PALETTES } from "../ui-store"

describe("Precision Biometric palette normalization", () => {
  it("espone esattamente 3 accenti curati", () => {
    expect(PALETTES.map((p) => p.id)).toEqual(["precision_teal", "titanium_amber", "clinical_emerald"])
  })

  it("mappa tutte le 5 vecchie palette e valori sconosciuti", () => {
    expect(normalizePaletteId("equilibrio")).toBe("precision_teal")
    expect(normalizePaletteId("cyber_cyan")).toBe("precision_teal")
    expect(normalizePaletteId("obsidian_gold")).toBe("titanium_amber")
    expect(normalizePaletteId("nordic_coral")).toBe("titanium_amber")
    expect(normalizePaletteId("botanical")).toBe("clinical_emerald")
    expect(normalizePaletteId("unknown")).toBe("precision_teal")
    expect(normalizePaletteId(undefined)).toBe("precision_teal")
  })
})
