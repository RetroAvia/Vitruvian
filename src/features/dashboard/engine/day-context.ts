export type ResolvedDayContext = "morning" | "training" | "evening"
export type DayContextPreference = "auto" | ResolvedDayContext

export const DAY_CONTEXT_META: Record<
  DayContextPreference,
  { label: string; hint: string }
> = {
  auto: { label: "Auto", hint: "Si adatta all'orario o alla sessione attiva" },
  morning: { label: "Mattina", hint: "Check-in mentale, piano e priorità" },
  training: { label: "Palestra", hint: "Allenamento, coach e carico settimanale" },
  evening: { label: "Sera", hint: "Chiusura giornata, recupero e mente" },
}

export const DAY_CONTEXT_OPTIONS: DayContextPreference[] = ["auto", "morning", "training", "evening"]

/**
 * Risolve il contesto operativo della Dashboard "Oggi".
 * - Override manuale: restituisce sempre la scelta dell'utente.
 * - Auto: priorità assoluta se c'è una sessione allenamento in corso; altrimenti fasce orarie.
 */
export function resolveDayContext(
  pref: DayContextPreference,
  hour: number,
  opts?: { hasActiveWorkout?: boolean },
): ResolvedDayContext {
  if (pref !== "auto") return pref
  if (opts?.hasActiveWorkout) return "training"
  if (hour < 12) return "morning"
  if (hour < 19) return "training"
  return "evening"
}
