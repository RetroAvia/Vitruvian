/**
 * Prompt IA di Ricalibrazione Adattiva (Nota #7):
 * genera un prompt interattivo tarato su come sta andando realmente la vita
 * dell'utente (momento difficile / stress / esami vs periodo d'oro), incrociando
 * check-in, festività/periodi e dossier fisico/alimentare.
 */
import type { ActivePeriodContext } from "@/features/calendar/engine/holidays"
import { formatDate } from "@/lib/format"
import type { WellbeingCheckin } from "@/types/domain"

export const MOOD_TREND_LABELS: Record<WellbeingCheckin["mood_trend"], string> = {
  peak: "Periodo d'oro (massima spinta)",
  good: "Sta andando bene",
  steady: "Stabile / normale",
  tough: "Periodo difficile / stanco",
  overwhelmed: "Sovraccarico (esami / lavoro / stress)",
}

export function buildRecalibrationPrompt(opts: {
  latest: WellbeingCheckin | null
  periods: ActivePeriodContext | null
  snapshot: string
  name: string | null
}): string {
  const { latest, periods, snapshot, name } = opts
  const tough = latest && (latest.mood_trend === "tough" || latest.mood_trend === "overwhelmed" || (latest.stress_score ?? 0) >= 4)
  const peak = latest && (latest.mood_trend === "peak" || latest.mood_trend === "good")

  const checkinSummary = latest
    ? [
        `- Data check-in: ${formatDate(latest.checkin_date, "long")}`,
        `- Andamento generale: ${MOOD_TREND_LABELS[latest.mood_trend]}`,
        `- Punteggi (1–5): Dieta ${latest.diet_score ?? "—"}/5 · Allenamento ${latest.training_score ?? "—"}/5 · Energia ${latest.energy_score ?? "—"}/5 · Stress ${latest.stress_score ?? "—"}/5 · Sonno ${latest.sleep_score ?? "—"}/5`,
        latest.context_tags.length ? `- Contesto: ${latest.context_tags.join(", ")}` : null,
        latest.notes ? `- Note personali: ${latest.notes}` : null,
      ]
        .filter(Boolean)
        .join("\n")
    : "- Nessun check-in ancora salvato."

  const periodSummary = periods
    ? [
        periods.active.length ? `- Periodi/feste attivi oggi: ${periods.active.map((p) => `${p.label} (${p.start_date}→${p.end_date})`).join(", ")}` : null,
        periods.upcoming.length ? `- In arrivo entro 3 giorni: ${periods.upcoming.map((p) => `${p.label} (${p.start_date})`).join(", ")}` : null,
        periods.justEnded ? `- Appena concluso: ${periods.justEnded.label}` : null,
      ]
        .filter(Boolean)
        .join("\n")
    : ""

  const strategy = tough
    ? `STRATEGIA RICHIESTA (MOMENTO DIFFICILE / STRESS)
- L'obiettivo NON è la perfezione, ma NON far perdere il ritmo e proteggere risultati e serenità mentale.
- Fammi prima **5–7 domande brevi** per capire cosa mi sta pesando davvero (tempo, stanchezza mentale, organizzazione pasti, sonno o calo di motivazione).
- Dopo le mie risposte proponi una **ricalibrazione dolce e temporanea** (es. riduzione volume in palestra a 2–3 sedute essenziali o 40 min, pasti ancora più veloci/flessibili senza sensi di colpa, eventuale ritorno temporaneo a normocalorica).`
    : peak
      ? `STRATEGIA RICHIESTA (PERIODO POSITIVO / ALTA ENERGIA)
- Sfrutta il momento positivo per alzare l'asticella con intelligenza, senza bruciare il recupero.
- Fammi prima **5 domande mirate** per capire dove ho più margine (carichi, NEAT/passi, precisione proteica, qualità del sonno o distretti carenti).
- Dopo le mie risposte proponi piccoli upgrade motivanti e concreti per passare al livello successivo.`
      : `STRATEGIA RICHIESTA (CHECK-IN PERIODICO DI CALIBRAZIONE)
- Valuta se mantenere la rotta attuale o introdurre piccoli aggiustamenti sostenibili per le prossime 2 settimane.
- Fammi prima **5 domande mirate** su aderenza, fame, recupero e obiettivi imminenti (incluse eventuali feste/viaggi/esami).`

  return `Sei il coach personale di ${name ?? "questo atleta"} (preparatore atletico, nutrizionista sportivo e supporto alla continuità).

Ecco il mio check-in periodico e i miei dati reali aggiornati.

## CHECK-IN DI BENESSERE
${checkinSummary}
${periodSummary ? `\n## CALENDARIO E PERIODI\n${periodSummary}` : ""}

${strategy}

REGOLE DI RISPOSTA
- Tono umano, empatico, lucido e pratico (niente frasi fatte).
- Nella PRIMA risposta fermati alle domande (non generare ancora tabelle o JSON); quando ti rispondo, dammi il piano ricalibrato (e se serve modificare dieta o scheda in Vitruvian, preparami anche i rispettivi JSON \`vitruvian.diet.v1\` / \`vitruvian.training.v1\`).

## DOSSIER VITRUVIAN
${snapshot}`
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}
