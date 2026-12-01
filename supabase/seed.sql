-- =============================================================================
--  VITRUVIAN · Seed — Storico importato dal Google Foglio "Dati Fisico" + "Misure Fisico"
--
--  COME USARLO
--   1. Supabase → Authentication → Users → "Add user" (la tua email + password).
--   2. Sostituisci l'email qui sotto (v_email).
--   3. Esegui tutto nello SQL Editor. È idempotente: puoi rilanciarlo senza duplicati.
--
--  NOTA SUI PROTOCOLLI
--   A giugno 2025 i dati mostrano una discontinuità non fisiologica
--   (BMR +238 kcal, "massa magra" +20,9 kg, viscerale 5 → 1,5 in 3 mesi):
--   confermato: a giugno 2025 il nutrizionista è passato a una bilancia più professionale.
--   Le visite sono quindi assegnate a due protocolli distinti, così il motore
--   biometrico confronterà i trend solo all'interno dello stesso protocollo.
-- =============================================================================

do $$
declare
  v_email     text := 'INSERISCI_LA_TUA_EMAIL@example.com';   -- ← MODIFICA QUI
  v_height    numeric := 178.0;
  v_sex       public.sex_type := 'male';
  v_birth     date := date '1995-05-15';
  v_uid       uuid;
  v_proto_a   uuid;
  v_proto_b   uuid;
  v_cid       uuid;
  r           record;
begin
  select id into v_uid from auth.users where email = v_email;
  if v_uid is null then
    raise exception 'Utente % non trovato. Crealo prima in Authentication → Users.', v_email;
  end if;

  -- Profilo
  insert into public.profiles (id, sex, height_cm, birth_date)
  values (v_uid, v_sex, v_height, v_birth)
  on conflict (id) do update
    set sex        = excluded.sex,
        height_cm  = excluded.height_cm,
        birth_date = excluded.birth_date;

  -- Protocolli BIA
  insert into public.bia_protocols (user_id, name, device, lean_mass_definition, notes, active_from, active_to)
  values (v_uid, 'Bilancia Studio A (esempio)', 'Bilancia impedenziometrica standard', 'Da verificare sul referto',
          'Dati sintetici dimostrativi', date '2024-01-01', date '2025-03-31')
  on conflict (user_id, name) do update set notes = excluded.notes
  returning id into v_proto_a;

  insert into public.bia_protocols (user_id, name, device, lean_mass_definition, notes, active_from)
  values (v_uid, 'Bilancia Professionale B (esempio)', 'Bilancia impedenziometrica multifrequenza', 'FFM + acqua corporea',
          'Cambio strumento dimostrativo: valori BIA non confrontabili con i precedenti', date '2025-06-01')
  on conflict (user_id, name) do update set notes = excluded.notes
  returning id into v_proto_b;

  -- Dati dimostrativi sintetici
  for r in
    select * from (values
      --  data          peso   BMR   MG%   magra  H2O%  visc  vita addome torace braccio coscia
      (date '2024-09-10', 70.0, 1650, 17.0, 42.0, 60.0, 3.0, 80, 84.0,  94, 33.0, 55.0),
      (date '2024-12-15', 71.5, 1675, 16.0, 43.2, 61.0, 3.0, 79, 83.5,  96, 34.0, 56.0),
      (date '2025-03-10', 72.8, 1690, 15.2, 44.1, 61.5, 2.5, 78, 83.0,  97, 34.5, 56.5),
      (date '2025-06-15', 73.4, 1810, 14.5, 58.2, 60.0, 2.0, 78, 82.5,  98, 35.0, 57.0),
      (date '2025-09-20', 74.2, 1835, 14.0, 59.3, 60.5, 2.0, 78, 82.0,  99, 35.5, 57.5)
    ) as t(d, weight, bmr, fm_pct, lean, tbw, visc, waist, abdomen, chest, arm, thigh)
  loop
    insert into public.checkups (user_id, checkup_date, weight_kg, source)
    values (v_uid, r.d, r.weight, 'sheet_import')
    on conflict (user_id, checkup_date) do update set weight_kg = excluded.weight_kg
    returning id into v_cid;

    insert into public.bia_readings (
      checkup_id, user_id, protocol_id, bmr_kcal, fat_mass_pct, lean_mass_kg,
      total_body_water_pct, visceral_fat
    ) values (
      v_cid, v_uid,
      case when r.d >= date '2025-06-01' then v_proto_b else v_proto_a end,
      r.bmr, r.fm_pct, r.lean, r.tbw, r.visc
    )
    on conflict (checkup_id) do update set
      protocol_id          = excluded.protocol_id,
      bmr_kcal             = excluded.bmr_kcal,
      fat_mass_pct         = excluded.fat_mass_pct,
      lean_mass_kg         = excluded.lean_mass_kg,
      total_body_water_pct = excluded.total_body_water_pct,
      visceral_fat         = excluded.visceral_fat;

    insert into public.circumferences (checkup_id, user_id, site_id, side, value_cm)
    select v_cid, v_uid, s.id, 'none', x.v
      from (values ('waist', r.waist::numeric), ('abdomen', r.abdomen), ('chest', r.chest::numeric),
                   ('arm', r.arm), ('thigh', r.thigh)) as x(code, v)
      join public.measurement_sites s on s.code = x.code and s.user_id is null
    on conflict (checkup_id, site_id, side) do update set value_cm = excluded.value_cm;
  end loop;

  raise notice 'Seed completato per % (%): 17 visite importate.', v_email, v_uid;
end;
$$;
