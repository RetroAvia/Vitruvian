/** Prompt per l'IA esterna: piano alimentare del nutrizionista → JSON strutturato (Import fedele 1:1 o Perfeziona & Calibra). */
import { MEAL_SLOT_LABELS } from "@/config/constants"

export type BridgeMode = "faithful" | "optimize"

export function buildDietPrompt(opts: { mode?: BridgeMode; snapshot?: string } = {}): string {
  const mode = opts.mode ?? "faithful"
  const slots = Object.entries(MEAL_SLOT_LABELS)
    .map(([k, v]) => `${k} (${v})`)
    .join(", ")

  if (mode === "optimize") {
    return `Sei un nutrizionista sportivo d'élite. Ti allego la dieta/piano alimentare ricevuto dal professionista (PDF, foto o testo) E il dossier aggiornato dei miei dati reali dall'app Vitruvian (visita vs visita precedente, composizione corporea, analisi del sangue, allenamento e aderenza).

COMPITO (DUAL-STEP NELLA STESSA RISPOSTA)
1. **Audit & Calibrazione**: confronta la dieta ricevuta con il mio dossier (soprattutto miglioramenti/peggioramenti tra le ultime due visite, eventuali carenze/valori fuori range negli esami del sangue e fase di allenamento). Rispetta l'impostazione del nutrizionista, ma se trovi incongruenze caloriche, proteiche, di micronutrienti o timing migliorabili, ottimizzale con criterio clinico/sportivo.
2. **Audit delle Modifiche**: prima del JSON, scrivi un breve elenco puntato chiaro chiamato **Audit delle Modifiche** con ciò che hai confermato, ciò che hai calibrato e il motivo basato sui miei dati.
3. **Varianti & Ricettario del Piano**:
   - Su ogni pasto principale aggiungi 1–2 **varianti equicaloriche/equimacro** nel campo \`"alternatives"\` (stesse kcal e proteine ±5%).
   - Aggiungi nell'array \`"recipes"\` almeno 3 ricette **"quick"** (pronte in ≤ 15 minuti) e 2 ricette **"elaborate"** (più curate ma perfettamente in macro con la dieta).
4. **Output JSON**: chiudi con UN solo blocco \`\`\`json valido conforme allo schema \`vitruvian.diet.v1\`.

SCHEMA JSON OBBLIGATORIO
{
  "schema": "vitruvian.diet.v1",
  "name": "Nome del piano (es. Piano ottimizzato autunno 2026)",
  "professional": "Dott. …",
  "valid_from": "YYYY-MM-DD",
  "valid_to": null,
  "notes": "Indicazioni generali + sintesi calibrazioni effettuate",
  "targets": { "kcal": 2400, "protein_g": 155, "carbs_g": 270, "fat_g": 70, "fiber_g": 30 },
  "days": [
    {
      "day_of_week": null,
      "label": "Giorno di allenamento",
      "meals": [
        {
          "slot": "lunch",
          "label": "Pranzo",
          "time": "13:00",
          "notes": null,
          "alternatives": [
            {
              "title": "Alternativa veloce bowl riso e salmone",
              "kcal": 680,
              "notes": "Pronta in 10 min",
              "items": [
                { "food": "Riso basmati", "quantity": 90, "unit": "g", "kcal": 318, "protein_g": 7.5, "carbs_g": 70, "fat_g": 0.8 },
                { "food": "Salmone affumicato", "quantity": 120, "unit": "g", "kcal": 215, "protein_g": 24, "carbs_g": 0, "fat_g": 13 }
              ]
            }
          ],
          "items": [
            { "food": "Pasta integrale", "quantity": 100, "unit": "g", "kcal": 350, "protein_g": 13, "carbs_g": 67, "fat_g": 2.5, "fiber_g": 7, "alternative_group": null, "notes": null }
          ]
        }
      ]
    }
  ],
  "recipes": [
    {
      "title": "Porridge proteico lampo",
      "difficulty": "quick",
      "prep_minutes": 8,
      "meal_slot": "breakfast",
      "kcal": 420, "protein_g": 30, "carbs_g": 52, "fat_g": 9,
      "ingredients": [
        { "food": "Fiocchi d'avena", "quantity": 60, "unit": "g" },
        { "food": "Yogurt greco 0%", "quantity": 170, "unit": "g" }
      ],
      "steps": ["Cuoci l'avena con acqua o bevanda vegetale 3 minuti.", "Lascia intiepidire e mescola con yogurt greco e frutti di bosco."],
      "tags": ["veloce", "colazione"],
      "notes": null
    }
  ]
}

REGOLE
- slot: uno tra ${slots}.
- Numeri con il PUNTO decimale; kcal ≈ P×4 + C×4 + G×9.
- \`difficulty\` delle ricette: solo \`"quick"\` (≤15 min) o \`"elaborate"\`.

## DOSSIER PERSONALE (Vitruvian)
${opts.snapshot?.trim() || "Nessun dossier caricato: calibra in base al documento allegato."}`
  }

  return `Sei un assistente esperto di nutrizione che trasforma piani alimentari (PDF, foto o testo) in dati strutturati.

COMPITO
Leggi il piano alimentare allegato ed estrai giorni, pasti, alimenti con grammature e valori nutrizionali.

FORMATO DI USCITA — OBBLIGATORIO
Rispondi SOLO con un oggetto JSON valido, senza testo prima o dopo e senza commenti. Puoi racchiuderlo in un blocco \`\`\`json.

{
  "schema": "vitruvian.diet.v1",
  "name": "Piano ottobre 2026",
  "professional": "Dott. …",
  "valid_from": "YYYY-MM-DD",
  "valid_to": null,
  "notes": "Indicazioni generali del nutrizionista",
  "targets": { "kcal": 2600, "protein_g": 160, "carbs_g": 300, "fat_g": 80, "fiber_g": 30 },
  "days": [
    {
      "day_of_week": null,
      "label": "Giorno tipo",
      "meals": [
        {
          "slot": "breakfast",
          "label": "Colazione",
          "time": "07:30",
          "notes": null,
          "alternatives": [],
          "items": [
            { "food": "Fiocchi d'avena", "quantity": 60, "unit": "g", "kcal": 225, "protein_g": 8.1, "carbs_g": 36.6, "fat_g": 4.2, "fiber_g": 6, "alternative_group": null, "notes": null },
            { "food": "Pane integrale", "quantity": 80, "unit": "g", "kcal": 194, "protein_g": 7.4, "carbs_g": 33.8, "fat_g": 2.3, "fiber_g": 5.4, "alternative_group": 1, "notes": null },
            { "food": "Fette biscottate integrali", "quantity": 50, "unit": "g", "kcal": 186, "protein_g": 6.0, "carbs_g": 34.0, "fat_g": 3.0, "fiber_g": 4.5, "alternative_group": 1, "notes": null }
          ]
        }
      ]
    }
  ],
  "recipes": []
}

STRUTTURA DEI GIORNI
- Stesso menu tutti i giorni → un solo giorno con "day_of_week": null e "label": "Giorno tipo".
- Menu diverso per giorno della settimana → un giorno per ciascuno con "day_of_week" da 1 (lunedì) a 7 (domenica).
- Giorni a tipologia (es. allenamento / riposo, giorno A / giorno B) → un giorno per tipologia con "day_of_week": null e "label" descrittiva.

CAMPI
- slot: uno tra ${slots}.
- time: orario indicativo "HH:MM" se presente, altrimenti null.
- quantity + unit: grammatura dell'alimento ("g", "ml", "pz", "cucchiaio"…). Se il piano indica solo "a piacere" usa quantity null e scrivilo in notes.
- alternative_group: gli alimenti alternativi tra loro ("oppure", "in alternativa") nello stesso pasto hanno lo STESSO numero (1, 2, 3…); gli alimenti fissi hanno null. Metti per prima l'opzione principale.
- alternatives (facoltativo): se il nutrizionista indica varianti complete di un pasto, inseriscile come { "title", "kcal", "items": [...] }.
- targets: obiettivi giornalieri SOLO se dichiarati nel piano, altrimenti null nei singoli campi.

VALORI NUTRIZIONALI
1. Se il piano riporta calorie e macronutrienti degli alimenti, usali.
2. Altrimenti STIMALI per la quantità indicata usando tabelle di composizione standard (CREA/INRAN o USDA), valori a crudo salvo diversa indicazione, e aggiungi in "notes" del piano: "valori nutrizionali stimati".
3. Coerenza: kcal ≈ proteine×4 + carboidrati×4 + grassi×9 (tolleranza 10%).
4. Numeri con il PUNTO decimale, senza unità; massimo una cifra decimale.

REGOLE
- Date in formato YYYY-MM-DD; se assenti null.
- Non inventare alimenti o pasti che non sono nel piano.
- Condimenti indicati a parte (olio, sale…) vanno come alimenti nel pasto in cui sono indicati; se sono indicati "per la giornata", inseriscili nel pasto principale e spiegalo in notes.`
}
