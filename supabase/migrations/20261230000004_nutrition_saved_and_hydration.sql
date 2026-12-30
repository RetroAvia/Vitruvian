-- Vitruvian v2 · Phase 4: Optional cloud persistence for saved meals, custom foods & daily hydration
-- Zero-downtime safe: app works fully via user-scoped localStorage before applying this migration.
begin;

create table if not exists public.nutrition_saved_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  items jsonb not null default '[]'::jsonb,
  total_kcal numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_nutrition_saved_meals_updated on public.nutrition_saved_meals;
create trigger trg_nutrition_saved_meals_updated
  before update on public.nutrition_saved_meals
  for each row execute function public.tg_set_updated_at();

alter table public.nutrition_saved_meals enable row level security;
revoke all on table public.nutrition_saved_meals from public, anon;
grant select, insert, update, delete on table public.nutrition_saved_meals to authenticated;

drop policy if exists "nutrition_saved_meals_owner" on public.nutrition_saved_meals;
create policy "nutrition_saved_meals_owner" on public.nutrition_saved_meals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "nutrition_saved_meals_mfa_required" on public.nutrition_saved_meals;
create policy "nutrition_saved_meals_mfa_required" on public.nutrition_saved_meals
  as restrictive for all to authenticated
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

create table if not exists public.nutrition_custom_foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  brand text null,
  barcode text null,
  kcal_100g numeric not null default 0 check (kcal_100g >= 0),
  protein_100g numeric not null default 0 check (protein_100g >= 0),
  carbs_100g numeric not null default 0 check (carbs_100g >= 0),
  fat_100g numeric not null default 0 check (fat_100g >= 0),
  fiber_100g numeric not null default 0 check (fiber_100g >= 0),
  serving_g numeric null check (serving_g is null or serving_g > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_nutrition_custom_foods_user_barcode
  on public.nutrition_custom_foods (user_id, barcode)
  where barcode is not null;

create index if not exists idx_nutrition_custom_foods_user_created
  on public.nutrition_custom_foods (user_id, created_at desc);

drop trigger if exists trg_nutrition_custom_foods_updated on public.nutrition_custom_foods;
create trigger trg_nutrition_custom_foods_updated
  before update on public.nutrition_custom_foods
  for each row execute function public.tg_set_updated_at();

alter table public.nutrition_custom_foods enable row level security;
revoke all on table public.nutrition_custom_foods from public, anon;
grant select, insert, update, delete on table public.nutrition_custom_foods to authenticated;

drop policy if exists "nutrition_custom_foods_owner" on public.nutrition_custom_foods;
create policy "nutrition_custom_foods_owner" on public.nutrition_custom_foods
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "nutrition_custom_foods_mfa_required" on public.nutrition_custom_foods;
create policy "nutrition_custom_foods_mfa_required" on public.nutrition_custom_foods
  as restrictive for all to authenticated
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

create table if not exists public.nutrition_hydration_logs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  log_date date not null,
  water_ml integer not null default 0 check (water_ml >= 0 and water_ml <= 20000),
  caffeine_mg integer not null default 0 check (caffeine_mg >= 0 and caffeine_mg <= 3000),
  last_caffeine_hour smallint check (last_caffeine_hour is null or (last_caffeine_hour >= 0 and last_caffeine_hour <= 23)),
  electrolytes_taken boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, log_date)
);

drop trigger if exists trg_nutrition_hydration_date on public.nutrition_hydration_logs;
create trigger trg_nutrition_hydration_date
  before insert or update on public.nutrition_hydration_logs
  for each row execute function public.tg_validate_date_column('log_date');

drop trigger if exists trg_nutrition_hydration_updated on public.nutrition_hydration_logs;
create trigger trg_nutrition_hydration_updated
  before update on public.nutrition_hydration_logs
  for each row execute function public.tg_set_updated_at();

alter table public.nutrition_hydration_logs enable row level security;
revoke all on table public.nutrition_hydration_logs from public, anon;
grant select, insert, update, delete on table public.nutrition_hydration_logs to authenticated;

drop policy if exists "nutrition_hydration_owner" on public.nutrition_hydration_logs;
create policy "nutrition_hydration_owner" on public.nutrition_hydration_logs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "nutrition_hydration_mfa_required" on public.nutrition_hydration_logs;
create policy "nutrition_hydration_mfa_required" on public.nutrition_hydration_logs
  as restrictive for all to authenticated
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
