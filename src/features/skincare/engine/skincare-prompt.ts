/**
 * Prompt IA Skincare evidence-based (Nota #9):
 * legge prodotti attuali, routine AM/PM, conflitti rilevati, PAO, log recenti
 * e dati di salute/dieta; supporta allegazione foto viso/capelli all'IA esterna
 * ed emette il JSON vitruvian.skincare.v1 per importare/aggiornare la routine.
 */
import type { SkincareAlert, RoutineWithSteps } from "./conflicts"
import type { SkincareLog, SkincareProduct } from "@/types/domain"

export function buildSkincarePrompt(opts: {
  products: SkincareProduct[]
  routines: RoutineWithSteps[]
  alerts: SkincareAlert[]
  logs: SkincareLog[]
  snapshot?: string
  name: string | null
}): string {
  const prodLines = opts.products.length
    ? opts.products
        .map(
          (p) =>
            `- ${p.name}${p.brand ? ` (${p.brand})` : ""} [${p.category}] · attivi: ${p.actives.length ? p.actives.join(", ") : "base"}${p.is_active ? "" : " (non in uso)"}${p.notes ? ` · ${p.notes}` : ""}`,
        )
        .join("\n")
    : "- Nessun prodotto inserito ancora."

  const routLines = opts.routines.length
    ? opts.routines
        .filter((r) => r.is_active)
        .map(
          (r) =>
            `- Routine ${r.slot.toUpperCase()} (${r.name}): ${r.steps
              .map((s) => `${s.step_order}. ${s.product?.name ?? s.custom_label ?? "Step"} (${s.frequency})`)
              .join(" → ")}`,
        )
        .join("\n")
    : "- Nessuna routine salvata."

  const alertLines = opts.alerts.length ? opts.alerts.map((a) => `- ${a.title}: ${a.detail}`).join("\n") : "- Nessun conflitto o scadenza rilevata."

  const recentLogs = opts.logs.slice(0, 7)
  const irrCount = recentLogs.filter((l) => l.irritation).length
  const brkCount = recentLogs.filter((l) => l.breakout).length

  return `Sei un dermatologo cosmetologico e formulatore skincare evidence-based. Analizza la routine, i prodotti e i dati di ${opts.name ?? "questo utente"} per ottimizzarli al massimo con semplicità e sicurezza.

COSA FACCIO / ALLEGO
- Se allego una o più foto del viso / pelle / capelli, osservale con attenzione (idratazione, rossori, pori, texture, imperfezioni, zona T, contorno occhi) ricordando che non fai diagnosi mediche.

## PRODOTTI ATTUALI
${prodLines}

## ROUTINE ATTIVA
${routLines}

## AVVISI AUTOMATICI VITRUVIAN
${alertLines}
${recentLogs.length ? `\n## LOG RECENTI (ultimi ${recentLogs.length} giorni)\n- Giorni con irritazione: ${irrCount} · giorni con imperfezioni/breakout: ${brkCount}` : ""}

COMPITO
1. Fai una breve **Analisi critica** (punti di forza, eventuali doppioni inutili, conflitti tra attivi o buchi nella barriera/protezione solare).
2. Indica chiaramente **Cosa tenere, cosa sospendere/spostare e cosa (eventualmente) aggiungere** con alternative economiche e valide.
3. Chiudi con UN blocco \`\`\`json valido conforme allo schema \`vitruvian.skincare.v1\` così posso importare la routine aggiornata nell'app in 1 tocco.

SCHEMA JSON OBBLIGATORIO
{
  "schema": "vitruvian.skincare.v1",
  "products": [
    {
      "name": "Detergente delicato",
      "brand": "CeraVe o null",
      "category": "cleanser",
      "actives": ["ceramides", "hyaluronic_acid"],
      "pao_months": 12,
      "opened_at": null,
      "is_active": true,
      "notes": null
    },
    {
      "name": "Retinolo 0.3%",
      "brand": null,
      "category": "treatment",
      "actives": ["retinol"],
      "pao_months": 6,
      "opened_at": null,
      "is_active": true,
      "notes": "Iniziare 2 sere a settimana su pelle asciutta"
    }
  ],
  "routines": [
    {
      "slot": "am",
      "name": "Routine Mattina",
      "notes": null,
      "steps": [
        { "step_order": 1, "product_name": "Detergente delicato", "frequency": "daily", "notes": null }
      ]
    },
    {
      "slot": "pm",
      "name": "Routine Sera",
      "notes": null,
      "steps": [
        { "step_order": 1, "product_name": "Detergente delicato", "frequency": "daily", "notes": null },
        { "step_order": 2, "product_name": "Retinolo 0.3%", "frequency": "2-3x/sett", "notes": "Non nella stessa sera di acidi AHA/BHA" }
      ]
    }
  ]
}

VALORI AMMESSI
- category: cleanser, toner, serum, treatment, moisturizer, spf, exfoliant, mask, eye, lip, hair, other
- slot: am, pm, weekly

${opts.snapshot ? `## CONTESTO SALUTE & NUTRIZIONE (Vitruvian)\n${opts.snapshot}` : ""}`
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}
