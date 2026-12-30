# Vitruvian — Project Guide

> **Cos'è questo file**: Riferimento operativo sintetico per sviluppare, verificare e rilasciare **Vitruvian v2** (Health, Body Composition, Training, Nutrition, Skincare & Mind-Body OS PWA privata).

## Stack & Deployment
- **Frontend**: Next.js 16 (App Router, `src/proxy.ts`), React 19.2, TypeScript strict, Tailwind CSS v4, Radix UI / shadcn, Recharts v3, Lucide SVG.
- **State & Local-First**: TanStack Query v5 + **IndexedDB async** (`src/core/offline/idb.ts`, `src/lib/local-cache.ts`, TTL 7gg, scoped `userId`), **Universal Idempotent Outbox** (`src/core/offline/outbox.ts`), Zustand (`vitruvian-ui` v2), Supabase (Postgres + Auth + MFA `aal2` + RLS + Storage privato).
- **Deploy**: GitHub `RetroAvia/Vitruvian` → Vercel (`prj_vt64DgWW0H1O5JfulzByPwsViTaO`, `fra1`). Push `main` con `git -c http.sslBackend=openssl push origin main`.
- **PWA**: `public/sw.js` (`v16`, warm 6 Hub principali), `ThemeColorSync` (`#F7F8FA` / `#090B0E`).

## Integrazione Ecosistema & Google Calendar Live (v2.1)
- **Adaptive Protocol Calendar-Aware** (`src/features/dashboard/engine/adaptive-protocol.ts`, `adaptive-protocol-card.tsx`): consuma `GET http://127.0.0.1:3131/api/calendar/context` (autorizzato in CSP `connect-src` su `next.config.ts`) per rilevare sessioni `Palestra` pianificate da Muse/Google Calendar, suggerire la migliore finestra libera (`>= 45m`), segnalare giornate dense (`>= 7h`) e offrire 1-clic `Pianifica` (`buildGoogleCalendarWorkoutUrl`) + `Sincronizza Stanza`.
- **Bridge**: `/api/bridge/snapshot` espone `adaptive_protocol` + metriche read-only con Bearer `OS_BRIDGE_SECRET` per Personal OS.

## Fasi Funzionali (v2)
- **Fase 6 — Mente/Studio Pro, Sogni, AI Bridge 2.0 & Diagnostica**: tab `Sogni` (`/mind?tab=dreams`, tabella `dream_journal_entries`, fallback `localStorage`, engine `dreams.ts`, ponte `Pensieri CBT`); `meditation.ts` + `meditation-presets.ts`; `QuickCbtCard` e `StudyTrainingPanel` (14gg); `extract-json.ts` tollerante + `coach-scenarios.ts` + `BridgeDiffPreview`; push condizionali (`/api/push/reminders`); `HealthDiagnosticsCard`.
- **Fase 5 — Corpo/Clinico Pro & Correlazioni N=1**: `n1-correlations.ts` (Pearson/Spearman, `n >= 14`, `|r| >= 0.30`, `p <= 0.05`) + `N1CorrelationsCard` (`/trends`); `before-after-slider.tsx` BIA Delta Strip + `ghost-camera-dialog.tsx` (EXIF rimossi); `optimal-ranges.ts` (`/labs` toggle Clinico/Ottimale); `report-view.tsx` stampabile.
- **Fase 4 — Hub Nutrizione Pro**: `meal-checklist.tsx` decomposta + dynamic import `FoodPicker`; `adaptive-tdee.ts` + `AdaptiveTdeeCard`; `diet-plan-editor-dialog.tsx`; `api/saved-meals.ts`; `/api/nutrition/barcode` (Open Food Facts server-side); `hydration-periworkout-card.tsx` + `micronutrient-bridge.ts`.
- **Fase 3 — Vitruvian State 0–100 & Routine Unificata**: `vitruvian-state.ts` (5 pilastri pesati con re-weighting, `VitruvianStateCard`); `unified-routine-card.tsx` (AM/Pre-Post WO/PM); `supplements-view.tsx` decomposta + `stock.ts` (`<= 7 gg`).
- **Fase 2 — Allenamento Pro**: `workout-player.tsx` decomposto (`player-header`, `player-exercise-stage`, `player-set-list`, `player-session-footer`); `muscle-fatigue.ts` (mappa `Recupero` 0–100%); `mesocycle.ts` (Accumulo→Intensificazione→Picco→Scarico); `custom-exercises.ts` + `rep-range-prs.ts`.

## Architettura Query, UX & Prestazioni
- **6 Hub**: `src/config/nav.ts` organizza 19 route (`Oggi`, `Allenamento`, `Nutrizione`, `Corpo & Salute`, `Mente & Cura`, `Coach & Dati`) con `HubSubNav` route-backed, breadcrumb 2 livelli e dock mobile.
- **Dashboard "Oggi"**: `day-context.ts` adatta ordine tra `Mattina`, `Palestra`, `Sera` (`Auto · Mattina · Palestra · Sera`) + split lazy `Focus Oggi` / `Biometria & Grafici`.
- **Experience Tier**: `profiles.experience_mode` (`use-experience-tier.ts`, `<ProOnly>`, `<GuidedOnly>`).
- **Canonical Query Keys**: `useHealthDays(90)`, `useSkincareLogs(30)`, `useMentalDailyLogs(60)`, `useThoughtJournal(80)`, `useRegulationSessions(40)`, `useCognitiveDailyLoad(60)` con slicing via `select`; `DailyCoachCard` condivide `useMealLogs(from30)`.
- **Dynamic Imports**: Recharts, `BodyMapCard`, vista `Biometria & Grafici` e pannelli secondari usano `next/dynamic(..., { ssr: false })`.
- **Modern Web**: `.toSorted()`, `.toReversed()`, `.findLast()`, `AbortSignal.timeout(ms)`, `scrollbar-color` con fallback `@supports`.

## Design System & Sicurezza
- **Precision Biometric**: OLED `#090B0E`/`#11141A`/`#171B23`, light `#F7F8FA`/`#FFFFFF`, **zero `backdrop-filter` sulle card di contenuto**, 3 accenti (`precision_teal`, `titanium_amber`, `clinical_emerald`) + accenti dominio semantici.
- **Zero Raw UI Emojis**: `<Emoji e={...} />` risolve Lucide via `emoji-map.ts`; solo icone SVG in JSX.
- **Sicurezza**: gate `proxy.ts` + `AppLayout` (`aal2` MFA), CSP strict (`next.config.ts`), `clearLocalData()` al logout (pulisce `localStorage`, IDB, store e SW), rate-limit API e HMAC bridge. Non toccare `README.md`.

## Verifica Pre-Rilascio
```powershell
npm run typecheck; npm run lint; npx vitest run; npm run build
npm run test:e2e
```
