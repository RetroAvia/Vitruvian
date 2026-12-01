-- =============================================================================
--  VITRUVIAN · Migrazione 0013 (Fase 1) — Scope per scheda & fase di allenamento
--
--  1. workouts.plan_id → collega ogni sessione alla scheda specifica
--     ("Ultima volta" e "Record della scheda" non mescolano mai schede diverse)
--  2. profiles.training_phase → fase manuale ('auto','bulk','cut','recomp','maintenance','deload')
--  3. Aggiornamento save_workout (preserva idempotenza offline 0009) & import_training
-- =============================================================================
begin;

alter table public.workouts
  add column if not exists plan_id uuid references public.training_plans(id) on delete set null;

create index if not exists idx_workouts_user_plan_date
  on public.workouts (user_id, plan_id, workout_date desc);

-- Backfill sicuro 1: sessioni già collegate a un giorno di scheda
update public.workouts w
   set plan_id = d.plan_id
  from public.training_days d
 where w.plan_id is null
   and w.plan_day_id = d.id;

-- Backfill sicuro 2: se l'utente ha UNA sola scheda in assoluto, collega le sessioni rimaste senza plan_id
update public.workouts w
   set plan_id = (
     select tp.id
       from public.training_plans tp
      where tp.user_id = w.user_id
      limit 1
   )
 where w.plan_id is null
   and (
     select count(*)
       from public.training_plans tp
      where tp.user_id = w.user_id
   ) = 1;

alter table public.profiles
  add column if not exists training_phase text not null default 'auto';

alter table public.profiles
  drop constraint if exists profiles_training_phase_check;

alter table public.profiles
  add constraint profiles_training_phase_check
  check (training_phase in ('auto', 'bulk', 'cut', 'recomp', 'maintenance', 'deload'));

