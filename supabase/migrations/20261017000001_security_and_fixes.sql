-- =============================================================================
--  VITRUVIAN · Migrazione 0012 — Sicurezza, Hardening RLS/RPC e Bugfix SQL
--
--  1. Revoca permessi anon/public su helper interni e timer push.
--  2. Aggiunge schedule_rest_timer() atomica e generate_health_token() CSPRNG.
--  3. Consente più account sullo stesso iPhone su push_subscriptions (user_id, endpoint).
--  4. Corregge RLS su lab_results (verifica visibilità analyte).
--  5. Corregge _health_num, _health_sleep_min, ingest_health, trigger su health_daily.
--  6. Corregge workout_summary (1RM & NULL), import_training / save_training_plan
--     (preserva ID giorno e ricollega storici), import_supplements, import_diet_plan.
--  7. Allinea v_checkups (AVG su arm/thigh bilaterali) e v_lab_results (flag + check unità).
--  8. Aggiunge indici mancanti.
-- =============================================================================
begin;

-- Helper MFA riutilizzabile (compatibilità aal2)
create or replace function public.mfa_satisfied()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select array[(select auth.jwt() ->> 'aal')] <@ (
    select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
      from auth.mfa_factors
     where user_id = (select auth.uid()) and status = 'verified'
  );
$$;

revoke all on function public.mfa_satisfied() from public, anon;
grant  execute on function public.mfa_satisfied() to authenticated;

-- -----------------------------------------------------------------------------
-- 1. Hardening permessi RPC & helper interni
-- -----------------------------------------------------------------------------
do $$
begin
  execute 'revoke all on function public._health_num(text) from public, anon';
  execute 'revoke all on function public.workout_summary(jsonb) from public, anon';
  execute 'revoke all on function public.compact_exercises(jsonb) from public, anon';
  execute 'revoke all on function public.normalize_code(text) from public, anon';
  execute 'revoke all on function public.jsonb_text_array(jsonb) from public, anon';
exception when undefined_function then null;
end
$$;

grant execute on function public.workout_summary(jsonb) to authenticated;
grant execute on function public.compact_exercises(jsonb) to authenticated;
grant execute on function public.normalize_code(text) to authenticated;
grant execute on function public.jsonb_text_array(jsonb) to authenticated;

create or replace function public.consume_rest_timer(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_found boolean;
  v_role  text := coalesce(auth.role(), '');
begin
  if v_role = 'service_role' then
    delete from public.rest_timers where id = p_id returning true into v_found;
    delete from public.rest_timers where fire_at < now() - interval '1 day';
  else
    if auth.uid() is null then
      raise exception 'Non autenticato' using errcode = '28000';
    end if;
    delete from public.rest_timers where id = p_id and user_id = auth.uid() returning true into v_found;
    delete from public.rest_timers where user_id = auth.uid() and fire_at < now() - interval '1 day';
  end if;
  return coalesce(v_found, false);
end;
$$;

create or replace function public.drop_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') = 'service_role' then
    delete from public.push_subscriptions where endpoint = p_endpoint;
  else
    if auth.uid() is null then
      raise exception 'Non autenticato' using errcode = '28000';
    end if;
    delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
  end if;
end;
$$;

revoke all on function public.consume_rest_timer(uuid) from public, anon;
grant  execute on function public.consume_rest_timer(uuid) to authenticated, service_role;
revoke all on function public.drop_push_subscription(text) from public, anon;
grant  execute on function public.drop_push_subscription(text) to authenticated, service_role;

create or replace function public.schedule_rest_timer(p_id uuid, p_fire_at timestamptz)
returns void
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
  delete from public.rest_timers where user_id = v_uid;
  insert into public.rest_timers (id, user_id, fire_at) values (p_id, v_uid, p_fire_at);
end;
$$;

revoke all on function public.schedule_rest_timer(uuid, timestamptz) from public, anon;
grant  execute on function public.schedule_rest_timer(uuid, timestamptz) to authenticated;

create or replace function public.generate_health_token()
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_token text;
  v_hash  text;
begin
  if v_uid is null then
    raise exception 'Non autenticato' using errcode = '28000';
  end if;
  v_token := 'vt_' || encode(extensions.gen_random_bytes(24), 'hex');
  v_hash  := encode(extensions.digest(v_token, 'sha256'), 'hex');
  insert into public.health_tokens (user_id, token_hash, created_at, last_used_at)
  values (v_uid, v_hash, now(), null)
  on conflict (user_id) do update set
    token_hash   = excluded.token_hash,
    created_at   = now(),
    last_used_at = null;
  return v_token;
end;
$$;

revoke all on function public.generate_health_token() from public, anon;
grant  execute on function public.generate_health_token() to authenticated;

-- -----------------------------------------------------------------------------
-- 2. push_subscriptions multi-account + lab_results RLS
-- -----------------------------------------------------------------------------
do $$
declare
  v_con text;
begin
  select c.conname into v_con
    from pg_constraint c
    join pg_class r on r.oid = c.conrelid
    join pg_namespace n on n.oid = r.relnamespace
   where n.nspname = 'public'
     and r.relname = 'push_subscriptions'
     and c.contype = 'u'
     and array_length(c.conkey, 1) = 1
     and exists (
       select 1 from pg_attribute a
        where a.attrelid = r.oid and a.attnum = c.conkey[1] and a.attname = 'endpoint'
     );
  if v_con is not null then
    execute format('alter table public.push_subscriptions drop constraint %I', v_con);
  end if;
end
$$;

create unique index if not exists push_subscriptions_user_endpoint_uidx
  on public.push_subscriptions (user_id, endpoint);

drop policy if exists lab_results_owner_all on public.lab_results;
create policy lab_results_owner_all on public.lab_results
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.lab_analytes a
       where a.id = analyte_id
         and (a.user_id is null or a.user_id = (select auth.uid()))
    )
  );

