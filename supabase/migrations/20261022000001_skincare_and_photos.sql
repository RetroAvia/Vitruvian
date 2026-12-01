-- =============================================================================
--  VITRUVIAN · Migrazione 0017 (Fase 5) — Skincare & Galleria Foto Privata
--
--  NOTA POSTGRES: `ALTER TYPE ... ADD VALUE` deve stare FUORI da `begin; ... commit;`.
--  1. Tabelle skincare_products, skincare_routines, skincare_routine_steps,
--     skincare_logs, progress_photos (tutte con RLS owner + MFA aal2).
--  2. RPC import_skincare_routine(p jsonb) per import diretto dal Prompt AI Skincare.
--  3. Bucket Storage privato `progress-photos` (max 5 MB, WebP/JPEG/PNG) con
--     policy su `storage.objects` strettamente limitate a questo bucket + cartella
--     `auth.uid()` + MFA `aal2`.
-- =============================================================================

alter type public.import_kind add value if not exists 'skincare';

begin;

create table if not exists public.skincare_products (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  brand      text,
  category   text not null default 'serum' check (
    category in ('cleanser','toner','serum','treatment','moisturizer','spf','exfoliant','mask','eye','lip','hair','other')
  ),
  actives    text[] not null default '{}'::text[],
  pao_months smallint check (pao_months is null or pao_months between 1 and 60),
  opened_at  date,
  is_active  boolean not null default true,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_skincare_products_user on public.skincare_products (user_id, is_active);

drop trigger if exists tg_skincare_products_updated on public.skincare_products;
create trigger tg_skincare_products_updated before update on public.skincare_products
  for each row execute function public.tg_set_updated_at();

alter table public.skincare_products enable row level security;

drop policy if exists skincare_products_owner_all on public.skincare_products;
create policy skincare_products_owner_all on public.skincare_products
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists skincare_products_mfa_required on public.skincare_products;
create policy skincare_products_mfa_required on public.skincare_products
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

create table if not exists public.skincare_routines (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slot       text not null check (slot in ('am', 'pm', 'weekly')),
  name       text not null,
  is_active  boolean not null default true,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_skincare_routines_user on public.skincare_routines (user_id, slot, is_active);

drop trigger if exists tg_skincare_routines_updated on public.skincare_routines;
create trigger tg_skincare_routines_updated before update on public.skincare_routines
  for each row execute function public.tg_set_updated_at();

alter table public.skincare_routines enable row level security;

drop policy if exists skincare_routines_owner_all on public.skincare_routines;
create policy skincare_routines_owner_all on public.skincare_routines
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists skincare_routines_mfa_required on public.skincare_routines;
create policy skincare_routines_mfa_required on public.skincare_routines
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

create table if not exists public.skincare_routine_steps (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  routine_id   uuid not null references public.skincare_routines(id) on delete cascade,
  product_id   uuid references public.skincare_products(id) on delete set null,
  step_order   smallint not null default 1,
  custom_label text,
  frequency    text not null default 'daily',
  notes        text,
  created_at   timestamptz not null default now()
);

create index if not exists idx_skincare_steps_routine on public.skincare_routine_steps (routine_id, step_order);

alter table public.skincare_routine_steps enable row level security;

drop policy if exists skincare_steps_owner_all on public.skincare_routine_steps;
create policy skincare_steps_owner_all on public.skincare_routine_steps
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists skincare_steps_mfa_required on public.skincare_routine_steps;
create policy skincare_steps_mfa_required on public.skincare_routine_steps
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

create table if not exists public.skincare_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  log_date   date not null default current_date,
  am_done    boolean not null default false,
  pm_done    boolean not null default false,
  skin_feel  smallint check (skin_feel is null or skin_feel between 1 and 5),
  irritation boolean not null default false,
  breakout   boolean not null default false,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index if not exists idx_skincare_logs_user_date on public.skincare_logs (user_id, log_date desc);

drop trigger if exists tg_skincare_logs_updated on public.skincare_logs;
create trigger tg_skincare_logs_updated before update on public.skincare_logs
  for each row execute function public.tg_set_updated_at();

drop trigger if exists tg_skincare_logs_date on public.skincare_logs;
create trigger tg_skincare_logs_date before insert or update on public.skincare_logs
  for each row execute function public.tg_validate_date_column('log_date');

alter table public.skincare_logs enable row level security;

drop policy if exists skincare_logs_owner_all on public.skincare_logs;
create policy skincare_logs_owner_all on public.skincare_logs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists skincare_logs_mfa_required on public.skincare_logs;
create policy skincare_logs_mfa_required on public.skincare_logs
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

-- Galleria Foto Progressi Privata (solo metadati in DB, file in bucket privato)
create table if not exists public.progress_photos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  photo_date   date not null default current_date,
  category     text not null check (category in ('physique', 'skincare', 'hair', 'other')),
  angle        text not null default 'front' check (
    angle in ('front', 'side', 'back', 'face_front', 'face_left', 'face_right', 'crown', 'hairline', 'other')
  ),
  storage_path text not null,
  thumb_path   text,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists idx_progress_photos_user_cat_date
  on public.progress_photos (user_id, category, photo_date desc);

drop trigger if exists tg_progress_photos_updated on public.progress_photos;
create trigger tg_progress_photos_updated before update on public.progress_photos
  for each row execute function public.tg_set_updated_at();

drop trigger if exists tg_progress_photos_date on public.progress_photos;
create trigger tg_progress_photos_date before insert or update on public.progress_photos
  for each row execute function public.tg_validate_date_column('photo_date');

alter table public.progress_photos enable row level security;

drop policy if exists progress_photos_owner_all on public.progress_photos;
create policy progress_photos_owner_all on public.progress_photos
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists progress_photos_mfa_required on public.progress_photos;
create policy progress_photos_mfa_required on public.progress_photos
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

-- -----------------------------------------------------------------------------
-- RPC import_skincare_routine: importa prodotti + routine AM/PM/weekly
-- -----------------------------------------------------------------------------
create or replace function public.import_skincare_routine(p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_prod       jsonb;
  v_rout       jsonb;
  v_step       jsonb;
  v_prod_id    uuid;
  v_rout_id    uuid;
  v_prod_map   jsonb := '{}'::jsonb;
  v_pcount     integer := 0;
  v_rcount     integer := 0;
  v_so         smallint;
  v_slot       text;
  v_cat        text;
begin
  if v_uid is null then
    raise exception 'Non autenticato' using errcode = '28000';
  end if;
  if jsonb_typeof(p) is distinct from 'object' then
    raise exception 'Payload non valido' using errcode = '22023';
  end if;

  for v_prod in select value from jsonb_array_elements(coalesce(p -> 'products', '[]'::jsonb))
  loop
    continue when nullif(trim(v_prod ->> 'name'), '') is null;
    v_cat := case when (v_prod ->> 'category') in ('cleanser','toner','serum','treatment','moisturizer','spf','exfoliant','mask','eye','lip','hair','other')
                  then v_prod ->> 'category' else 'other' end;

    select id into v_prod_id
      from public.skincare_products
     where user_id = v_uid
       and lower(name) = lower(trim(v_prod ->> 'name'))
       and lower(coalesce(brand, '')) = lower(coalesce(nullif(trim(v_prod ->> 'brand'), ''), ''))
     limit 1;

    if v_prod_id is null then
      insert into public.skincare_products (
        user_id, name, brand, category, actives, pao_months, opened_at, is_active, notes
      ) values (
        v_uid,
        trim(v_prod ->> 'name'),
        nullif(trim(v_prod ->> 'brand'), ''),
        v_cat,
        public.jsonb_text_array(v_prod -> 'actives'),
        nullif(v_prod ->> 'pao_months', '')::smallint,
        nullif(v_prod ->> 'opened_at', '')::date,
        coalesce(nullif(v_prod ->> 'is_active', '')::boolean, true),
        nullif(trim(v_prod ->> 'notes'), '')
      )
      returning id into v_prod_id;
    else
      update public.skincare_products set
        category   = v_cat,
        actives    = case when cardinality(public.jsonb_text_array(v_prod -> 'actives')) > 0
                          then public.jsonb_text_array(v_prod -> 'actives') else actives end,
        pao_months = coalesce(nullif(v_prod ->> 'pao_months', '')::smallint, pao_months),
        opened_at  = coalesce(nullif(v_prod ->> 'opened_at', '')::date, opened_at),
        is_active  = coalesce(nullif(v_prod ->> 'is_active', '')::boolean, is_active),
        notes      = coalesce(nullif(trim(v_prod ->> 'notes'), ''), notes)
      where id = v_prod_id;
    end if;

    v_prod_map := v_prod_map || jsonb_build_object(lower(trim(v_prod ->> 'name')), v_prod_id);
    v_pcount := v_pcount + 1;
  end loop;

  for v_rout in select value from jsonb_array_elements(coalesce(p -> 'routines', '[]'::jsonb))
  loop
    v_slot := case when (v_rout ->> 'slot') in ('am', 'pm', 'weekly') then v_rout ->> 'slot' else 'am' end;

    update public.skincare_routines
       set is_active = false
     where user_id = v_uid and slot = v_slot and is_active;

    insert into public.skincare_routines (user_id, slot, name, is_active, notes)
    values (
      v_uid,
      v_slot,
      coalesce(nullif(trim(v_rout ->> 'name'), ''), case v_slot when 'am' then 'Routine Mattina' when 'pm' then 'Routine Sera' else 'Trattamenti settimanali' end),
      true,
      nullif(trim(v_rout ->> 'notes'), '')
    )
    returning id into v_rout_id;

    v_so := 0;
    for v_step in select value from jsonb_array_elements(coalesce(v_rout -> 'steps', '[]'::jsonb))
    loop
      v_so := v_so + 1;
      v_prod_id := nullif(v_prod_map ->> lower(coalesce(trim(v_step ->> 'product_name'), '')), '')::uuid;
      if v_prod_id is null and nullif(trim(v_step ->> 'product_name'), '') is not null then
        select id into v_prod_id
          from public.skincare_products
         where user_id = v_uid and lower(name) = lower(trim(v_step ->> 'product_name'))
         limit 1;
      end if;

      insert into public.skincare_routine_steps (
        user_id, routine_id, product_id, step_order, custom_label, frequency, notes
      ) values (
        v_uid,
        v_rout_id,
        v_prod_id,
        coalesce(nullif(v_step ->> 'step_order', '')::smallint, v_so),
        coalesce(nullif(trim(v_step ->> 'product_name'), ''), nullif(trim(v_step ->> 'custom_label'), '')),
        coalesce(nullif(trim(v_step ->> 'frequency'), ''), 'daily'),
        nullif(trim(v_step ->> 'notes'), '')
      );
    end loop;

    v_rcount := v_rcount + 1;
  end loop;

  if coalesce(nullif(p ->> 'audit', '')::boolean, true) then
    insert into public.ai_imports (user_id, kind, status, payload, target_ids, applied_at)
    values (v_uid, 'skincare', 'applied', p, '{}'::uuid[], now());
  end if;

  return jsonb_build_object('products', v_pcount, 'routines', v_rcount);
end;
$$;

revoke all on function public.import_skincare_routine(jsonb) from public, anon;
grant execute on function public.import_skincare_routine(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- Bucket Storage privato `progress-photos` + RLS stretta su `storage.objects`
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

drop policy if exists progress_photos_storage_select on storage.objects;
create policy progress_photos_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  )
  );

drop policy if exists progress_photos_storage_insert on storage.objects;
create policy progress_photos_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  )
  );

drop policy if exists progress_photos_storage_update on storage.objects;
create policy progress_photos_storage_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  )
  )
  with check (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  )
  );

drop policy if exists progress_photos_storage_delete on storage.objects;
create policy progress_photos_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
        from auth.mfa_factors
       where user_id = (select auth.uid()) and status = 'verified'
    )
  )
  );

commit;
