/** Normalizzazione dei valori inviati dai Comandi Rapidi. */

const MAX_SLEEP_HOURS = 16

/**
 * Converte durate di sonno ("7 h 20 min", "7 ore e 20 minuti", "7:20", "440 min", "7.5", "27000")
 * in ore (es. "7.33"). Scarta valori impossibili (> 16 h, <= 0, o 17–24 senza unità che spesso
 * arrivano da segmenti singoli in minuti e verrebbero scambiati per ore).
 */
export function sleepHours(v: string | null | undefined): string | null {
  if (!v) return null
  const t = v.trim().toLowerCase().replace(",", ".")
  if (!t) return null

  const validHours = (hours: number): string | null =>
    Number.isFinite(hours) && hours > 0 && hours <= MAX_SLEEP_HOURS ? hours.toFixed(2) : null

  const hm = t.match(/^(\d{1,2}):(\d{2})/)
  if (hm) {
    const mins = Number(hm[2])
    if (mins >= 60) return null
    return validHours(Number(hm[1]) + mins / 60)
  }

  const h = t.match(/(\d+(?:\.\d+)?)\s*(?:h|ore|ora|hr|hours?)\b/)
  const m = t.match(/(\d+(?:\.\d+)?)\s*(?:min|minuti|minutes?|m)\b/)
  if (h || m) {
    const hours = (h ? Number(h[1]) : 0) + (m ? Number(m[1]) / 60 : 0)
    return validHours(hours)
  }

  const s = t.match(/(\d+(?:\.\d+)?)\s*(?:sec|secondi|seconds?|s)\b/)
  if (s) return validHours(Number(s[1]) / 3600)

  const numMatch = t.match(/^-?\d+(?:\.\d+)?$/)
  if (!numMatch) return null
  const n = Number(numMatch[0])
  if (!Number.isFinite(n) || n <= 0) return null

  if (n <= MAX_SLEEP_HOURS) return validHours(n)
  if (n <= 24) return null
  if (n <= MAX_SLEEP_HOURS * 60) return validHours(n / 60)
  if (n <= 1440) return null
  if (n <= MAX_SLEEP_HOURS * 3600) return validHours(n / 3600)
  return null
}
