# Vitruvian — Project Guide

> **Cos'è questo file**: Riferimento operativo sintetico per sviluppare, verificare e rilasciare **Vitruvian v2** (Health, Body Composition, Training, Nutrition, Skincare & Mind-Body OS PWA privata).

## Stack & Deployment
- **Frontend**: Next.js 16 (App Router, `src/proxy.ts`), React 19.2, TypeScript strict, Tailwind CSS v4, Radix UI / shadcn, Recharts v3, Lucide SVG.
- **State & Local-First Light**: TanStack Query v5 con persistenza **IndexedDB asincrona** (`src/core/offline/idb.ts`, `src/lib/local-cache.ts`, migrazione automatica da `localStorage` legacy, TTL 7gg, scoped per `userId`), **Universal Idempotent Outbox** (`src/core/offline/outbox.ts` + `UniversalOutboxProvider`), Zustand (`vitruvian-ui` v2 con accenti normalizzati e `dashboardContext`), Supabase (Postgres + Auth + MFA `aal2` + RLS + Storage privato).
- **Deploy**: GitHub `RetroAvia/Vitruvian` → Vercel (`prj_vt64DgWW0H1O5JfulzByPwsViTaO`, regione `fra1`). Push su `main` con `git -c http.sslBackend=openssl push origin main`.
- **PWA**: `public/sw.js` (incrementare `VERSION` ad ogni release con asset/shell cambiati; `v16` corrente, warm dei 6 Hub principali), `<meta name="color-scheme">` + `<meta name="theme-color">` sincronizzato live da `ThemeColorSync` (`#F7F8FA` / `#090B0E`).

## Mente/Studio Pro, Diario dei Sogni, AI Bridge 2.0, Push Condizionali & Diagnostica (v2 Fase 6)
- **Diario dei Sogni (Dream Journal)**: tab `Sogni` (`/mind?tab=dreams`), tabella privata `dream_journal_entries` (`supabase/migrations/20261231000001_dream_journal.sql`, fallback `localStorage` zero-downtime `vitruvian:dreams:<userId>`, **nessun push su ArachnoForge/Hub**), engine puro `src/features/mental/engine/dreams.ts` (join dinamico Sonno/HRV + Check-in giorno/sera prima + tag ricorrenti 30gg, prompt Gemini pronto, import euristico spunti, alert morbido non-scoring su Readiness e `VitruvianStateCard`), ponte 5s verso `Pensieri CBT` (`linked_context: "dream:<id>"`), `DreamPatternsCard` in `Trend & Analisi` e inclusione in Backup JSON.
- **Mente & Studio Pro**: `meditation.ts` spezzato con preset estratti in `meditation-presets.ts` (re-export retrocompatibili al 100%), nuovi protocolli `Pre-Workout Priming` e `Pre-Sleep Down-Regulation`, `QuickCbtCard` (riformulazione CBT 15s) e `StudyTrainingPanel` (incrocio carico studio ↔ palestra 14gg).
- **AI Bridge / Coach 2.0 (€0/mese)**: `extract-json.ts` con riparazione tollerante (commenti `//`, markdown fences annidate, smart quotes, trailing comma), 4 Dossier compatti 1-click (`coach-scenarios.ts`) e `BridgeDiffPreview` in `DietBridge` e `TrainingBridge`.
- **Push Condizionali & Diagnostica Salute**: `/api/push/reminders` salta automaticamente `supplements` e `skincare` se già completati nella giornata; `HealthDiagnosticsCard` in `HealthConnectCard` mostra matrice completezza 14gg e rilevatore metriche mancanti.

## Corpo/Clinico Pro & Correlazioni N=1 (v2 Fase 5)
- **Correlazioni Personali N=1**: `src/features/trends/engine/n1-correlations.ts` (Pearson `r` & Spearman `rho`, lag-0/lag-1, soglia rigorosa `n >= 14`, `|r| >= 0.30`, `p <= 0.05`, disclaimer causale) + `N1CorrelationsCard` in `/trends`.
- **Progress Photos Pro**: BIA Delta Strip (`Δ Peso`, `Δ MG%`, `Δ FFM`, `Δ Vita`) in `before-after-slider.tsx` + `ghost-camera-dialog.tsx` (Ghost Overlay di allineamento rispetto alla foto precedente, EXIF sempre rimossi da `image-process.ts`).
- **Range Ottimali Atletici & Report 2.0**: `src/features/labs/engine/optimal-ranges.ts` + toggle `Clinico / Ottimale Atletico` in `/labs`; `report-view.tsx` aggiornato con filtri sezioni stampabili, TDEE reale adattivo, esami ottimali e mesociclo attivo.

