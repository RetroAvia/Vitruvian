/**
 * Parsing numerico "all'italiana" condiviso:
 *  - accetta 75,2 e 75.2
 *  - supporta separatore delle migliaia italiano (es. "1.850" → 1850, "1.850,5" → 1850.5)
 *  - rifiuta notazioni esadecimali, binarie, esponenziali e ±Infinity
 *  - stringa vuota / null / undefined → null
 */
import { isNum } from "./format"

const STRICT_NUM = /^[+-]?(?:\d+\.?\d*|\.\d+)$/

export function parseDecimal(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === "number") return Number.isFinite(value) ? value : Number.NaN
  let s = String(value).trim().replace(/\s+/g, "")
  if (s === "") return null

  // Formato italiano con migliaia: "1.850" o "1.850,5" o "12.345,67"
  if (/^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    s = s.replace(/\./g, "").replace(",", ".")
  } else if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    // Formato anglosassone con migliaia: "1,850" o "1,850.5"
    s = s.replace(/,/g, "")
  } else {
    s = s.replace(",", ".")
  }

  if (!STRICT_NUM.test(s)) return Number.NaN
  const n = Number(s)
  return Number.isFinite(n) ? n : Number.NaN
}

export function toInputValue(value: number | null | undefined): string {
  return isNum(value) ? String(value).replace(".", ",") : ""
}
