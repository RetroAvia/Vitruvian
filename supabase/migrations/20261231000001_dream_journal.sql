-- =============================================================================
--  VITRUVIAN · Migrazione 20261231000001 — Modulo Diario dei Sogni (Dream Journal)
--
--  Tabella privata `public.dream_journal_entries`:
--    - Cattura rapida al risveglio (più sogni per notte supportati, PK UUID)
--    - Collegamento dinamico per data con `health_daily` e `mental_daily_logs`
--    - Analisi AI incollata e spunti/azioni pratiche separati dal racconto grezzo
--    - Ponte opzionale con `thought_journal_entries` (Pensieri CBT)
--    - RLS owner (initplan-safe) + policy restrittiva MFA aal2
--    - Strettamente privata in Vitruvian (nessun sync verso ArachnoForge/Hub)
--
--  Applicazione: `supabase db push` oppure incolla nel SQL Editor di Supabase
--  sul progetto Vitruvian (kftrfinditotlalxawtj). Completamente idempotente.
-- =============================================================================
begin;

create table if not exists public.dream_journal_entries (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dream_date              date not null default ((now() at time zone 'Europe/Rome')::date),
  recorded_at             timestamptz not null default now(),
  title                   text,
  content                 text not null check (length(btrim(content)) >= 1),
  waking_emotion          text not null check (waking_emotion in ('calma', 'ansia', 'frustrazione', 'sollievo', 'confusione', 'tensione')),
  emotion_intensity       smallint not null default 3 check (emotion_intensity between 1 and 5),
  is_lucid                boolean not null default false,
  has_multiple_awakenings boolean not null default false,
  is_nightmare            boolean not null default false,
  is_recurring            boolean not null default false,
  tags                    text[] not null default '{}'::text[],
  ai_analysis             text,
  action_items            text[] not null default '{}'::text[],
  linked_thought_id       uuid references public.thought_journal_entries (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index if not exists idx_dream_journal_user_date
  on public.dream_journal_entries (user_id, dream_date desc, recorded_at desc);

drop trigger if exists trg_dream_journal_updated_at on public.dream_journal_entries;
create trigger trg_dream_journal_updated_at
  before update on public.dream_journal_entries
  for each row execute function public.tg_set_updated_at();

drop trigger if exists trg_dream_journal_validate_date on public.dream_journal_entries;
create trigger trg_dream_journal_validate_date
  before insert or update on public.dream_journal_entries
  for each row execute function public.tg_validate_date_column('dream_date');

alter table public.dream_journal_entries enable row level security;
revoke all on public.dream_journal_entries from public, anon;
grant select, insert, update, delete on public.dream_journal_entries to authenticated;

drop policy if exists dream_journal_owner on public.dream_journal_entries;
create policy dream_journal_owner
  on public.dream_journal_entries
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists mfa_required on public.dream_journal_entries;
create policy mfa_required
  on public.dream_journal_entries
  as restrictive
  for all
  to authenticated
  using (
    coalesce(((select auth.jwt()) ->> 'aal'), 'aal1') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select auth.uid()) and f.status = 'verified'
    )
  )
  with check (
    coalesce(((select auth.jwt()) ->> 'aal'), 'aal1') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select auth.uid()) and f.status = 'verified'
    )
  );

commit;
