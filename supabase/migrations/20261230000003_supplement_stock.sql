-- Vitruvian v2 · Phase 3: Additive optional columns for supplement pack/stock tracking
-- Zero-downtime safe: app works fully via user-scoped localStorage before running this migration.

alter table public.supplements
  add column if not exists servings_remaining numeric,
  add column if not exists servings_per_pack numeric;

comment on column public.supplements.servings_remaining is 'Dosi residue stimate nella confezione corrente (opzionale).';
comment on column public.supplements.servings_per_pack is 'Numero totale di dosi per confezione piena (opzionale).';
