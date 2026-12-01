-- =============================================================================
--  VITRUVIAN · Migrazione 0014 (Fase 2) — Sincronizzazione Allenamenti → Apple Fitness
--
--  1. Colonne su workouts: started_at, ended_at, activity_type, est_active_kcal,
--     apple_health_synced_at + indice parziale per sessioni non sincronizzate.
--  2. Aggiornamento save_workout (preserva plan_id e idempotenza offline 0009).
--  3. RPC protette dal token personale (health_tokens) per Comandi Rapidi iOS:
--       • pull_unsynced_workouts(p_token, p_days)
--       • ack_synced_workouts(p_token, p_ids)
--     + mark_workout_apple_synced(p_id) per la sessione autenticata in app.
-- =============================================================================
begin;

alter table public.workouts
  add column if not exists started_at timestamptz,
  add column if not exists ended_at timestamptz,
  add column if not exists activity_type text not null default 'traditional_strength_training',
  add column if not exists est_active_kcal integer,
  add column if not exists apple_health_synced_at timestamptz;

alter table public.workouts
  drop constraint if exists workouts_est_active_kcal_check;

alter table public.workouts
  add constraint workouts_est_active_kcal_check
  check (est_active_kcal is null or (est_active_kcal >= 0 and est_active_kcal <= 5000));

create index if not exists idx_workouts_unsynced_apple
  on public.workouts (user_id, workout_date desc)
  where apple_health_synced_at is null;