-- -----------------------------------------------------------------------------
-- 3. Health Daily: parser numeri & sonno sicuri + trigger
-- -----------------------------------------------------------------------------
create or replace function public._health_num(t text)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  s     text;
  v_neg boolean := false;
begin
  if t is null then
    return null;
  end if;
  s := btrim(t);
  if s = '' then
    return null;
  end if;
  if left(s, 1) = '-' then
    v_neg := true;
    s := substr(s, 2);
  end if;
  -- Estrae il primo token numerico valido (evita di concatenare "7 h 30 min" in 730)
  s := substring(s from '([0-9]+(?:[.,][0-9]+)*)');
  if s is null or s = '' then
    return null;
  end if;
  -- "8.432" o "1.234,5" → formato migliaia italiano
  if s ~ '^\d{1,3}(\.\d{3})+(,\d+)?$' then
    s := replace(s, '.', '');
    s := replace(s, ',', '.');
  -- "8,432" o "1,234.5" → migliaia anglosassoni
  elsif s ~ '^\d{1,3}(,\d{3})+(\.\d+)?$' then
    s := replace(s, ',', '');
  else
    s := replace(s, ',', '.');
  end if;
  if v_neg then
    return -(s::numeric);
  end if;
  return s::numeric;
exception when others then
  return null;
end;
$$;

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

  -- Numero puro senza unità: <= 20 è in ore (a meno che > 20 -> minuti, > 1440 -> secondi)
  if val <= 20 then
    return round(val * 60);
  elsif val <= 1440 then
    return round(val);
  elsif val <= 86400 then
    return round(val / 60);
  end if;
  return null;
end;
$$;

revoke all on function public._health_num(text) from public, anon;
revoke all on function public._health_sleep_min(text) from public, anon;

