-- =============================================================================
--  VITRUVIAN · Migrazione 0015 (Fase 3) — Varianti & Ricettario del Piano
--
--  1. public.diet_recipes (ricette veloci ≤15 min ed elaborate associate al piano)
--     con RLS owner + policy restrittiva MFA aal2.
--  2. meals.alternatives jsonb[] (varianti pasto equicaloriche/equimacro)
--  3. training_exercises.alternatives jsonb[] (varianti esercizio / focus carenti)
--  4. Aggiornamento import_diet_plan & import_training per salvare varianti e ricette.
-- =============================================================================
begin;

create table if not exists public.diet_recipes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plan_id      uuid not null references public.diet_plans(id) on delete cascade,
  title        text not null,
  difficulty   text not null default 'quick' check (difficulty in ('quick', 'elaborate')),
  prep_minutes smallint check (prep_minutes is null or prep_minutes between 1 and 360),
  meal_slot    text,
  kcal         integer check (kcal is null or kcal between 0 and 5000),
  protein_g    numeric(6,1),
  carbs_g      numeric(6,1),
  fat_g        numeric(6,1),
  ingredients  jsonb not null default '[]'::jsonb,
  steps        text[] not null default '{}'::text[],
  tags         text[] not null default '{}'::text[],
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists idx_diet_recipes_user_plan
  on public.diet_recipes (user_id, plan_id);

drop trigger if exists tg_diet_recipes_updated on public.diet_recipes;
create trigger tg_diet_recipes_updated before update on public.diet_recipes
  for each row execute function public.tg_set_updated_at();

alter table public.diet_recipes enable row level security;

drop policy if exists diet_recipes_owner_all on public.diet_recipes;
create policy diet_recipes_owner_all on public.diet_recipes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists diet_recipes_mfa_required on public.diet_recipes;
create policy diet_recipes_mfa_required on public.diet_recipes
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

alter table public.meals
  add column if not exists alternatives jsonb not null default '[]'::jsonb;

alter table public.training_exercises
  add column if not exists alternatives jsonb not null default '[]'::jsonb;

