import { describe, expect, it } from "vitest"

import { GLYPH_MAP, resolveGlyph } from "@/components/shared/emoji-map"
import { exerciseEmoji } from "@/features/training/engine/analysis"
import { foodEmoji, MEAL_SLOT_EMOJI, supplementEmoji } from "@/lib/emoji"

describe("emoji vector glyph map", () => {
  it("maps every meal slot emoji to an explicit vector glyph", () => {
    for (const [slot, token] of Object.entries(MEAL_SLOT_EMOJI)) {
      expect(GLYPH_MAP[token], `missing glyph for meal slot "${slot}" (${token})`).toBeDefined()
    }
  })

  it("maps representative food, supplement, and exercise tokens to explicit vector glyphs", () => {
    const foods = ["Caffè espresso", "Pasta integrale", "Petto di pollo", "Salmone", "Uova", "Yogurt greco", "Mela", "Broccoli", "Olio EVO", "Pizza"]
    for (const f of foods) {
      const token = foodEmoji(f)
      expect(GLYPH_MAP[token], `missing glyph for food "${f}" (${token})`).toBeDefined()
    }

    const sups = ["Creatina monoidrato", "Vitamina D3", "Omega-3", "Magnesio", "Melatonina", "Whey", "Probiotici", "Caffeina"]
    for (const s of sups) {
      const token = supplementEmoji(s)
      expect(GLYPH_MAP[token], `missing glyph for supplement "${s}" (${token})`).toBeDefined()
    }

    const exs = [
      exerciseEmoji("bench_press", "Panca piana"),
      exerciseEmoji("lat_pulldown", "Lat machine"),
      exerciseEmoji("squat", "Squat"),
      exerciseEmoji("deadlift", "Stacco da terra"),
      exerciseEmoji("plank", "Plank"),
      exerciseEmoji("treadmill", "Tapis roulant"),
    ]
    for (const token of exs) {
      expect(GLYPH_MAP[token], `missing glyph for exercise token (${token})`).toBeDefined()
    }
  })

  it("falls back safely to sparkles for unknown tokens", () => {
    expect(resolveGlyph("__unknown__")).toEqual({ icon: "sparkles", colorClass: "text-muted-foreground" })
  })
})