-- -----------------------------------------------------------------------------
-- save_workout: preserva plan_id (0013) + idempotenza offline (0009) + Apple Fitness
-- -----------------------------------------------------------------------------
create or replace function public.save_workout(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_id       uuid := nullif(p ->> 'id', '')::uuid;
  v_ex       jsonb := public.compact_exercises(p -> 'exercises');
  v_day_id   uuid;
  v_plan_id  uuid;
  v_start    timestamptz := nullif(p ->> 'started_at', '')::timestamptz;
  v_end      timestamptz := nullif(p ->> 'ended_at', '')::timestamptz;
  v_act      text := coalesce(nullif(trim(p ->> 'activity_type'), ''), 'traditional_strength_training');
  v_kcal     integer := nullif(p ->> 'est_active_kcal', '')::integer;
begin
  if v_uid is null then
    raise exception 'Non autenticato' using errcode = '28000';
  end if;
  if nullif(p ->> 'workout_date', '') is null then
    raise exception 'La data è obbligatoria' using errcode = '22023';
  end if;
  if jsonb_array_length(v_ex) = 0 then
    raise exception 'La sessione non contiene serie' using errcode = '22023';
  end if;

  if nullif(p ->> 'plan_day_id', '') is not null then
    select d.id, d.plan_id into v_day_id, v_plan_id
      from public.training_days d
     where d.id = (p ->> 'plan_day_id')::uuid
       and d.user_id = v_uid;
  end if;

  if v_plan_id is null and nullif(p ->> 'plan_id', '') is not null then
    select tp.id into v_plan_id
      from public.training_plans tp
     where tp.id = (p ->> 'plan_id')::uuid
       and tp.user_id = v_uid;
  end if;

  if v_kcal is not null then
    v_kcal := greatest(0, least(v_kcal, 5000));
  end if;

  if v_id is not null then
    update public.workouts set
      workout_date    = (p ->> 'workout_date')::date,
      plan_day_id     = v_day_id,
      plan_id         = coalesce(v_plan_id, plan_id),
      title           = coalesce(nullif(trim(p ->> 'title'), ''), 'Allenamento'),
      duration_min    = nullif(p ->> 'duration_min', '')::smallint,
      session_rpe     = nullif(p ->> 'session_rpe', '')::numeric,
      notes           = nullif(trim(p ->> 'notes'), ''),
      exercises       = v_ex,
      started_at      = coalesce(v_start, started_at),
      ended_at        = coalesce(v_end, ended_at),
      activity_type   = v_act,
      est_active_kcal = coalesce(v_kcal, est_active_kcal)
    where id = v_id and user_id = v_uid;
    if found then
      return v_id;
    end if;
    if coalesce(nullif(p ->> 'is_new', '')::boolean, true) = false then
      raise exception 'Sessione non trovata: potrebbe essere stata eliminata' using errcode = 'P0002';
    end if;
  end if;

  insert into public.workouts (
    id, user_id, workout_date, plan_day_id, plan_id, title, duration_min,
    session_rpe, notes, source, exercises, started_at, ended_at, activity_type, est_active_kcal
  )
  values (
    coalesce(v_id, gen_random_uuid()),
    v_uid,
    (p ->> 'workout_date')::date,
    v_day_id,
    v_plan_id,
    coalesce(nullif(trim(p ->> 'title'), ''), 'Allenamento'),
    nullif(p ->> 'duration_min', '')::smallint,
    nullif(p ->> 'session_rpe', '')::numeric,
    nullif(trim(p ->> 'notes'), ''),
    'manual',
    v_ex,
    v_start,
    v_end,
    v_act,
    v_kcal
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.save_workout(jsonb) from public, anon;
grant  execute on function public.save_workout(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- Pull allenamenti non sincronizzati (autenticazione tramite token Comandi Rapidi)
-- -----------------------------------------------------------------------------
create or replace function public.pull_unsynced_workouts(p_token text, p_days int default 14)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_days int := greatest(1, least(coalesce(p_days, 14), 90));
  v_out  jsonb;
begin
  if p_token is null or length(btrim(p_token)) < 20 or length(btrim(p_token)) > 200 then
    raise exception 'Codice non valido' using errcode = '28000';
  end if;

  select user_id into v_user
    from public.health_tokens
   where token_hash = encode(extensions.digest(btrim(p_token), 'sha256'), 'hex');

  if v_user is null then
    raise exception 'Codice non valido' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(item order by workout_date desc, created_at desc), '[]'::jsonb)
    into v_out
    from (
      select
        w.workout_date,
        w.created_at,
        jsonb_build_object(
          'id', w.id,
          'title', w.title,
          'workout_date', w.workout_date,
          'started_at', coalesce(
            w.started_at,
            ((w.workout_date::text || ' 18:00:00 Europe/Rome')::timestamptz) - make_interval(mins => coalesce(w.duration_min, 45))
          ),
          'ended_at', coalesce(
            w.ended_at,
            (w.workout_date::text || ' 18:00:00 Europe/Rome')::timestamptz
          ),
          'duration_min', coalesce(
            w.duration_min,
            case
              when w.started_at is not null and w.ended_at is not null
              then greatest(1, round(extract(epoch from (w.ended_at - w.started_at)) / 60.0)::int)
              else 45
            end
          ),
          'activity_type', coalesce(w.activity_type, 'traditional_strength_training'),
          'apple_activity', case coalesce(w.activity_type, 'traditional_strength_training')
            when 'running' then 'Corsa'
            when 'cycling' then 'Bici'
            when 'walking' then 'Camminata'
            when 'high_intensity_interval_training' then 'HIIT'
            when 'functional_strength_training' then 'Allenamento funzionale'
            else 'Allenamento della forza tradizionale'
          end,
          'active_kcal', w.est_active_kcal,
          'total_sets', w.total_sets,
          'total_volume', w.total_volume
        ) as item
      from public.workouts w
      where w.user_id = v_user
        and w.apple_health_synced_at is null
        and w.workout_date >= ((now() at time zone 'Europe/Rome')::date - v_days)
      limit 30
    ) q;

  update public.health_tokens set last_used_at = now() where user_id = v_user;

  return coalesce(v_out, '[]'::jsonb);
end;
$$;

revoke all on function public.pull_unsynced_workouts(text, int) from public;
grant execute on function public.pull_unsynced_workouts(text, int) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Ack allenamenti sincronizzati su Apple Fitness
-- -----------------------------------------------------------------------------
create or replace function public.ack_synced_workouts(p_token text, p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid;
  v_count integer;
begin
  if p_token is null or length(btrim(p_token)) < 20 or length(btrim(p_token)) > 200 then
    raise exception 'Codice non valido' using errcode = '28000';
  end if;

  select user_id into v_user
    from public.health_tokens
   where token_hash = encode(extensions.digest(btrim(p_token), 'sha256'), 'hex');

  if v_user is null then
    raise exception 'Codice non valido' using errcode = '28000';
  end if;

  if p_ids is null or cardinality(p_ids) = 0 then
    return 0;
  end if;

  update public.workouts
     set apple_health_synced_at = now()
   where user_id = v_user
     and id = any(p_ids)
     and apple_health_synced_at is null;

  get diagnostics v_count = row_count;
  update public.health_tokens set last_used_at = now() where user_id = v_user;

  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.ack_synced_workouts(text, uuid[]) from public;
grant execute on function public.ack_synced_workouts(text, uuid[]) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Segna come sincronizzato dall'app autenticata (lancio 1-tap Comando Rapido)
-- -----------------------------------------------------------------------------
create or replace function public.mark_workout_apple_synced(p_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Non autenticato' using errcode = '28000';
  end if;
  update public.workouts
     set apple_health_synced_at = coalesce(apple_health_synced_at, now())
   where id = p_id
     and user_id = v_uid;
  return found;
end;
$$;

revoke all on function public.mark_workout_apple_synced(uuid) from public, anon;
grant execute on function public.mark_workout_apple_synced(uuid) to authenticated;

commit;