-- -----------------------------------------------------------------------------
-- import_diet_plan: salva anche meals.alternatives & diet_recipes
-- -----------------------------------------------------------------------------
create or replace function public.import_diet_plan(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_plan_id  uuid;
  v_day_id   uuid;
  v_meal_id  uuid;
  v_day      jsonb;
  v_meal     jsonb;
  v_item     jsonb;
  v_rec      jsonb;
  v_di       bigint;
  v_mi       bigint;
  v_ii       bigint;
  v_targets  jsonb := coalesce(p -> 'targets', '{}'::jsonb);
  v_replace  boolean := coalesce(nullif(p ->> 'mode', ''), 'create') = 'replace';
  v_diff     text;
begin
  if v_uid is null then
    raise exception 'Non autenticato' using errcode = '28000';
  end if;
  if nullif(trim(p ->> 'name'), '') is null then
    raise exception 'Payload non valido: name obbligatorio' using errcode = '22023';
  end if;
  if jsonb_typeof(p -> 'days') is distinct from 'array' or jsonb_array_length(p -> 'days') = 0 then
    raise exception 'Payload non valido: days deve contenere almeno un giorno' using errcode = '22023';
  end if;

  if v_replace then
    select id into v_plan_id
      from public.diet_plans
     where user_id = v_uid and lower(name) = lower(trim(p ->> 'name'));
  end if;

  if v_plan_id is null then
    insert into public.diet_plans (
      user_id, name, professional, valid_from, valid_to, is_active,
      target_kcal, target_protein_g, target_carbs_g, target_fat_g, target_fiber_g,
      notes, source, raw_payload
    ) values (
      v_uid,
      trim(p ->> 'name'),
      nullif(trim(p ->> 'professional'), ''),
      nullif(p ->> 'valid_from', '')::date,
      nullif(p ->> 'valid_to', '')::date,
      coalesce(nullif(p ->> 'activate', '')::boolean, true),
      round(nullif(v_targets ->> 'kcal', '')::numeric)::integer,
      nullif(v_targets ->> 'protein_g', '')::numeric,
      nullif(v_targets ->> 'carbs_g', '')::numeric,
      nullif(v_targets ->> 'fat_g', '')::numeric,
      nullif(v_targets ->> 'fiber_g', '')::numeric,
      nullif(trim(p ->> 'notes'), ''),
      coalesce(nullif(p ->> 'source', '')::public.data_source, 'ai_import'),
      p
    )
    returning id into v_plan_id;
  else
    update public.diet_plans set
      professional     = nullif(trim(p ->> 'professional'), ''),
      valid_from       = nullif(p ->> 'valid_from', '')::date,
      valid_to         = nullif(p ->> 'valid_to', '')::date,
      is_active        = coalesce(nullif(p ->> 'activate', '')::boolean, is_active),
      target_kcal      = round(nullif(v_targets ->> 'kcal', '')::numeric)::integer,
      target_protein_g = nullif(v_targets ->> 'protein_g', '')::numeric,
      target_carbs_g   = nullif(v_targets ->> 'carbs_g', '')::numeric,
      target_fat_g     = nullif(v_targets ->> 'fat_g', '')::numeric,
      target_fiber_g   = nullif(v_targets ->> 'fiber_g', '')::numeric,
      notes            = nullif(trim(p ->> 'notes'), ''),
      raw_payload      = p
    where id = v_plan_id;
    delete from public.diet_days where plan_id = v_plan_id;
    delete from public.diet_recipes where plan_id = v_plan_id;
  end if;

  for v_day, v_di in select value, ordinality from jsonb_array_elements(p -> 'days') with ordinality
  loop
    insert into public.diet_days (plan_id, user_id, day_of_week, label, sort_order)
    values (
      v_plan_id, v_uid,
      nullif(v_day ->> 'day_of_week', '')::smallint,
      coalesce(nullif(v_day ->> 'label', ''), 'Giorno ' || v_di),
      v_di
    )
    returning id into v_day_id;

    for v_meal, v_mi in
      select value, ordinality from jsonb_array_elements(coalesce(v_day -> 'meals', '[]'::jsonb)) with ordinality
    loop
      insert into public.meals (day_id, user_id, slot, label, time_hint, notes, alternatives, sort_order)
      values (
        v_day_id, v_uid,
        coalesce(nullif(v_meal ->> 'slot', '')::public.meal_slot, 'other'),
        nullif(trim(v_meal ->> 'label'), ''),
        nullif(v_meal ->> 'time', '')::time,
        nullif(trim(v_meal ->> 'notes'), ''),
        case when jsonb_typeof(v_meal -> 'alternatives') = 'array' then v_meal -> 'alternatives' else '[]'::jsonb end,
        v_mi
      )
      returning id into v_meal_id;

      for v_item, v_ii in
        select value, ordinality from jsonb_array_elements(coalesce(v_meal -> 'items', '[]'::jsonb)) with ordinality
      loop
        insert into public.meal_items (
          meal_id, user_id, food_name, quantity, unit,
          kcal, protein_g, carbs_g, fat_g, fiber_g, alternative_group, notes, sort_order
        ) values (
          v_meal_id, v_uid,
          trim(v_item ->> 'food'),
          nullif(v_item ->> 'quantity', '')::numeric,
          coalesce(nullif(v_item ->> 'unit', ''), 'g'),
          nullif(v_item ->> 'kcal', '')::numeric,
          nullif(v_item ->> 'protein_g', '')::numeric,
          nullif(v_item ->> 'carbs_g', '')::numeric,
          nullif(v_item ->> 'fat_g', '')::numeric,
          nullif(v_item ->> 'fiber_g', '')::numeric,
          nullif(v_item ->> 'alternative_group', '')::smallint,
          nullif(trim(v_item ->> 'notes'), ''),
          v_ii
        );
      end loop;
    end loop;
  end loop;

  if jsonb_typeof(p -> 'recipes') = 'array' then
    for v_rec in select value from jsonb_array_elements(p -> 'recipes')
    loop
      continue when nullif(trim(v_rec ->> 'title'), '') is null;
      v_diff := case when (v_rec ->> 'difficulty') in ('quick', 'elaborate') then v_rec ->> 'difficulty' else 'quick' end;
      insert into public.diet_recipes (
        user_id, plan_id, title, difficulty, prep_minutes, meal_slot,
        kcal, protein_g, carbs_g, fat_g, ingredients, steps, tags, notes
      ) values (
        v_uid,
        v_plan_id,
        trim(v_rec ->> 'title'),
        v_diff,
        nullif(v_rec ->> 'prep_minutes', '')::smallint,
        nullif(trim(v_rec ->> 'meal_slot'), ''),
        round(nullif(v_rec ->> 'kcal', '')::numeric)::integer,
        nullif(v_rec ->> 'protein_g', '')::numeric,
        nullif(v_rec ->> 'carbs_g', '')::numeric,
        nullif(v_rec ->> 'fat_g', '')::numeric,
        case when jsonb_typeof(v_rec -> 'ingredients') = 'array' then v_rec -> 'ingredients' else '[]'::jsonb end,
        public.jsonb_text_array(v_rec -> 'steps'),
        public.jsonb_text_array(v_rec -> 'tags'),
        nullif(trim(v_rec ->> 'notes'), '')
      );
    end loop;
  end if;

  if coalesce(nullif(p ->> 'audit', '')::boolean, true) then
    insert into public.ai_imports (user_id, kind, status, payload, target_ids, applied_at)
    values (v_uid, 'diet', 'applied', p, array[v_plan_id], now());
  end if;

  return v_plan_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- import_training: preserva 0013 (plan_id, day IDs, valid_to) + training_exercises.alternatives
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
          target_rir, rest_seconds, tempo, load_kg, duration_min, superset_group, notes, alternatives, sort_order, technique, set_scheme)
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
          case when jsonb_typeof(v_ex -> 'alternatives') = 'array' then v_ex -> 'alternatives' else '[]'::jsonb end,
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