-- -----------------------------------------------------------------------------
-- save_workout: preserva idempotenza offline (0009) + salva plan_id
-- -----------------------------------------------------------------------------
create or replace function public.save_workout(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_id      uuid := nullif(p ->> 'id', '')::uuid;
  v_ex      jsonb := public.compact_exercises(p -> 'exercises');
  v_day_id  uuid;
  v_plan_id uuid;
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

  if v_id is not null then
    update public.workouts set
      workout_date = (p ->> 'workout_date')::date,
      plan_day_id  = v_day_id,
      plan_id      = coalesce(v_plan_id, plan_id),
      title        = coalesce(nullif(trim(p ->> 'title'), ''), 'Allenamento'),
      duration_min = nullif(p ->> 'duration_min', '')::smallint,
      session_rpe  = nullif(p ->> 'session_rpe', '')::numeric,
      notes        = nullif(trim(p ->> 'notes'), ''),
      exercises    = v_ex
    where id = v_id and user_id = v_uid;
    if found then
      return v_id;
    end if;
    if coalesce(nullif(p ->> 'is_new', '')::boolean, true) = false then
      raise exception 'Sessione non trovata: potrebbe essere stata eliminata' using errcode = 'P0002';
    end if;
  end if;

  insert into public.workouts (id, user_id, workout_date, plan_day_id, plan_id, title, duration_min, session_rpe, notes, source, exercises)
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
    v_ex
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.save_workout(jsonb) from public, anon;
grant  execute on function public.save_workout(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- import_training: aggiorna anche plan_id sui workouts importati o ricollegati
-- -----------------------------------------------------------------------------
create or replace function public.import_training(p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_plan     jsonb := p -> 'plan';
  v_replace  boolean := coalesce(nullif(p ->> 'mode', ''), 'merge') = 'replace';
  v_plan_id  uuid;
  v_day      jsonb;
  v_ex       jsonb;
  v_w        jsonb;
  v_day_id   uuid;
  v_old_did  uuid;
  v_dsort    smallint := 0;
  v_esort    smallint := 0;
  v_days     jsonb := '{}'::jsonb;
  v_id_map   jsonb := '{}'::jsonb;
  v_links    jsonb := '{}'::jsonb;
  v_wids     uuid[] := '{}';
  v_sets     integer := 0;
  v_n        integer;
  v_goal     text;
  v_tech     text;
  v_title    text;
  v_w_id     uuid;
begin
  if v_uid is null then
    raise exception 'Non autenticato' using errcode = '28000';
  end if;
  if jsonb_typeof(p) is distinct from 'object' then
    raise exception 'Payload non valido' using errcode = '22023';
  end if;

  if jsonb_typeof(v_plan) = 'object' then
    if nullif(trim(v_plan ->> 'name'), '') is null then
      raise exception 'La scheda deve avere un nome' using errcode = '22023';
    end if;
    v_goal := case when (v_plan ->> 'goal') in ('hypertrophy','strength','recomp','fat_loss','endurance','general')
                   then v_plan ->> 'goal' else 'hypertrophy' end;

    if nullif(v_plan ->> 'id', '') is not null then
      select id into v_plan_id from public.training_plans where id = (v_plan ->> 'id')::uuid and user_id = v_uid;
    end if;
    if v_plan_id is null then
      select id into v_plan_id from public.training_plans
       where user_id = v_uid and lower(name) = lower(trim(v_plan ->> 'name'));
    end if;

    if v_plan_id is null then
      insert into public.training_plans (user_id, name, coach, goal, split, days_per_week, valid_from, valid_to, is_active, notes, source, raw_payload)
      values (
        v_uid, trim(v_plan ->> 'name'),
        nullif(trim(v_plan ->> 'coach'), ''), v_goal,
        nullif(trim(v_plan ->> 'split'), ''),
        nullif(v_plan ->> 'days_per_week', '')::smallint,
        nullif(v_plan ->> 'valid_from', '')::date,
        nullif(v_plan ->> 'valid_to', '')::date,
        coalesce(nullif(p ->> 'activate', '')::boolean, true),
        nullif(trim(v_plan ->> 'notes'), ''),
        coalesce(nullif(p ->> 'source', '')::public.data_source, 'ai_import'),
        v_plan
      )
      returning id into v_plan_id;
    else
      update public.training_plans set
        coach = case when v_replace then nullif(trim(v_plan ->> 'coach'), '') else coalesce(nullif(trim(v_plan ->> 'coach'), ''), coach) end,
        goal = v_goal,
        split = case when v_replace then nullif(trim(v_plan ->> 'split'), '') else coalesce(nullif(trim(v_plan ->> 'split'), ''), split) end,
        days_per_week = case when v_replace then nullif(v_plan ->> 'days_per_week', '')::smallint else coalesce(nullif(v_plan ->> 'days_per_week', '')::smallint, days_per_week) end,
        valid_from = case when v_replace then nullif(v_plan ->> 'valid_from', '')::date else coalesce(nullif(v_plan ->> 'valid_from', '')::date, valid_from) end,
        valid_to = case when v_replace then nullif(v_plan ->> 'valid_to', '')::date else coalesce(nullif(v_plan ->> 'valid_to', '')::date, valid_to) end,
        is_active = case when v_replace then coalesce(nullif(p ->> 'activate', '')::boolean, is_active) else coalesce(nullif(p ->> 'activate', '')::boolean, true) or is_active end,
        notes = case when v_replace then nullif(trim(v_plan ->> 'notes'), '') else coalesce(nullif(trim(v_plan ->> 'notes'), ''), notes) end,
        raw_payload = v_plan
      where id = v_plan_id;

      select coalesce(jsonb_object_agg(w.id, jsonb_build_object('did', w.plan_day_id, 'lbl', lower(d.label))), '{}'::jsonb)
        into v_links
        from public.workouts w
        join public.training_days d on d.id = w.plan_day_id
       where d.plan_id = v_plan_id;

      delete from public.training_days where plan_id = v_plan_id;
    end if;

    for v_day in select value from jsonb_array_elements(coalesce(v_plan -> 'days', '[]'::jsonb))
    loop
      continue when nullif(trim(v_day ->> 'label'), '') is null;
      v_dsort := v_dsort + 1;
      v_old_did := nullif(v_day ->> 'id', '')::uuid;

      insert into public.training_days (id, plan_id, user_id, label, day_of_week, focus, sort_order)
      values (
        coalesce(v_old_did, gen_random_uuid()),
        v_plan_id, v_uid,
        trim(v_day ->> 'label'),
        nullif(v_day ->> 'day_of_week', '')::smallint,
        nullif(trim(v_day ->> 'focus'), ''),
        v_dsort
      )
      returning id into v_day_id;

      v_days := v_days || jsonb_build_object(lower(trim(v_day ->> 'label')), v_day_id);
      if v_old_did is not null then
        v_id_map := v_id_map || jsonb_build_object(v_old_did::text, v_day_id);
      end if;

      v_esort := 0;
      for v_ex in select value from jsonb_array_elements(coalesce(v_day -> 'exercises', '[]'::jsonb))
      loop
        continue when public.normalize_code(coalesce(nullif(v_ex ->> 'code', ''), v_ex ->> 'name')) is null;
        v_esort := v_esort + 1;
        v_tech := case when (v_ex ->> 'technique') in ('straight','pyramid','reverse_pyramid','drop_set','rest_pause','myo_reps','cluster','amrap','emom','tempo')
                       then v_ex ->> 'technique' else 'straight' end;
        insert into public.training_exercises (
          day_id, user_id, exercise_code, name, muscle_primary, muscles_secondary, pattern, sets, reps_min, reps_max,
          target_rir, rest_seconds, tempo, load_kg, duration_min, superset_group, notes, sort_order, technique, set_scheme)
        values (
          v_day_id, v_uid,
          public.normalize_code(coalesce(nullif(v_ex ->> 'code', ''), v_ex ->> 'name')),
          coalesce(nullif(trim(v_ex ->> 'name'), ''), v_ex ->> 'code'),
          nullif(trim(v_ex ->> 'muscle_primary'), ''),
          public.jsonb_text_array(v_ex -> 'muscles_secondary'),
          nullif(trim(v_ex ->> 'pattern'), ''),
          nullif(v_ex ->> 'sets', '')::smallint,
          nullif(v_ex ->> 'reps_min', '')::smallint,
          greatest(nullif(v_ex ->> 'reps_max', '')::smallint, nullif(v_ex ->> 'reps_min', '')::smallint),
          nullif(v_ex ->> 'target_rir', '')::numeric,
          nullif(v_ex ->> 'rest_seconds', '')::smallint,
          nullif(trim(v_ex ->> 'tempo'), ''),
          nullif(v_ex ->> 'load_kg', '')::numeric,
          nullif(v_ex ->> 'duration_min', '')::numeric,
          nullif(v_ex ->> 'superset_group', '')::smallint,
          nullif(trim(v_ex ->> 'notes'), ''),
          v_esort,
          v_tech,
          case when jsonb_typeof(v_ex -> 'set_scheme') = 'array' and jsonb_array_length(v_ex -> 'set_scheme') > 0 then v_ex -> 'set_scheme' end
        );
      end loop;
    end loop;

    update public.workouts w
       set plan_day_id = coalesce(
             nullif(v_id_map ->> (v_links -> w.id::text ->> 'did'), '')::uuid,
             nullif(v_days ->> (v_links -> w.id::text ->> 'lbl'), '')::uuid
           ),
           plan_id = coalesce(w.plan_id, v_plan_id)
     where w.user_id = v_uid and v_links ? w.id::text;
  end if;

  for v_w in select value from jsonb_array_elements(coalesce(p -> 'history', '[]'::jsonb))
  loop
    continue when nullif(v_w ->> 'date', '') is null;
    v_title := coalesce(nullif(trim(v_w ->> 'title'), ''), nullif(trim(v_w ->> 'day_label'), ''), 'Allenamento');

    select id into v_w_id from public.workouts
     where user_id = v_uid and workout_date = (v_w ->> 'date')::date and lower(title) = lower(v_title)
     limit 1;

    if v_w_id is null then
      insert into public.workouts (user_id, workout_date, plan_day_id, plan_id, title, duration_min, session_rpe, notes, source, exercises)
      values (
        v_uid, (v_w ->> 'date')::date,
        nullif(v_days ->> lower(coalesce(trim(v_w ->> 'day_label'), '')), '')::uuid,
        v_plan_id,
        v_title,
        nullif(v_w ->> 'duration_min', '')::smallint,
        nullif(v_w ->> 'session_rpe', '')::numeric,
        nullif(trim(v_w ->> 'notes'), ''),
        coalesce(nullif(p ->> 'source', '')::public.data_source, 'ai_import'),
        public.compact_exercises(v_w -> 'exercises')
      )
      returning id, total_sets into v_w_id, v_n;
    else
      update public.workouts set
        plan_day_id = coalesce(nullif(v_days ->> lower(coalesce(trim(v_w ->> 'day_label'), '')), '')::uuid, plan_day_id),
        plan_id = coalesce(v_plan_id, plan_id),
        duration_min = coalesce(nullif(v_w ->> 'duration_min', '')::smallint, duration_min),
        session_rpe = coalesce(nullif(v_w ->> 'session_rpe', '')::numeric, session_rpe),
        notes = coalesce(nullif(trim(v_w ->> 'notes'), ''), notes),
        exercises = public.compact_exercises(v_w -> 'exercises')
      where id = v_w_id
      returning total_sets into v_n;
    end if;

    v_sets := v_sets + coalesce(v_n, 0);
    v_wids := v_wids || v_w_id;
  end loop;

  if coalesce(nullif(p ->> 'audit', '')::boolean, true) then
    insert into public.ai_imports (user_id, kind, status, payload, target_ids, applied_at)
    values (v_uid, 'training', 'applied', p, case when v_plan_id is null then v_wids else v_plan_id || v_wids end, now());
  end if;

  return jsonb_build_object('plan_id', v_plan_id, 'workouts', cardinality(v_wids), 'sets', v_sets);
end;
$$;

commit;
