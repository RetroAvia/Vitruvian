/**
 * Mappatura semantica dai token emoji legacy ai nomi icona vettoriali Lucide.
 * Garantisce coerenza visiva cross-platform (Windows, iOS, Android) senza
 * rendere mai caratteri emoji Unicode grezzi dentro la UI dell'app.
 */
export type GlyphSpec = {
  icon:
    | "activity"
    | "apple"
    | "arrow_down"
    | "bean"
    | "beef"
    | "bone"
    | "briefcase"
    | "carrot"
    | "citrus"
    | "coffee"
    | "cookie"
    | "cup_soda"
    | "droplets"
    | "dumbbell"
    | "egg"
    | "fish"
    | "flame"
    | "flask"
    | "footprints"
    | "grip"
    | "leaf"
    | "milk"
    | "moon"
    | "nut"
    | "person_standing"
    | "pill"
    | "pizza"
    | "salad"
    | "sandwich"
    | "shield_check"
    | "soup"
    | "sparkles"
    | "sun"
    | "utensils"
    | "wheat"
    | "wine"
    | "zap"
  colorClass: string
}

const DEFAULT_GLYPH: GlyphSpec = { icon: "sparkles", colorClass: "text-muted-foreground" }

export const GLYPH_MAP: Record<string, GlyphSpec> = {
  // Bevande & colazione
  "☕": { icon: "coffee", colorClass: "text-warn" },
  "🍵": { icon: "coffee", colorClass: "text-gain" },
  "💧": { icon: "droplets", colorClass: "text-neon" },
  "🧃": { icon: "cup_soda", colorClass: "text-warn" },
  "🥤": { icon: "cup_soda", colorClass: "text-neon" },
  "🥛": { icon: "milk", colorClass: "text-neon" },

  // Frutta & agrumi
  "🍊": { icon: "citrus", colorClass: "text-warn" },
  "🍋": { icon: "citrus", colorClass: "text-warn" },
  "🍍": { icon: "citrus", colorClass: "text-warn" },
  "🍎": { icon: "apple", colorClass: "text-gain" },
  "🍐": { icon: "apple", colorClass: "text-gain" },
  "🍓": { icon: "apple", colorClass: "text-danger" },
  "🫐": { icon: "apple", colorClass: "text-bia" },
  "🥝": { icon: "apple", colorClass: "text-gain" },
  "🍇": { icon: "apple", colorClass: "text-bia" },
  "🍉": { icon: "apple", colorClass: "text-danger" },
  "🍌": { icon: "apple", colorClass: "text-warn" },
  "🥑": { icon: "leaf", colorClass: "text-gain" },

  // Cereali, pasta, pane & patate
  "🥣": { icon: "soup", colorClass: "text-warn" },
  "🍝": { icon: "wheat", colorClass: "text-warn" },
  "🍚": { icon: "wheat", colorClass: "text-warn" },
  "🥞": { icon: "wheat", colorClass: "text-warn" },
  "🥐": { icon: "wheat", colorClass: "text-warn" },
  "🍞": { icon: "wheat", colorClass: "text-warn" },
  "🥔": { icon: "wheat", colorClass: "text-warn" },
  "🍕": { icon: "pizza", colorClass: "text-warn" },
  "🥪": { icon: "sandwich", colorClass: "text-warn" },

  // Proteine, latticini & pesce
  "🧀": { icon: "utensils", colorClass: "text-warn" },
  "🥚": { icon: "egg", colorClass: "text-warn" },
  "🦐": { icon: "fish", colorClass: "text-neon" },
  "🦑": { icon: "fish", colorClass: "text-neon" },
  "🐟": { icon: "fish", colorClass: "text-neon" },
  "🍗": { icon: "beef", colorClass: "text-warn" },
  "🥓": { icon: "beef", colorClass: "text-danger" },
  "🥩": { icon: "beef", colorClass: "text-danger" },

  // Verdure, legumi, olio & frutta secca
  "🫘": { icon: "bean", colorClass: "text-gain" },
  "🥦": { icon: "salad", colorClass: "text-gain" },
  "🍆": { icon: "leaf", colorClass: "text-bia" },
  "🫑": { icon: "salad", colorClass: "text-gain" },
  "🥒": { icon: "salad", colorClass: "text-gain" },
  "🥕": { icon: "carrot", colorClass: "text-warn" },
  "🍅": { icon: "apple", colorClass: "text-danger" },
  "🍄": { icon: "leaf", colorClass: "text-muted-foreground" },
  "🌽": { icon: "wheat", colorClass: "text-warn" },
  "🥬": { icon: "salad", colorClass: "text-gain" },
  "🍲": { icon: "soup", colorClass: "text-warn" },
  "🥜": { icon: "nut", colorClass: "text-warn" },
  "🫒": { icon: "droplets", colorClass: "text-gain" },

  // Dolci & bevande extra
  "🍪": { icon: "cookie", colorClass: "text-warn" },
  "🍫": { icon: "cookie", colorClass: "text-bia" },
  "🍯": { icon: "droplets", colorClass: "text-warn" },
  "🍨": { icon: "cookie", colorClass: "text-bia" },
  "🍰": { icon: "cookie", colorClass: "text-bia" },
  "🍷": { icon: "wine", colorClass: "text-danger" },
  "🍺": { icon: "cup_soda", colorClass: "text-warn" },

  // Slot pasto & generici
  "🍽️": { icon: "utensils", colorClass: "text-muted-foreground" },
  "🍽": { icon: "utensils", colorClass: "text-muted-foreground" },
  "🍴": { icon: "utensils", colorClass: "text-muted-foreground" },
  "🌙": { icon: "moon", colorClass: "text-bia" },
  "⚡": { icon: "zap", colorClass: "text-neon" },
  "💪": { icon: "dumbbell", colorClass: "text-gain" },

  // Esercizi & distretti muscolari
  "🏋️": { icon: "dumbbell", colorClass: "text-neon" },
  "🏋": { icon: "dumbbell", colorClass: "text-neon" },
  "🦅": { icon: "arrow_down", colorClass: "text-neon" },
  "🤸": { icon: "person_standing", colorClass: "text-bia" },
  "✊": { icon: "grip", colorClass: "text-muted-foreground" },
  "🦵": { icon: "activity", colorClass: "text-gain" },
  "🍑": { icon: "shield_check", colorClass: "text-warn" },
  "🦶": { icon: "footprints", colorClass: "text-gain" },
  "🔥": { icon: "flame", colorClass: "text-warn" },
  "🧱": { icon: "shield_check", colorClass: "text-muted-foreground" },
  "🏃": { icon: "footprints", colorClass: "text-neon" },
  "🧳": { icon: "briefcase", colorClass: "text-warn" },

  // Integratori
  "💊": { icon: "pill", colorClass: "text-neon" },
  "☀️": { icon: "sun", colorClass: "text-warn" },
  "☀": { icon: "sun", colorClass: "text-warn" },
  "🧪": { icon: "flask", colorClass: "text-bia" },
  "🦴": { icon: "bone", colorClass: "text-muted-foreground" },
  "🧂": { icon: "sparkles", colorClass: "text-neon" },
  "😴": { icon: "moon", colorClass: "text-bia" },
  "🦠": { icon: "shield_check", colorClass: "text-gain" },
}

export function resolveGlyph(token: string): GlyphSpec {
  return GLYPH_MAP[token] ?? DEFAULT_GLYPH
}
