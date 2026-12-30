-- Vitruvian v2 Phase 1: persistenza per-account del livello interfaccia (Guidata / Esperta)
alter table public.profiles
  add column if not exists experience_mode text not null default 'pro'
  check (experience_mode in ('guided', 'pro'));

comment on column public.profiles.experience_mode is
  'Livello interfaccia per account: guided (principianti) o pro (esperta).';