create or replace function public.ingest_health(
  p_token text,
  p_date text default null,
  p_steps text default null,
  p_active_kcal text default null,
  p_resting_hr text default null,
  p_hrv text default null,
  p_sleep_hours text default null,
  p_weight_kg text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid;
  v_day    date;
  v_num    numeric;
  v_steps  integer;
  v_kcal   numeric;
  v_hr     numeric;
  v_hrv    numeric;
  v_sleep  numeric;
  v_weight numeric;
begin
  if p_token is null or length(p_token) < 20 or length(p_token) > 200 then
    raise exception 'Codice non valido' using errcode = '28000';
  end if;
  select user_id into v_user
    from public.health_tokens
   where token_hash = encode(extensions.digest(btrim(p_token), 'sha256'), 'hex');
  if v_user is null then
    raise exception 'Codice non valido' using errcode = '28000';
  end if;

  if p_date is null or btrim(p_date) = '' then
    v_day := (now() at time zone 'Europe/Rome')::date;
  elsif p_date ~ '^\d{4}-\d{2}-\d{2}' then
    v_day := substr(p_date, 1, 10)::date;
  elsif p_date ~ '^\d{1,2}/\d{1,2}/\d{4}' then
    v_day := to_date(substring(p_date from '^\d{1,2}/\d{1,2}/\d{4}'), 'DD/MM/YYYY');
  else
    raise exception 'Formato data non supportato' using errcode = '22008';
  end if;

  if v_day > (now() at time zone 'Europe/Rome')::date + 1 or v_day < date '2000-01-01' then
    raise exception 'Data non valida' using errcode = '22008';
  end if;

  v_num := public._health_num(p_steps);        v_steps := case when v_num between 0 and 200000 then round(v_num)::integer end;
  v_num := public._health_num(p_active_kcal);  v_kcal := case when v_num between 0 and 20000 then round(v_num) end;
  v_num := public._health_num(p_resting_hr);   v_hr := case when v_num between 20 and 220 then round(v_num, 1) end;
  v_num := public._health_num(p_hrv);          v_hrv := case when v_num between 1 and 500 then round(v_num, 1) end;
  v_sleep := public._health_sleep_min(p_sleep_hours);
  v_num := public._health_num(p_weight_kg);    v_weight := case when v_num between 20 and 400 then round(v_num, 2) end;

  if coalesce(v_steps::numeric, v_kcal, v_hr, v_hrv, v_sleep, v_weight) is null then
    return jsonb_build_object('ok', true, 'day', v_day, 'empty', true);
  end if;

  insert into public.health_daily as h (user_id, day, steps, active_kcal, resting_hr, hrv_ms, sleep_min, weight_kg, updated_at)
  values (v_user, v_day, v_steps, v_kcal, v_hr, v_hrv, v_sleep, v_weight, now())
  on conflict (user_id, day) do update set
    steps       = greatest(excluded.steps, h.steps),
    active_kcal = greatest(excluded.active_kcal, h.active_kcal),
    resting_hr  = coalesce(excluded.resting_hr, h.resting_hr),
    hrv_ms      = coalesce(excluded.hrv_ms, h.hrv_ms),
    sleep_min   = coalesce(excluded.sleep_min, h.sleep_min),
    weight_kg   = coalesce(excluded.weight_kg, h.weight_kg),
    updated_at  = now();

  update public.health_tokens set last_used_at = now() where user_id = v_user;

  return jsonb_build_object(
    'ok', true, 'day', v_day,
    'steps', v_steps, 'active_kcal', v_kcal, 'resting_hr', v_hr, 'hrv_ms', v_hrv,
    'sleep_min', v_sleep, 'weight_kg', v_weight
  );
end;
$$;

drop trigger if exists set_updated_at on public.health_daily;
create trigger set_updated_at before update on public.health_daily
  for each row execute function public.tg_set_updated_at();

drop trigger if exists validate_health_day on public.health_daily;
create trigger validate_health_day before insert or update of day on public.health_daily
  for each row execute function public.tg_validate_date_column('day');

-- -----------------------------------------------------------------------------
-- 4. Training: fix workout_summary + import_training + save_training_plan
-- -----------------------------------------------------------------------------
create or replace function public.workout_summary(p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_data order by ord), '[]'::jsonb)
  from (
    select e.ord, jsonb_strip_nulls(jsonb_build_object(
      'c', e.v ->> 'c',
      'n', e.v ->> 'n',
      'min', (e.v ->> 'm')::numeric,
      'sets', (select count(*) from jsonb_array_elements(coalesce(e.v -> 's', '[]'::jsonb)) s where coalesce((s ->> 3)::int, 0) <> 1),
      'reps', (select sum((s ->> 0)::int) from jsonb_array_elements(coalesce(e.v -> 's', '[]'::jsonb)) s where coalesce((s ->> 3)::int, 0) <> 1),
      'vol', (select round(sum(coalesce((s ->> 1)::numeric, 0) * (s ->> 0)::int), 1) from jsonb_array_elements(coalesce(e.v -> 's', '[]'::jsonb)) s where coalesce((s ->> 3)::int, 0) <> 1),
      'maxr', (select max((s ->> 0)::int) from jsonb_array_elements(coalesce(e.v -> 's', '[]'::jsonb)) s where coalesce((s ->> 3)::int, 0) <> 1),
      'e1rm', (
        select round(max(case when (s ->> 0)::int = 1 then (s ->> 1)::numeric
                              else (s ->> 1)::numeric * (1 + least((s ->> 0)::int, 12) / 30.0) end), 1)
          from jsonb_array_elements(coalesce(e.v -> 's', '[]'::jsonb)) s
         where coalesce((s ->> 3)::int, 0) <> 1 and coalesce((s ->> 1)::numeric, 0) > 0 and (s ->> 0)::int > 0
      ),
      'top', (
        select jsonb_build_array((s ->> 1)::numeric, (s ->> 0)::int)
          from jsonb_array_elements(coalesce(e.v -> 's', '[]'::jsonb)) s
         where coalesce((s ->> 3)::int, 0) <> 1 and coalesce((s ->> 1)::numeric, 0) > 0 and (s ->> 0)::int > 0
         order by (case when (s ->> 0)::int = 1 then (s ->> 1)::numeric
                        else (s ->> 1)::numeric * (1 + least((s ->> 0)::int, 12) / 30.0) end) desc
         limit 1
      )
    )) as row_data
    from jsonb_array_elements(coalesce(p, '[]'::jsonb)) with ordinality as e(v, ord)
  ) q
