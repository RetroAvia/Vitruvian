-- Vitruvian v2 · Phase 5: Optimize legacy RLS MFA policies for Postgres InitPlan
-- Replaces `array[(select auth.jwt() ->> 'aal')] <@ (select ...)` with the
-- initplan-safe `coalesce(((select auth.jwt()) ->> 'aal'), 'aal1') = 'aal2' or not exists (...)`
-- pattern already used on the newer v2 tables. Preserves exact security/MFA semantics.
begin;

create or replace function public.mfa_satisfied()
returns boolean
language sql
stable
set search_path = ''
as $$
  select
    coalesce(((select auth.jwt()) ->> 'aal'), 'aal1') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select auth.uid()) and f.status = 'verified'
    );
$$;

do $$
declare
  rec record;
  expr text := $expr$
    coalesce(((select auth.jwt()) ->> 'aal'), 'aal1') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select auth.uid()) and f.status = 'verified'
    )
  $expr$;
begin
  for rec in
    select *
    from (values
      ('supplements', 'mfa_required'),
      ('supplement_logs', 'mfa_required'),
      ('push_subscriptions', 'mfa_required'),
      ('profiles', 'mfa_required'),
      ('bia_protocols', 'mfa_required'),
      ('checkups', 'mfa_required'),
      ('bia_readings', 'mfa_required'),
      ('circumferences', 'mfa_required'),
      ('measurement_sites', 'mfa_required'),
      ('diet_plans', 'mfa_required'),
      ('diet_days', 'mfa_required'),
      ('meals', 'mfa_required'),
      ('meal_items', 'mfa_required'),
      ('meal_logs', 'mfa_required'),
      ('ai_imports', 'mfa_required'),
      ('lab_analytes', 'mfa_required'),
      ('lab_reports', 'mfa_required'),
      ('lab_results', 'mfa_required'),
      ('medical_reports', 'mfa_required'),
      ('training_plans', 'mfa_required'),
      ('skincare_routine_steps', 'skincare_steps_mfa_required'),
      ('training_days', 'mfa_required'),
      ('training_exercises', 'mfa_required'),
      ('workouts', 'mfa_required'),
      ('rest_timers', 'mfa_required'),
      ('health_daily', 'mfa_required'),
      ('health_tokens', 'mfa_required'),
      ('thought_journal_entries', 'mfa_required'),
      ('diet_recipes', 'diet_recipes_mfa_required'),
      ('wellbeing_checkins', 'wellbeing_checkins_mfa_required'),
      ('calendar_periods', 'calendar_periods_mfa_required'),
      ('skincare_products', 'skincare_products_mfa_required'),
      ('skincare_routines', 'skincare_routines_mfa_required'),
      ('skincare_logs', 'skincare_logs_mfa_required'),
      ('progress_photos', 'progress_photos_mfa_required'),
      ('exercise_goals', 'exercise_goals_mfa_required'),
      ('extra_meals', 'extra_meals_mfa_required'),
      ('reminder_preferences', 'reminder_preferences_mfa_required'),
      ('mental_daily_logs', 'mfa_required'),
      ('mind_regulation_sessions', 'mfa_required'),
      ('cognitive_daily_load', 'mfa_required')
    ) as t(table_name, policy_name)
  loop
    execute format('drop policy if exists %I on public.%I', rec.policy_name, rec.table_name);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated using (%s) with check (%s)',
      rec.policy_name,
      rec.table_name,
      expr,
      expr
    );
  end loop;
end $$;

commit;
