-- VarzeaPro · Testes dos ajustes de locais (0007b). Rode no SQL Editor depois de 0007b.

create schema vp_test;

create function vp_test.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, false);
  set role authenticated;
end $$;

create function vp_test.as_admin() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', false);
end $$;

create function vp_test.expect_error(p_sql text, p_pattern text, p_label text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm ilike '%' || p_pattern || '%' then return; end if;
    raise exception 'FAIL %: esperava "%", veio "%"', p_label, p_pattern, sqlerrm;
  end;
  raise exception 'FAIL %: esperava erro "%", nenhum ocorreu', p_label, p_pattern;
end $$;

create function vp_test.expect_rows(p_sql text, p_expected int, p_label text) returns void language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  if n <> p_expected then raise exception 'FAIL %: esperava % linha(s), veio %', p_label, p_expected, n; end if;
end $$;

create function vp_test.uid(p_n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-a000-0000000071' || lpad(p_n::text, 2, '0'))::uuid
$$;

-- Lê ids como admin, ignorando RLS.
create function vp_test.venue(p_name text) returns bigint language sql stable security definer as $$
  select id from public.venues where name = p_name
$$;

create function vp_test.court(p_venue text) returns bigint language sql stable security definer as $$
  select c.id from public.courts c join public.venues v on v.id = c.venue_id where v.name = p_venue order by c.id limit 1
$$;

create function vp_test.region(p_slug text) returns bigint language sql stable security definer as $$
  select id from public.regions where slug = p_slug
$$;

create function vp_test.photo_url(p_venue text, p_file text) returns text language sql stable security definer as $$
  select 'https://exemplo.supabase.co/storage/v1/object/public/venues/' || vp_test.venue(p_venue) || '/' || p_file
$$;

grant usage on schema vp_test to authenticated;
grant execute on all functions in schema vp_test to authenticated;

-- 1 = dono A, 2 = moderador de Guarulhos (dono de um local), 3 = operador que será banido
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', vp_test.uid(i), 'authenticated', 'authenticated',
       'v' || i || '@teste.varzeapro', jsonb_build_object('full_name', 'Local ' || i, 'accepted_terms', 'true'),
       '{}', now(), now(), now()
  from generate_series(1, 3) i;

update public.profiles
   set username = 'vpt_v' || right(id::text, 1), nickname = 'V' || right(id::text, 1), birth_date = '1990-01-01',
       position = 'MEI', foot = 'D', avatar_url = 'https://exemplo/x.webp', onboarding_done = true
 where id::text like '00000000-0000-4000-a000-0000000071%';

insert into public.platform_roles (profile_id, role, region_id)
values (vp_test.uid(2), 'moderator', vp_test.region('guarulhos-sp'));

-- Locais montados direto como admin
insert into public.venues (slug, name, owner_id, region_id, cep, street, number, neighborhood, city, state, lat, lng, phone,
                           pix_key, pix_key_type, status, submitted_at)
values ('vpt-hardening-a', 'VPT Hardening A', vp_test.uid(1), vp_test.region('guarulhos-sp'), '07090011', 'Rua Teste', '101',
        'Centro', 'Guarulhos', 'SP', -23.4543, -46.5333, '11912345678', '52998224725', 'cpf', 'approved', now()),
       ('vpt-hardening-m', 'VPT Hardening M', vp_test.uid(2), vp_test.region('guarulhos-sp'), '07090012', 'Rua Teste', '102',
        'Centro', 'Guarulhos', 'SP', -23.4553, -46.5343, '11912345679', '52998224725', 'cpf', 'pending', now());
insert into public.courts (venue_id, name, modality) values (vp_test.venue('VPT Hardening A'), 'Campo 1', 'society');
insert into public.venue_operators (venue_id, profile_id, added_by)
values (vp_test.venue('VPT Hardening A'), vp_test.uid(3), vp_test.uid(1));

-- Auditoria de horários extras e bloqueios
select vp_test.as_user(vp_test.uid(1));
select public.add_court_extra_window(vp_test.court('VPT Hardening A'), (now() at time zone 'America/Sao_Paulo')::date + 3, '08:00', '10:00');
select public.remove_court_extra_window((select id from public.court_extra_windows where court_id = vp_test.court('VPT Hardening A')));
select public.add_court_block(vp_test.court('VPT Hardening A'), now() + interval '1 day', now() + interval '1 day 2 hours', 'Manutenção');
select public.remove_court_block((select id from public.court_blocks where court_id = vp_test.court('VPT Hardening A')));

select vp_test.as_admin();
do $$
begin
  if (select count(*) from public.audit_log where action = 'court_update' and target_id = vp_test.venue('VPT Hardening A')::text
         and payload ->> 'part' = 'extra') <> 2 then
    raise exception 'FAIL H1 auditoria de horário extra (adicionar e remover)';
  end if;
  if (select count(*) from public.audit_log where action = 'court_update' and target_id = vp_test.venue('VPT Hardening A')::text
         and payload ->> 'part' = 'block') <> 2 then
    raise exception 'FAIL H2 auditoria de bloqueio (adicionar e remover)';
  end if;
end $$;

-- Moderador não revisa o próprio local
select vp_test.as_user(vp_test.uid(2));
select vp_test.expect_error($q$select public.review_venue(vp_test.venue('VPT Hardening M'), true, null)$q$,
  'VP_FORBIDDEN', 'H3 moderador aprova o próprio local');
select vp_test.expect_error($q$select public.review_venue(vp_test.venue('VPT Hardening M'), false, 'Ajustar')$q$,
  'VP_FORBIDDEN', 'H4 moderador recusa o próprio local');

-- Operador banido não lê o Pix
select vp_test.as_user(vp_test.uid(3));
select * from public.venue_private(vp_test.venue('VPT Hardening A'));
select vp_test.as_admin();
update public.profiles set banned = true where id = vp_test.uid(3);
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select * from public.venue_private(vp_test.venue('VPT Hardening A'))$q$,
  'VP_FORBIDDEN', 'H5 operador banido perde o Pix');

-- Limpeza
select vp_test.as_admin();
delete from public.venues where name like 'VPT %';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-0000000071%';
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000071%';
drop schema vp_test cascade;

select 'OK: 007b_venues_hardening_test passou' as resultado;