## Hub Nutrizione Pro (v2 Fase 4)
- **Checklist Decomposta & Lazy Catalog**: `meal-checklist.tsx` spezzato in `checklist/meal-done-editor.tsx`, `checklist/meal-swap-editor.tsx`, `checklist/meal-extra-section.tsx` con dynamic import di `FoodPicker` e `food-catalog.ts` (44 KB).
- **TDEE Reale Adattivo & EMA Trend Weight**: `src/features/nutrition/engine/adaptive-tdee.ts` + `AdaptiveTdeeCard` (stima su delta peso EMA + kcal registrate + confidenza `Alta/Media/Bassa`).
- **Editor Piano In-App, Pasti 1-Tap & Barcode Scanner**: `diet-plan-editor-dialog.tsx` (edit diretto `meal_items`), `api/saved-meals.ts` (`20261230000004_nutrition_saved_and_hydration.sql`, fallback zero-downtime), `/api/nutrition/barcode` (proxy sicuro server-side Open Food Facts, CSP intatta) + `barcode-scanner-dialog.tsx`.
- **Idratazione/Caffeina & Ponte Micronutrienti**: `hydration-periworkout-card.tsx` (target ON/OFF, alert cutoff caffeina) + `micronutrient-bridge.ts` (incrocio menu ↔ integratori ↔ esami del sangue).

## Vitruvian State 0–100 & Routine Unificata (v2 Fase 3)
- **Motore Vitruvian State 0–100**: `src/features/dashboard/engine/vitruvian-state.ts` unifica 5 pilastri (Sonno & HRV, Recupero Muscolare, Mente & Stress, Nutrizione & Caffeina, Carico Cognitivo) con re-weighting automatico e breakdown causale esplicito (`VitruvianStateCard` su Dashboard `Oggi`).
- **Routine Giornaliera Unificata**: `src/features/dashboard/components/unified-routine-card.tsx` integra in una sola card AM / Pre-Post WO / PM integratori, skincare (con alert conflitti/PAO), check-in mentale 15s e trigger respirazione.
- **Integratori Decomposti + Scorte**: `supplements-view.tsx` spezzato in `supplement-checklist-section.tsx`, `supplement-stock-card.tsx`, `supplement-totals-section.tsx`, `supplement-catalog-section.tsx` + motore `stock.ts` e store locale `stock-store.ts` (`20261230000003_supplement_stock.sql`, fallback zero-downtime, alert `<= 7 gg`).

## Hub Allenamento Pro (v2 Fase 2)
- **Workout Player 2.0 Decomposto**: `workout-player.tsx` orchestratore snello con `player-header.tsx` (riordino esercizi al volo `<`/`>`), `player-exercise-stage.tsx` (badge superserie abbinate, note setup personali persistenti in `exercise-cues-store.ts`, banner adattamento recupero **strettamente opt-in** con controllo manuale 100%, telemetria Pro via `useExperienceTier().isPro`), `player-set-list.tsx` (micro-ritocco carico `−2,5/+2,5 kg` sulla serie attiva) e `player-session-footer.tsx`.
- **Recupero Muscolare % & Mappa Corporea**: `src/features/training/engine/muscle-fatigue.ts` calcola % recupero live (0–100%, decadimento 40–68h per taglia muscolare, scarico ×0.45, modificatore sonno/HRV) → modalità `Recupero` su `BodyMap` (`/body`) + `MuscleRecoveryCard` in `/training`.
- **Mesocicli Periodizzati**: `src/features/training/engine/mesocycle.ts` + `src/features/training/api/mesocycles.ts` (migrazione `20261230000002_training_mesocycles_and_custom_exercises.sql`, fallback `localStorage` zero-downtime `42P01`/`PGRST205`/`42703`) + `mesocycle-card.tsx` (Accumulo → Intensificazione → Picco → Scarico + report fine blocco con delta e1RM e confronto blocco precedente).
- **Libreria Esercizi Pro**: `src/features/training/api/custom-exercises.ts` (esercizi personali illimitati con RLS + fallback `localStorage`) + `src/features/training/engine/rep-range-prs.ts` (matrice PR `1/3/5/8/10/12RM` + grafico duale SVG Volume vs e1RM).