$$;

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
           )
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
      insert into public.workouts (user_id, workout_date, plan_day_id, title, duration_min, session_rpe, notes, source, exercises)
      values (
        v_uid, (v_w ->> 'date')::date,
        nullif(v_days ->> lower(coalesce(trim(v_w ->> 'day_label'), '')), '')::uuid,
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

-- -----------------------------------------------------------------------------
-- 5. Supplements & Diet RPC bugfixes
-- -----------------------------------------------------------------------------
create or replace function public.import_supplements(p jsonb)
returns uuid[]
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_ids   uuid[] := '{}';
  v_s     jsonb;
  v_id    uuid;
  v_name  text;
  v_brand text;
  v_form  text;
  v_freq  text;
begin
  if v_uid is null then
    raise exception 'Non autenticato' using errcode = '28000';
  end if;
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p -> 'supplements') is distinct from 'array' then
    raise exception 'Payload non valido: supplements obbligatorio' using errcode = '22023';
  end if;

  for v_s in select value from jsonb_array_elements(p -> 'supplements')
  loop
    v_name := nullif(trim(v_s ->> 'name'), '');
    continue when v_name is null;
    v_brand := nullif(trim(v_s ->> 'brand'), '');
    v_form  := case when (v_s ->> 'form') in ('capsule','tablet','softgel','powder','liquid','drops','gummy','sachet','other')
                    then v_s ->> 'form' else null end;
    v_freq  := case when (v_s ->> 'frequency') in ('daily','training_days','weekly','as_needed','cycle')
                    then v_s ->> 'frequency' else null end;

    select id into v_id
      from public.supplements
     where user_id = v_uid
       and lower(name) = lower(v_name)
       and lower(coalesce(brand, '')) = lower(coalesce(v_brand, ''));

    if v_id is null then
      insert into public.supplements (
        user_id, name, brand, form, dose_label, servings_per_day, timing, frequency, days_per_week,
        ingredients, purpose, notes, start_date, end_date, is_active, source, raw_payload)
      values (
        v_uid, v_name, v_brand, coalesce(v_form, 'other'),
        nullif(trim(v_s ->> 'dose_label'), ''),
        coalesce(nullif(v_s ->> 'servings_per_day', '')::numeric, 1),
        public.jsonb_text_array(v_s -> 'timing'),
        coalesce(v_freq, 'daily'),
        nullif(v_s ->> 'days_per_week', '')::smallint,
        case when jsonb_typeof(v_s -> 'ingredients') = 'array' then v_s -> 'ingredients' else '[]'::jsonb end,
        nullif(trim(v_s ->> 'purpose'), ''),
        nullif(trim(v_s ->> 'notes'), ''),
        nullif(v_s ->> 'start_date', '')::date,
        nullif(v_s ->> 'end_date', '')::date,
        coalesce(nullif(v_s ->> 'is_active', '')::boolean, true),
        coalesce(nullif(p ->> 'source', '')::public.data_source, 'ai_import'),
        v_s
      )
      returning id into v_id;
    else
      update public.supplements set
        form             = coalesce(v_form, form),
        dose_label       = coalesce(nullif(trim(v_s ->> 'dose_label'), ''), dose_label),
        servings_per_day = coalesce(nullif(v_s ->> 'servings_per_day', '')::numeric, servings_per_day),
        timing           = case when cardinality(public.jsonb_text_array(v_s -> 'timing')) > 0
                                then public.jsonb_text_array(v_s -> 'timing') else timing end,
        frequency        = coalesce(v_freq, frequency),
        days_per_week    = coalesce(nullif(v_s ->> 'days_per_week', '')::smallint, days_per_week),
        ingredients      = case when jsonb_typeof(v_s -> 'ingredients') = 'array'
                                 and jsonb_array_length(v_s -> 'ingredients') > 0
                                then v_s -> 'ingredients' else ingredients end,
        purpose          = coalesce(nullif(trim(v_s ->> 'purpose'), ''), purpose),
        notes            = coalesce(nullif(trim(v_s ->> 'notes'), ''), notes),
        start_date       = coalesce(nullif(v_s ->> 'start_date', '')::date, start_date),
        end_date         = coalesce(nullif(v_s ->> 'end_date', '')::date, end_date),
        is_active        = coalesce(nullif(v_s ->> 'is_active', '')::boolean, is_active),
        raw_payload      = v_s
      where id = v_id;
    end if;

    v_ids := v_ids || v_id;
  end loop;

  if coalesce(nullif(p ->> 'deactivate_missing', '')::boolean, false) then
    update public.supplements
       set is_active = false,
           end_date  = coalesce(end_date, current_date)
     where user_id = v_uid and is_active and not (id = any (v_ids));
  end if;

  if coalesce(nullif(p ->> 'audit', '')::boolean, true) then
    insert into public.ai_imports (user_id, kind, status, payload, target_ids, applied_at)
    values (v_uid, 'supplement', 'applied', p, v_ids, now());
  end if;

  return v_ids;
