/**
 * Lookup server-side Open Food Facts (EAN-8 / EAN-13 / UPC-A).
 * Mantiene la CSP client-side di next.config.ts completamente chiusa (connect-src 'self' + Supabase).
 */
import { createClient } from "@/lib/supabase/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const BARCODE_RE = /^\d{8,14}$/

function toNum(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0
}

export async function GET(request: Request) {
  // Richiede sessione autenticata
  const supabase = await createClient()
  const { data: auth, error: authErr } = await supabase.auth.getUser()
  if (authErr || !auth.user) {
    return Response.json({ error: "Non autenticato" }, { status: 401 })
  }

  const url = new URL(request.url)
  const code = (url.searchParams.get("code") ?? "").trim().replace(/\s+/g, "")
  if (!BARCODE_RE.test(code)) {
    return Response.json({ error: "Codice a barre non valido (8–14 cifre numeriche)." }, { status: 400 })
  }

  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_it,brands,nutriments,serving_size`,
      {
        headers: {
          "User-Agent": "VitruvianPWA/2.0 (https://retroavia.github.io)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(6000),
      },
    )

    if (!res.ok) {
      return Response.json({ error: "Prodotto non trovato su Open Food Facts." }, { status: res.status === 404 ? 404 : 502 })
    }

    const payload = (await res.json()) as {
      status?: number
      product?: {
        product_name?: string
        product_name_it?: string
        brands?: string
        serving_size?: string
        nutriments?: Record<string, unknown>
      }
    }

    if (payload.status !== 1 || !payload.product) {
      return Response.json({ error: "Prodotto non presente nel database Open Food Facts." }, { status: 404 })
    }

    const p = payload.product
    const nutr = p.nutriments ?? {}
    const name = (p.product_name_it || p.product_name || "").trim()
    if (!name) {
      return Response.json({ error: "Prodotto trovato ma privo di nome leggibile." }, { status: 404 })
    }

    const kcalFromKj = toNum(nutr.energy_100g) > 0 ? Math.round(toNum(nutr.energy_100g) / 4.184) : 0
    const kcal100g = Math.round(toNum(nutr["energy-kcal_100g"]) || kcalFromKj)

    return Response.json({
      barcode: code,
      name,
      brand: p.brands?.split(",")[0]?.trim() || null,
      servingSize: p.serving_size?.trim() || null,
      kcal100g,
      protein100g: toNum(nutr.proteins_100g),
      carbs100g: toNum(nutr.carbohydrates_100g),
      fat100g: toNum(nutr.fat_100g),
      fiber100g: toNum(nutr.fiber_100g),
    })
  } catch (e) {
    const isTimeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")
    return Response.json(
      { error: isTimeout ? "Timeout ricerca Open Food Facts (riprova)." : "Errore temporaneo di rete." },
      { status: 504 },
    )
  }
}