## Architettura Query, Esperienza & Prestazioni
- **6 Hub & Route Preservation**: `src/config/nav.ts` organizza le 19 route esistenti in 6 Hub (`Oggi`, `Allenamento`, `Nutrizione`, `Corpo & Salute`, `Mente & Cura`, `Coach & Dati`) con `HubSubNav` route-backed (`<nav>` + `<Link aria-current="page">`, mai ARIA `tablist`), breadcrumb 2 livelli in `Topbar` e dock mobile 4 Hub + `Esplora`.
- **Dashboard "Oggi" Adattiva**: `src/features/dashboard/engine/day-context.ts` adatta ordine e priorità tra `Mattina`, `Palestra` (anche automatica se c'è un allenamento attivo) e `Sera`, con override pill `Auto · Mattina · Palestra · Sera` e split lazy `Focus Oggi` / `Biometria & Grafici`.
- **Experience Tier per Account**: `profiles.experience_mode` (`20261230000001_profile_experience_mode.sql`, con fallback `42703` retrocompatibile) gestito da `src/core/experience/use-experience-tier.ts`, `<ProOnly>` e `<GuidedOnly>`.
- **Canonical Query Keys (Zero Duplicate Fetch & Zero Truncation)**:
  - `useHealthDays(days)`: fetch canonico `90` giorni su `queryKeys.health.days(90)`, slicing via `select`.
  - `useSkincareLogs(limit)`: fetch canonico `30` righe su `queryKeys.skincare.logs`, slicing via `select`.
  - `useMentalDailyLogs`, `useThoughtJournal`, `useRegulationSessions`, `useCognitiveDailyLoad`: chiavi canoniche (`60` / `80` / `40` / `60`) con slicing via `select`.
  - `DailyCoachCard`: condivide `useMealLogs(from30)` con `TodayCard`, `ExecutionScoreCard` e `useHealthContext`.
- **Dynamic Imports**: Recharts, `BodyMapCard`, la vista analitica `Biometria & Grafici` su `/dashboard` e i pannelli secondari di `/training`, `/mind`, `/trends`, `/labs` usano `next/dynamic(..., { ssr: false })`.
- **Modern Web Platform**: Preferire `.toSorted()`, `.toReversed()`, `.findLast()` e `AbortSignal.timeout(ms)`. `scrollbar-color` con fallback `@supports not (scrollbar-color: auto)` (senza transizioni su `scrollbar-color`), `accent-color: var(--primary)`.

## Design System & Invarianti UX/Sicurezza
- **Precision Biometric (Whoop × Linear × Oura)**: dark OLED `#090B0E` / `#11141A` / `#171B23` e porcellana light `#F7F8FA` / `#FFFFFF`, **zero `backdrop-filter` sulle card di contenuto** (blur leggero solo su nav/popover/pillole fisse), 3 accenti discreti (`precision_teal`, `titanium_amber`, `clinical_emerald` con normalizzazione automatica dai 5 ID legacy) + accenti di dominio semantici fissi (`--domain-training`, `--domain-nutrition`, `--domain-body`, `--domain-mind`, `--domain-coach`).
- **Zero Raw UI Emojis in JSX**: `<Emoji e={...} />` risolve icone vettoriali Lucide tramite `src/components/shared/emoji-map.ts`; usare solo icone SVG in tutto il markup `src/**/*.tsx`.
- **Sicurezza (non negoziabile)**: Mantenere gate `proxy.ts` + `AppLayout` (`aal2` MFA), CSP in produzione (`next.config.ts`), `clearLocalData()` al logout (svuota `localStorage`, IndexedDB `kv`+`outbox`, `useUiStore` e cache SW), rate-limit API e HMAC bridge. Non toccare `README.md`.

## Verifica Pre-Rilascio
```powershell
npm run typecheck; npm run lint; npx vitest run; npm run build
```
Per i test E2E smoke Playwright (`e2e/critical-flows.spec.ts`):
```powershell
npm run test:e2e
```
