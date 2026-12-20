-- =============================================================================
--  VITRUVIAN · Migrazione 20261221000001 — Modulo Benessere Mentale & OS Bridge
--
--  1. Fix `_health_sleep_min`: valori senza unità tra 20.01 e 24 trattati come ORE.
--  2. `public.mental_daily_logs`: check-in mentale giornaliero (umore, ansia,
--     rimuginio, lucidità, energia, stress, caffeina, stato dominante, trigger).
--  3. `public.thought_journal_entries`: parcheggio pensieri & ristrutturazione CBT
--     lampo (external_id per sync idempotente con ArachnoForge / Personal OS Hub).
--  4. `public.mind_regulation_sessions`: storico protocolli di regolazione
--     (Sospiro Fisiologico, Box Breathing, 4-7-8, Grounding 5-4-3-2-1).
--  5. `public.cognitive_daily_load`: carico cognitivo/esami sincronizzato da
--     ArachnoForge (minuti studio, pressione esami, recovery day).
--  6. RLS owner + policy restrittiva MFA aal2 su tutte le 4 tabelle.
--
--  Applicazione: `supabase db push` oppure incolla nel SQL Editor di Supabase
--  sul progetto Vitruvian (kftrfinditotlalxawtj). Completamente idempotente.
-- =============================================================================
begin;

-- 1. Fix ambiguità 20.01-24h nel parser del sonno (preserva parametro `t` e tutti i formati esistenti)
create or replace function public._health_sleep_min(t text)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  s   text;
  m   text[];
  h   numeric;
  mn  numeric;
  val numeric;
begin
  if t is null then
    return null;
  end if;
  s := lower(btrim(t));
  if s = '' then
    return null;
  end if;

  -- Formato "7 h 30 min" / "7h 30m" / "7:30"
  if s ~ '^\d{1,2}\s*(?::|h|ore?)\s*\d{1,2}' then
    m := regexp_match(s, '^(\d{1,2})\s*(?::|h|ore?)\s*(\d{1,2})');
    h := m[1]::numeric;
    mn := m[2]::numeric;
    if h between 0 and 24 and mn between 0 and 59 then
      return round(h * 60 + mn);
    end if;
  end if;

  val := public._health_num(s);
  if val is null or val <= 0 then
    return null;
  end if;

  if s ~ '(min|m\b)' and s !~ '(ora|ore|\bh\b)' then
    return case when val <= 1440 then round(val) else null end;
  end if;
  if s ~ '(sec|\bs\b)' then
    return case when val <= 86400 then round(val / 60) else null end;
  end if;
  if s ~ '(ora|ore|\bh\b)' then
    return case when val <= 24 then round(val * 60) else null end;
  end if;

  -- Numero puro senza unità: <= 24 è in ore, <= 1440 minuti, <= 86400 secondi
  if val <= 24 then
    return round(val * 60);
  elsif val <= 1440 then
    return round(val);
  elsif val <= 86400 then
    return round(val / 60);
  end if;
  return null;
end;
$$;

