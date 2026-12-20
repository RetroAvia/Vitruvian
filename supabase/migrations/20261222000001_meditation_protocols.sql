-- =============================================================================
--  VITRUVIAN · Migrazione 20261222000001 — Protocolli Meditazione Guidata & Zen
--
--  Estende il vincolo CHECK di `public.mind_regulation_sessions.protocol` per
--  registrare nativamente sessioni di meditazione Principiante, Intermedio,
--  Esperto e Timer Zen personalizzato. Completamente idempotente.
-- =============================================================================
begin;

alter table public.mind_regulation_sessions
  drop constraint if exists mind_regulation_sessions_protocol_check;

alter table public.mind_regulation_sessions
  add constraint mind_regulation_sessions_protocol_check
  check (
    protocol in (
      'physiological_sigh',
      'box_breathing',
      'breathing_478',
      'grounding_54321',
      'worry_window',
      'walk_reset',
      'meditation_beginner',
      'meditation_intermediate',
      'meditation_advanced',
      'meditation_custom'
    )
  );

commit;
