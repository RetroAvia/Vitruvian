-- =============================================================================
--  VITRUVIAN · Migrazione 0016 (Fase 4) — Check-in Periodico & Periodi/Festività
--
--  1. public.wellbeing_checkins (come vanno dieta, allenamento, energia, stress, sonno)
--  2. public.calendar_periods (esami, vacanze, periodi intensi, scarico, feste)
--     NOTA: nessun tg_validate_date_column su calendar_periods per consentire date future.
--  3. profiles.checkin_cadence_days (7–30 giorni, default 14)
--  4. RLS owner + policy restrittiva MFA aal2 su entrambe le tabelle.
-- =============================================================================
begin;

create table if not exists public.wellbeing_checkins (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  checkin_date date not null default current_date,
  diet_score   smallint check (diet_score is null or diet_score between 1 and 5),
  training_score smallint check (training_score is null or training_score between 1 and 5),
  energy_score smallint check (energy_score is null or energy_score between 1 and 5),
  stress_score smallint check (stress_score is null or stress_score between 1 and 5),
  sleep_score  smallint check (sleep_score is null or sleep_score between 1 and 5),
  mood_trend   text not null default 'steady' check (mood_trend in ('peak', 'good', 'steady', 'tough', 'overwhelmed')),
  context_tags text[] not null default '{}'::text[],
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists idx_wellbeing_checkins_user_date
  on public.wellbeing_checkins (user_id, checkin_date desc);

drop trigger if exists tg_wellbeing_checkins_updated on public.wellbeing_checkins;
create trigger tg_wellbeing_checkins_updated before update on public.wellbeing_checkins
  for each row execute function public.tg_set_updated_at();

drop trigger if exists tg_wellbeing_checkins_date on public.wellbeing_checkins;
create trigger tg_wellbeing_checkins_date before insert or update on public.wellbeing_checkins
  for each row execute function public.tg_validate_date_column('checkin_date');

alter table public.wellbeing_checkins enable row level security;

drop policy if exists wellbeing_checkins_owner_all on public.wellbeing_checkins;
create policy wellbeing_checkins_owner_all on public.wellbeing_checkins
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists wellbeing_checkins_mfa_required on public.wellbeing_checkins;
create policy wellbeing_checkins_mfa_required on public.wellbeing_checkins
  as restrictive for all to authenticated
  using ((
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  ))
  with check ((
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  ));

-- Periodi personali (esami, vacanze, settimane intense, scarico): ammette date future
create table if not exists public.calendar_periods (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label         text not null,
  kind          text not null default 'custom' check (kind in ('holiday', 'vacation', 'exams', 'high_stress', 'illness', 'deload', 'peak', 'custom')),
  start_date    date not null,
  end_date      date not null,
  pause_streaks boolean not null default true,
  calorie_mode  text not null default 'flexible' check (calorie_mode in ('normal', 'flexible', 'maintenance', 'pause')),
  training_mode text not null default 'reduced' check (training_mode in ('normal', 'reduced', 'deload', 'pause')),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint chk_period_dates check (end_date >= start_date)
);

create index if not exists idx_calendar_periods_user_dates
  on public.calendar_periods (user_id, start_date, end_date);

drop trigger if exists tg_calendar_periods_updated on public.calendar_periods;
create trigger tg_calendar_periods_updated before update on public.calendar_periods
  for each row execute function public.tg_set_updated_at();

alter table public.calendar_periods enable row level security;

drop policy if exists calendar_periods_owner_all on public.calendar_periods;
create policy calendar_periods_owner_all on public.calendar_periods
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists calendar_periods_mfa_required on public.calendar_periods;
create policy calendar_periods_mfa_required on public.calendar_periods
  as restrictive for all to authenticated
  using ((
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  ))
  with check ((
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  ));

alter table public.profiles
  add column if not exists checkin_cadence_days smallint not null default 14;

alter table public.profiles
  drop constraint if exists profiles_checkin_cadence_check;

alter table public.profiles
  add constraint profiles_checkin_cadence_check
  check (checkin_cadence_days between 7 and 30);

commit;
