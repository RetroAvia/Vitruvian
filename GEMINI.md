# Vitruvian — Project Guide

> **Cos'è questo file**: Riferimento operativo sintetico per sviluppare, verificare e rilasciare **Vitruvian** (Health, Body Composition, Training, Nutrition, Skincare & Mind-Body OS PWA privata).

## Stack & Deployment
- **Frontend**: Next.js 16 (App Router, `src/proxy.ts`), React 19.2, TypeScript strict, Tailwind CSS v4, Radix UI / shadcn, Recharts v3, Lucide SVG.
- **State & Data**: TanStack Query v5 (`localStorage` persistence scoped per `userId`), Zustand (`vitruvian-ui` palette/mode/coach preferences), Supabase (Postgres + Auth + MFA `aal2` + RLS + Storage privato).
- **Deploy**: GitHub `RetroAvia/Vitruvian` → Vercel (`prj_vt64DgWW0H1O5JfulzByPwsViTaO`, regione `fra1`). Push su `main` con `git -c http.sslBackend=openssl push origin main`.
- **PWA**: `public/sw.js` (incrementare `VERSION` ad ogni release con asset/shell cambiati; `v10` corrente), `<meta name="theme-color">` sincronizzato live da `ThemeColorSync`.

## Architettura Query & Prestazioni
- **Canonical Query Keys (Zero Duplicate Fetch & Zero Truncation)**:
  - `useHealthDays(days)`: fetch canonico `90` giorni su `queryKeys.health.days(90)`, slicing via `select`.
  - `useSkincareLogs(limit)`: fetch canonico `30` righe su `queryKeys.skincare.logs`, slicing via `select`.
  - `useMentalDailyLogs`, `useThoughtJournal`, `useRegulationSessions`, `useCognitiveDailyLoad`: chiavi canoniche (`60` / `80` / `40` / `60`) con slicing via `select`.
  - `DailyCoachCard`: condivide `useMealLogs(from30)` con `TodayCard`, `ExecutionScoreCard` e `useHealthContext`.
- **Dynamic Imports**: Recharts, `BodyMapCard` e i pannelli secondari di `/training`, `/mind`, `/trends`, `/labs` usano `next/dynamic(..., { ssr: false })`.
- **Modern Web Platform**: Preferire `.toSorted()`, `.toReversed()`, `.findLast()` e `AbortSignal.timeout(ms)` (mantenere `modern-web-guidance legacy-scan src` a `0` finding).

## Design System & Invarianti UX/Sicurezza
- **Zero Raw UI Emojis in JSX**: `<Emoji e={...} />` risolve icone vettoriali Lucide tramite `src/components/shared/emoji-map.ts`; usare solo icone SVG in tutto il markup `src/**/*.tsx`.
- **Temi & Accessibilità**: Design system **Apple Spatial Glass** adattivo (Chiaro/Scuro/Auto, stile Room-OS: vetro smerigliato, bordo speculare 1px, sfondo radiale silenzioso, navigazione a 2 livelli con sezioni collassabili + dock mobile `Esplora` e Quick Actions 1-tap su `/dashboard`), 5 palette (`equilibrio`, `obsidian_gold`, `botanical`, `nordic_coral`, `cyber_cyan`), `ThemeColorSync`, indicatori tab geometrici WCAG 1.4.1 (`::after` + `forced-colors: Highlight`) e scorciatoie `Ctrl/⌘ + K` e `/`.
- **Sicurezza (non negoziabile)**: Mantenere gate `proxy.ts` + `AppLayout` (`aal2` MFA), CSP in produzione (`next.config.ts`), `clearLocalData()` al logout, rate-limit API e HMAC bridge. Non toccare `README.md`.

## Verifica Pre-Rilascio
```powershell
npm run typecheck; npm run lint; npx vitest run; npm run build
```
