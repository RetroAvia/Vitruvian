/**
 * Motore Skincare evidence-based:
 *  - Rileva conflitti tra principi attivi nello stesso slot (retinoidi + AHA/BHA,
 *    benzoil perossido + retinoidi, vitamina C pura + acidi/peptidi di rame)
 *  - Verifica copertura SPF al mattino in presenza di attivi foto-sensibilizzanti
 *  - Calcola scadenza PAO (Period After Opening) dei prodotti aperti
 *  - Segnala irritazione ricorrente dai log recenti
 */
import { daysBetween, shiftISO } from "@/lib/format"
import type { SkincareLog, SkincareProduct, SkincareRoutine, SkincareRoutineStep } from "@/types/domain"

export type SkincareAlertTone = "danger" | "warn" | "info"

export interface SkincareAlert {
  id: string
  tone: SkincareAlertTone
  title: string
  detail: string
}

export interface RoutineWithSteps extends SkincareRoutine {
  steps: Array<SkincareRoutineStep & { product?: SkincareProduct | null }>
}

const norm = (s: string) => s.toLowerCase().trim()
const hasAny = (actives: string[], re: RegExp) => actives.some((a) => re.test(norm(a)))

const RETINOID_RE = /retinol|retinal|tretinoin|adapalen|retinoid/i
const ACID_RE = /aha|bha|glicolic|glycolic|salicilic|salicylic|lattic|lactic|mandelic|esfoliant/i
const BPO_RE = /benzoil|benzoyl/i
const VITC_RE = /ascorbic|vitamina c|vitamin c/i
const COPPER_RE = /copper|rame|ghk-cu/i

export interface PaoStatus {
  product: SkincareProduct
  expiresAt: string
  daysLeft: number
  state: "expired" | "expiring" | "ok"
}

export function computePaoStatuses(products: SkincareProduct[], today: string): PaoStatus[] {
  const out: PaoStatus[] = []
  for (const p of products) {
    if (!p.is_active || !p.opened_at || !p.pao_months) continue
    const [y, m, d] = p.opened_at.split("-").map(Number)
    const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + p.pao_months, d ?? 1))
    const expiresAt = dt.toISOString().slice(0, 10)
    const daysLeft = daysBetween(today, expiresAt)
    const state: PaoStatus["state"] = daysLeft < 0 ? "expired" : daysLeft <= 30 ? "expiring" : "ok"
    out.push({ product: p, expiresAt, daysLeft, state })
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft)
}

export function analyzeSkincare(opts: {
  products: SkincareProduct[]
  routines: RoutineWithSteps[]
  logs: SkincareLog[]
  today: string
}): { alerts: SkincareAlert[]; pao: PaoStatus[] } {
  const alerts: SkincareAlert[] = []
  const pao = computePaoStatuses(opts.products, opts.today)

  // 1. Conflitti per singolo slot (mattina / sera)
  let usesActiveInAnyRoutine = false
  let hasMorningSpf = false

  for (const r of opts.routines.filter((x) => x.is_active)) {
    const slotProducts = r.steps
      .map((s) => s.product)
      .filter((p): p is SkincareProduct => Boolean(p))
    const allActives = slotProducts.flatMap((p) => p.actives)

    const hasRetinoid = hasAny(allActives, RETINOID_RE)
    const hasAcid = hasAny(allActives, ACID_RE) || slotProducts.some((p) => p.category === "exfoliant")
    const hasBpo = hasAny(allActives, BPO_RE)
    const hasVitC = hasAny(allActives, VITC_RE)
    const hasCopper = hasAny(allActives, COPPER_RE)

    if (hasRetinoid || hasAcid || hasVitC) usesActiveInAnyRoutine = true
    if (r.slot === "am" && slotProducts.some((p) => p.category === "spf" || /spf|solare/i.test(p.name))) {
      hasMorningSpf = true
    }

    if (hasRetinoid && hasAcid) {
      alerts.push({
        id: `conflict-ret-acid-${r.slot}`,
        tone: "danger",
        title: `Conflitto nella routine ${r.slot.toUpperCase()}: Retinoide + Acidi AHA/BHA`,
        detail: "Usarli insieme nella stessa applicazione aumenta molto il rischio di irritazione e barriera compromessa. Alterna le sere (skin cycling).",
      })
    }
    if (hasRetinoid && hasBpo) {
      alerts.push({
        id: `conflict-ret-bpo-${r.slot}`,
        tone: "danger",
        title: `Conflitto nella routine ${r.slot.toUpperCase()}: Benzoil Perossido + Retinoide`,
        detail: "Il benzoil perossido può ossidare il retinolo riducendone l'efficacia e irritando la pelle: usa BPO al mattino e retinoide la sera.",
      })
    }
    if (hasVitC && (hasAcid || hasCopper)) {
      alerts.push({
        id: `conflict-vitc-${r.slot}`,
        tone: "warn",
        title: `Attenzione in ${r.slot.toUpperCase()}: Vitamina C pura con ${hasAcid ? "acidi esfolianti" : "peptidi di rame"}`,
        detail: "La combinazione nello stesso momento può irritare la pelle o ridurre la stabilità degli attivi: valuta di separarli tra AM e PM.",
      })
    }
  }

  // Anche controllo globale sui prodotti attivi se l'utente ha inserito prodotti ma nessuna routine con SPF AM
  if (usesActiveInAnyRoutine && opts.routines.some((r) => r.is_active && r.slot === "am") && !hasMorningSpf) {
    alerts.push({
      id: "missing-spf",
      tone: "warn",
      title: "Manca la protezione solare SPF al mattino",
      detail: "Usi retinoidi, esfolianti o vitamina C: applicare un SPF 30/50 ogni mattina protegge il collagene e previene macchie e irritazioni.",
    })
  }

  // 2. PAO scaduti o in scadenza
  for (const item of pao) {
    if (item.state === "expired") {
      alerts.push({
        id: `pao-exp-${item.product.id}`,
        tone: "danger",
        title: `Prodotto oltre il PAO: ${item.product.name}`,
        detail: `Aperto il ${item.product.opened_at} (${item.product.pao_months} mesi PAO): sostituiscilo per sicurezza ed efficacia.`,
      })
    } else if (item.state === "expiring") {
      alerts.push({
        id: `pao-soon-${item.product.id}`,
        tone: "info",
        title: `PAO in scadenza tra ${item.daysLeft} giorni: ${item.product.name}`,
        detail: `Scade il ${item.expiresAt}.`,
      })
    }
  }

  // 3. Irritazione ricorrente negli ultimi 7 giorni
  const from7 = shiftISO(opts.today, -7)
  const irrDays = opts.logs.filter((l) => l.log_date >= from7 && l.irritation).length
  if (irrDays >= 2) {
    alerts.push({
      id: "irritation-streak",
      tone: "danger",
      title: `Irritazione segnalata ${irrDays} volte negli ultimi 7 giorni`,
      detail: "Sospendi temporaneamente retinoidi ed esfolianti per 4–7 giorni e usa solo detergente delicato, crema barriera (ceramidi/pantenolo) e SPF.",
    })
  }

  return { alerts, pao }
}
