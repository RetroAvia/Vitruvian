-- =============================================================================
--  VITRUVIAN · Migrazione 20261230000002 — Mesocicli & Esercizi Personalizzati
--
--  1. `public.training_mesocycles`: blocchi periodizzati (3–12 settimane) con
--     obiettivo, settimana di scarico e stato ('active' | 'completed' | 'archived').
--  2. `public.custom_exercises`: libreria illimitata di esercizi personali
--     dell'utente (muscolo primario/secondari, pattern, attrezzatura, cue).
--  3. Trigger `updated_at`, validazione date, RLS owner + policy restrittiva
--     MFA `aal2` identica a `20261221000001_mental_wellness_and_bridge.sql`.
--
--  Completamente idempotente.
-- =============================================================================
begin;

create table if not exists public.training_mesocycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid null references public.training_plans(id) on delete set null,
  name text not null,
  goal text not null default 'hypertrophy'
    check (goal in ('hypertrophy', 'strength', 'recomp', 'fat_loss', 'peak')),
  weeks_total integer not null default 6
    check (weeks_total between 3 and 12),
  deload_week integer null
    check (deload_week is null or deload_week between 2 and 12),
  start_date date not null,
  end_date date null,
  status text not null default 'active'
    check (status in ('active', 'completed', 'archived')),
  notes text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_training_mesocycles_user_status
  on public.training_mesocycles (user_id, status, start_date desc);

create table if not exists public.custom_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null,
  name text not null,
  muscle_primary text null,
  muscles_secondary text[] not null default '{}',
  pattern text not null default 'isolation',
  equipment text null,
  cues text[] not null default '{}',
  notes text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, code)
);

create index if not exists idx_custom_exercises_user_name
  on public.custom_exercises (user_id, name);

do $$
declare
  t text;
begin
  drop trigger if exists tg_training_mesocycles_updated_at on public.training_mesocycles;
  create trigger tg_training_mesocycles_updated_at
    before update on public.training_mesocycles
    for each row execute function public.tg_set_updated_at();

  drop trigger if exists tg_custom_exercises_updated_at on public.custom_exercises;
  create trigger tg_custom_exercises_updated_at
    before update on public.custom_exercises
    for each row execute function public.tg_set_updated_at();

  drop trigger if exists tg_training_mesocycles_start_date on public.training_mesocycles;
  create trigger tg_training_mesocycles_start_date
    before insert or update on public.training_mesocycles
    for each row execute function public.tg_validate_date_column('start_date');

  foreach t in array array['training_mesocycles', 'custom_exercises']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);

    execute format('drop policy if exists %I on public.%I', t || '_owner_all', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_owner_all', t
    );

    execute format('drop policy if exists mfa_required on public.%I', t);
    execute format($p$
      create policy mfa_required on public.%I
        as restrictive for all to authenticated
        using (
          array[(select auth.jwt() ->> 'aal')] <@ (
            select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
              from auth.mfa_factors where user_id = (select auth.uid()) and status = 'verified'
          )
        )
        with check (
          array[(select auth.jwt() ->> 'aal')] <@ (
            select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
              from auth.mfa_factors where user_id = (select auth.uid()) and status = 'verified'
          )
        )
    $p$, t);
  end loop;
end $$;

commit;