-- 2. Check-in mentale giornaliero
create table if not exists public.mental_daily_logs (
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date         date not null default ((now() at time zone 'Europe/Rome')::date),
  mood_score       smallint check (mood_score is null or mood_score between 1 and 5),
  anxiety_score    smallint check (anxiety_score is null or anxiety_score between 1 and 5),
  rumination_score smallint check (rumination_score is null or rumination_score between 1 and 5),
  mental_clarity   smallint check (mental_clarity is null or mental_clarity between 1 and 5),
  energy_score     smallint check (energy_score is null or energy_score between 1 and 5),
  stress_score     smallint check (stress_score is null or stress_score between 1 and 5),
  social_battery   smallint check (social_battery is null or social_battery between 1 and 5),
  caffeine_mg      integer check (caffeine_mg is null or caffeine_mg between 0 and 2000),
  dominant_state   text not null default 'calm' check (dominant_state in ('flow', 'calm', 'tense', 'overthinking', 'drained', 'anxious')),
  triggers         text[] not null default '{}'::text[],
  gratitude_or_win text,
  evening_unload   text,
  source_app       text not null default 'vitruvian' check (source_app in ('vitruvian', 'arachnoforge', 'hub')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (user_id, log_date)
);

create index if not exists idx_mental_daily_logs_date
  on public.mental_daily_logs (user_id, log_date desc);

-- 3. Diario pensieri & ristrutturazione CBT / parcheggio condiviso
create table if not exists public.thought_journal_entries (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  external_id       uuid unique,
  thought_text      text not null check (length(thought_text) between 1 and 600),
  category          text not null default 'generale' check (category in ('esame', 'progetto', 'personale', 'urgenza_falsa', 'generale')),
  distortion_tag    text,
  intensity_before  smallint check (intensity_before is null or intensity_before between 1 and 5),
  evidence_for      text,
  evidence_against  text,
  balanced_reframe  text,
  next_micro_action text,
  intensity_after   smallint check (intensity_after is null or intensity_after between 1 and 5),
  status            text not null default 'parked' check (status in ('parked', 'reframed', 'released', 'resolved')),
  source_app        text not null default 'vitruvian' check (source_app in ('vitruvian', 'arachnoforge', 'hub')),
  linked_context    text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists idx_thought_journal_user_status
  on public.thought_journal_entries (user_id, status, created_at desc);

-- 4. Sessioni di regolazione fisiologica (respiro, grounding, worry window)
create table if not exists public.mind_regulation_sessions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  protocol       text not null check (protocol in ('physiological_sigh', 'box_breathing', 'breathing_478', 'grounding_54321', 'worry_window', 'walk_reset')),
  duration_sec   integer not null check (duration_sec between 10 and 7200),
  anxiety_before smallint check (anxiety_before is null or anxiety_before between 1 and 5),
  anxiety_after  smallint check (anxiety_after is null or anxiety_after between 1 and 5),
  notes          text,
  source_app     text not null default 'vitruvian' check (source_app in ('vitruvian', 'arachnoforge', 'hub')),
  completed_at   timestamptz not null default now()
);

create index if not exists idx_mind_reg_sessions_user_date
  on public.mind_regulation_sessions (user_id, completed_at desc);

-- 5. Carico cognitivo / esami ricevuto da ArachnoForge
create table if not exists public.cognitive_daily_load (
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day                  date not null,
  study_minutes        integer not null default 0 check (study_minutes between 0 and 1440),
  study_sessions       integer not null default 0 check (study_sessions between 0 and 50),
  study_target_minutes integer check (study_target_minutes is null or study_target_minutes between 0 and 1440),
  next_exam_label      text,
  next_exam_days       integer,
  exam_pressure_index  smallint check (exam_pressure_index is null or exam_pressure_index between 0 and 100),
  post_study_state     text,
  recovery_day_active  boolean not null default false,
  rumination_events    integer not null default 0 check (rumination_events >= 0),
  source_app           text not null default 'arachnoforge',
  updated_at           timestamptz not null default now(),
  primary key (user_id, day)
);

-- 6. Trigger updated_at + validazione date + RLS + MFA aal2
do $$
declare
  t text;
begin
  foreach t in array array['mental_daily_logs', 'thought_journal_entries', 'cognitive_daily_load']
  loop
    execute format('drop trigger if exists tg_%I_updated on public.%I', t, t);
    execute format(
      'create trigger tg_%I_updated before update on public.%I for each row execute function public.tg_set_updated_at()',
      t, t
    );
  end loop;

  drop trigger if exists tg_mental_daily_logs_date on public.mental_daily_logs;
  create trigger tg_mental_daily_logs_date before insert or update on public.mental_daily_logs
    for each row execute function public.tg_validate_date_column('log_date');

  drop trigger if exists tg_cognitive_daily_load_date on public.cognitive_daily_load;
  create trigger tg_cognitive_daily_load_date before insert or update on public.cognitive_daily_load
    for each row execute function public.tg_validate_date_column('day');

  foreach t in array array[
    'mental_daily_logs', 'thought_journal_entries',
    'mind_regulation_sessions', 'cognitive_daily_load'
  ]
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