end;
$$;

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
  v_di       bigint;
  v_mi       bigint;
  v_ii       bigint;
  v_targets  jsonb := coalesce(p -> 'targets', '{}'::jsonb);
  v_replace  boolean := coalesce(nullif(p ->> 'mode', ''), 'create') = 'replace';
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
      insert into public.meals (day_id, user_id, slot, label, time_hint, notes, sort_order)
      values (
        v_day_id, v_uid,
        coalesce(nullif(v_meal ->> 'slot', '')::public.meal_slot, 'other'),
        nullif(trim(v_meal ->> 'label'), ''),
        nullif(v_meal ->> 'time', '')::time,
        nullif(trim(v_meal ->> 'notes'), ''),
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

  if coalesce(nullif(p ->> 'audit', '')::boolean, true) then
    insert into public.ai_imports (user_id, kind, status, payload, target_ids, applied_at)
    values (v_uid, 'diet', 'applied', p, array[v_plan_id], now());
  end if;

  return v_plan_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Viste v_checkups & v_lab_results
-- -----------------------------------------------------------------------------
create or replace view public.v_checkups
with (security_invoker = true)
as
select
  c.id,
  c.user_id,
  c.checkup_date,
  c.weight_kg,
  c.professional,
  c.notes,
  c.source,
  b.protocol_id,
  bp.name                                                          as protocol_name,
  b.bmr_kcal,
  b.fat_mass_pct,
  b.lean_mass_kg,
  b.muscle_mass_kg,
  b.bone_mass_kg,
  b.total_body_water_pct,
  b.visceral_fat,
  b.phase_angle_deg,
  b.metabolic_age,
  b.extra                                                          as bia_extra,
  round(c.weight_kg * b.fat_mass_pct / 100, 2)                     as fat_mass_kg,
  round(c.weight_kg * (1 - b.fat_mass_pct / 100), 2)               as ffm_kg,
  round(c.weight_kg * b.total_body_water_pct / 100, 2)             as tbw_kg,
  round(b.lean_mass_kg / nullif(c.weight_kg, 0) * 100, 1)          as lean_mass_pct,
  circ.waist_cm,
  circ.abdomen_cm,
  circ.chest_cm,
  circ.arm_cm,
  circ.thigh_cm,
  circ.hips_cm,
  circ.all_sites,
  p.height_cm,
  round(c.weight_kg / power(p.height_cm / 100, 2), 2)              as bmi,
  round(c.weight_kg * (1 - b.fat_mass_pct / 100)
        / power(p.height_cm / 100, 2), 2)                          as ffmi,
  round(c.weight_kg * (1 - b.fat_mass_pct / 100)
        / power(p.height_cm / 100, 2)
        + 6.1 * (1.8 - p.height_cm / 100), 2)                      as ffmi_normalized,
  round(circ.waist_cm / nullif(p.height_cm, 0), 3)                 as waist_to_height,
  round(circ.waist_cm / nullif(circ.abdomen_cm, 0), 3)             as waist_to_abdomen,
  round(circ.waist_cm / nullif(circ.hips_cm, 0), 3)                as waist_to_hip,
  row_number() over w_asc                                          as visit_number,
  (c.checkup_date - lag(c.checkup_date) over w_asc)                as days_since_prev
from public.checkups c
left join public.bia_readings  b  on b.checkup_id = c.id
left join public.bia_protocols bp on bp.id = b.protocol_id
left join public.profiles      p  on p.id = c.user_id
left join lateral (
  select
    max(ci.value_cm) filter (where s.code = 'waist')   as waist_cm,
    max(ci.value_cm) filter (where s.code = 'abdomen') as abdomen_cm,
    max(ci.value_cm) filter (where s.code = 'chest')   as chest_cm,
    round(avg(ci.value_cm) filter (where s.code = 'arm'), 1)   as arm_cm,
    round(avg(ci.value_cm) filter (where s.code = 'thigh'), 1) as thigh_cm,
    max(ci.value_cm) filter (where s.code = 'hips')    as hips_cm,
    coalesce(
      jsonb_object_agg(
        s.code || case when ci.side = 'none' then '' else '_' || ci.side::text end,
        ci.value_cm
      ) filter (where ci.id is not null),
      '{}'::jsonb
    ) as all_sites
  from public.circumferences ci
  join public.measurement_sites s on s.id = ci.site_id
  where ci.checkup_id = c.id
) circ on true
window w_asc as (partition by c.user_id order by c.checkup_date);

create or replace view public.v_lab_results
with (security_invoker = true)
as
with eff as (
  select
    r.id,
    r.user_id,
    r.report_id,
    rep.report_date,
    rep.lab_name,
    rep.fasting,
    a.id          as analyte_id,
    a.code,
    a.name,
    a.category,
    a.digits,
    a.sort_order,
    coalesce(r.unit, a.unit) as unit,
    r.value,
    r.value_text,
    r.note,
    (r.unit is null or a.unit is null or lower(btrim(r.unit)) = lower(btrim(a.unit))) as unit_match,
    (r.ref_low is not null or r.ref_high is not null) as ref_from_lab,
    r.ref_low  as r_low,
    r.ref_high as r_high,
    case when p.sex = 'female' then a.ref_low_f else a.ref_low_m end as a_low,
    case when p.sex = 'female' then a.ref_high_f else a.ref_high_m end as a_high
  from public.lab_results r
  join public.lab_reports rep on rep.id = r.report_id
  join public.lab_analytes a  on a.id = r.analyte_id
  left join public.profiles p on p.id = r.user_id
)
select
  id,
  user_id,
  report_id,
  report_date,
  lab_name,
  fasting,
  analyte_id,
  code,
  name,
  category,
  digits,
  sort_order,
  unit,
  value,
  value_text,
  note,
  case when ref_from_lab then r_low  when unit_match then a_low  else null end as ref_low,
  case when ref_from_lab then r_high when unit_match then a_high else null end as ref_high,
  ref_from_lab,
  case
    when value is null then 'unknown'::public.lab_flag
    when (case when ref_from_lab then r_low  when unit_match then a_low  else null end) is null
     and (case when ref_from_lab then r_high when unit_match then a_high else null end) is null then 'unknown'::public.lab_flag
    when (case when ref_from_lab then r_low  when unit_match then a_low  else null end) is not null
     and value < (case when ref_from_lab then r_low  when unit_match then a_low  else null end) then 'low'::public.lab_flag
    when (case when ref_from_lab then r_high when unit_match then a_high else null end) is not null
     and value > (case when ref_from_lab then r_high when unit_match then a_high else null end) then 'high'::public.lab_flag
    else 'normal'::public.lab_flag
  end as flag
from eff;

-- -----------------------------------------------------------------------------
-- 7. Indici mancanti
-- -----------------------------------------------------------------------------
create index if not exists workouts_user_plan_day_idx on public.workouts (user_id, plan_day_id);
create index if not exists rest_timers_fire_at_idx on public.rest_timers (fire_at);

commit;
