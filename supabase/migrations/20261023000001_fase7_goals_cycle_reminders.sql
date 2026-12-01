-- =============================================================================
--  VITRUVIAN · Migrazione 0018 (Fase 7) — Obiettivi Esercizi, Pasti Extra,
--                                          Promemoria Opt-in & Ciclo Opzionale
--
--  1. public.exercise_goals (target forza/1RM per esercizio)
--  2. public.extra_meals (pasti liberi / extra giornalieri)
--  3. public.reminder_preferences (promemoria push opt-in)
--  4. profiles.cycle_tracking_enabled, cycle_last_start, cycle_length_days
--  Tutte le tabelle hanno RLS owner + policy restrittiva MFA aal2 inline.
-- =============================================================================
begin;

-- 1. Obiettivi di forza per singolo esercizio
create table if not exists public.exercise_goals (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_code    text not null,
  exercise_name    text not null,
  target_weight_kg numeric(6,2),
  target_reps      smallint check (target_reps is null or target_reps between 1 and 200),
  target_e1rm      numeric(7,2),
  deadline         date,
  notes            text,
  achieved_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, exercise_code)
);

create index if not exists idx_exercise_goals_user on public.exercise_goals (user_id);

drop trigger if exists tg_exercise_goals_updated on public.exercise_goals;
create trigger tg_exercise_goals_updated before update on public.exercise_goals
  for each row execute function public.tg_set_updated_at();

alter table public.exercise_goals enable row level security;

drop policy if exists exercise_goals_owner_all on public.exercise_goals;
create policy exercise_goals_owner_all on public.exercise_goals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists exercise_goals_mfa_required on public.exercise_goals;
create policy exercise_goals_mfa_required on public.exercise_goals
  as restrictive for all to authenticated
  using (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  )
  with check (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  );

-- 2. Pasti extra / pasto libero giornaliero
create table if not exists public.extra_meals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  log_date     date not null default current_date,
  label        text not null,
  est_kcal     integer check (est_kcal is null or est_kcal between 0 and 6000),
  is_free_meal boolean not null default true,
  notes        text,
  created_at   timestamptz not null default now()
);

create index if not exists idx_extra_meals_user_date on public.extra_meals (user_id, log_date desc);

drop trigger if exists tg_extra_meals_date on public.extra_meals;
create trigger tg_extra_meals_date before insert or update on public.extra_meals
  for each row execute function public.tg_validate_date_column('log_date');

alter table public.extra_meals enable row level security;

drop policy if exists extra_meals_owner_all on public.extra_meals;
create policy extra_meals_owner_all on public.extra_meals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists extra_meals_mfa_required on public.extra_meals;
create policy extra_meals_mfa_required on public.extra_meals
  as restrictive for all to authenticated
  using (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  )
  with check (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  );

-- 3. Preferenze promemoria push opt-in
create table if not exists public.reminder_preferences (
  user_id             uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  supplements_evening boolean not null default false,
  supplements_hour    smallint not null default 21 check (supplements_hour between 6 and 23),
  skincare_pm         boolean not null default false,
  skincare_hour       smallint not null default 22 check (skincare_hour between 6 and 23),
  checkin_due         boolean not null default false,
  updated_at          timestamptz not null default now()
);

drop trigger if exists tg_reminder_preferences_updated on public.reminder_preferences;
create trigger tg_reminder_preferences_updated before update on public.reminder_preferences
  for each row execute function public.tg_set_updated_at();

alter table public.reminder_preferences enable row level security;

drop policy if exists reminder_preferences_owner_all on public.reminder_preferences;
create policy reminder_preferences_owner_all on public.reminder_preferences
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists reminder_preferences_mfa_required on public.reminder_preferences;
create policy reminder_preferences_mfa_required on public.reminder_preferences
  as restrictive for all to authenticated
  using (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  )
  with check (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  );

-- 4. Tracciamento opzionale ciclo mestruale su profilo
alter table public.profiles
  add column if not exists cycle_tracking_enabled boolean not null default false,
  add column if not exists cycle_last_start date,
  add column if not exists cycle_length_days smallint not null default 28;

alter table public.profiles
  drop constraint if exists profiles_cycle_length_check;

alter table public.profiles
  add constraint profiles_cycle_length_check
  check (cycle_length_days between 21 and 45);

commit;
