-- =============================================================================
--  VITRUVIAN · Migrazione — Settimane e sessioni di scarico (deload)
--
--  1. Colonna `is_deload` su `public.workouts` (default false) per contrassegnare
--     anche singole sedute di scarico fuori da un periodo calendario.
--  2. Aggiornamento `public.save_workout(jsonb)` preservando tutte le colonne
--     precedenti (`plan_id`, `started_at`, `ended_at`, `activity_type`,
--     `est_active_kcal`, idempotenza offline `is_new`).
-- =============================================================================
begin;

alter table public.workouts
  add column if not exists is_deload boolean not null default false;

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
  v_deload   boolean := coalesce(nullif(p ->> 'is_deload', '')::boolean, false);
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
      est_active_kcal = coalesce(v_kcal, est_active_kcal),
      is_deload       = v_deload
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
    session_rpe, notes, source, exercises, started_at, ended_at, activity_type, est_active_kcal, is_deload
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
    v_kcal,
    v_deload
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.save_workout(jsonb) from public, anon;
grant  execute on function public.save_workout(jsonb) to authenticated;

commit;
