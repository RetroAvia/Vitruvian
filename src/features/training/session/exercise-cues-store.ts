"use client"

/**
 * Note personali rapide di setup esercizio (es. "panca 30°, pin 4, presa media").
 * Salvate localmente per utente così appaiono subito in ogni futura sessione.
 */
const key = (userId: string) => `vitruvian:exercise-cues:${userId}`

function readAll(userId: string): Record<string, string> {
  if (typeof window === "undefined") return {}
  try {
    const raw = window.localStorage.getItem(key(userId))
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

export function readPersonalCue(userId: string, code: string): string {
  return readAll(userId)[code] ?? ""
}

export function writePersonalCue(userId: string, code: string, cue: string): void {
  if (typeof window === "undefined") return
  try {
    const all = readAll(userId)
    const trimmed = cue.trim()
    if (trimmed) all[code] = trimmed
    else delete all[code]
    window.localStorage.setItem(key(userId), JSON.stringify(all))
  } catch {
    // ignore quota errors
  }
}
