-- VarzeaPro · Testes do Modo Deus (0010). Rode no SQL Editor depois de 0010.
-- Os casos G9 e G10 usam um horário daqui a 2 a 32 minutos. Se rodar entre 22h58 e 23h28 (São Paulo),
-- o horário cai às 23h30, a hora cheia de 1 h passa de 24h e o G10 falha: rode de novo depois das 23h28.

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

create function vp_test.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_label; end if;
end $$;

create function vp_test.uid(p_n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-a000-0000000d10' || lpad(p_n::text, 2, '0'))::uuid
$$;

create function vp_test.at(p_days int, p_time text) returns timestamptz language sql stable as $$
  select (((now() at time zone 'America/Sao_Paulo')::date + p_days) + p_time::time) at time zone 'America/Sao_Paulo'
$$;

-- Próximo múltiplo de 30 minutos entre 2 e 32 minutos à frente (menos de 1 h, mais de 1 minuto).
create function vp_test.soon() returns timestamptz language sql stable as $$
  select to_timestamp(ceil(extract(epoch from now() + interval '2 minutes') / 1800) * 1800)
$$;

create function vp_test.court_id() returns bigint language sql stable security definer as $$
  select c.id from public.courts c join public.venues v on v.id = c.venue_id where v.name = 'VPT Arena Deus'
$$;

create function vp_test.venue_id() returns bigint language sql stable security definer as $$
  select id from public.venues where name = 'VPT Arena Deus'
$$;

create function vp_test.team(p_name text) returns bigint language sql stable security definer as $$
  select id from public.teams where name = p_name
$$;

create function vp_test.res_at(p_team text, p_starts timestamptz) returns bigint language sql stable security definer as $$
  select r.id from public.reservations r join public.teams t on t.id = r.team_id
   where t.name = p_team and r.starts_at = p_starts order by r.id desc limit 1
$$;

-- Reserva do time que começa daqui a menos de 1 h.
create function vp_test.res_soon(p_team text) returns bigint language sql stable security definer as $$
  select r.id from public.reservations r join public.teams t on t.id = r.team_id
   where t.name = p_team and r.starts_at > now() and r.starts_at < now() + interval '1 hour' order by r.id desc limit 1
$$;

create function vp_test.status(p_res bigint) returns text language sql stable security definer as $$
  select status from public.reservations where id = p_res
$$;

create function vp_test.notifs(p_n int) returns int language sql stable security definer as $$
  select count(*)::int from public.notifications where profile_id = vp_test.uid(p_n)
$$;

create function vp_test.last_audit(p_n int, p_action text) returns jsonb language sql stable security definer as $$
  select payload from public.audit_log where actor_id = vp_test.uid(p_n) and action = p_action order by id desc limit 1
$$;

create function vp_test.captains(p_team bigint) returns int language sql stable security definer as $$
  select count(*)::int from public.team_members where team_id = p_team and role = 'captain' and status = 'active'
$$;

create function vp_test.role_of(p_team bigint, p_n int) returns text language sql stable security definer as $$
  select role from public.team_members where team_id = p_team and profile_id = vp_test.uid(p_n)
$$;

create function vp_test.price60(p_court bigint) returns int language sql stable security definer as $$
  select price_cents from public.court_prices where court_id = p_court and minutes = 60
$$;

create function vp_test.dissolved(p_team bigint) returns boolean language sql stable security definer as $$
  select dissolved_at is not null from public.teams where id = p_team
$$;

grant usage on schema vp_test to authenticated;
grant execute on all functions in schema vp_test to authenticated;

-- 1 = master, 2 = dono do local, 3 = capitão Ômega, 4 = jogador Ômega, 5 = comum sem vínculo, 6 = master banido, 20 = convidado.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', vp_test.uid(i), 'authenticated', 'authenticated',
       'd' || i || '@teste.varzeapro', jsonb_build_object('full_name', 'Deus ' || i, 'accepted_terms', 'true'),
       '{}', now(), now(), now()
  from (select generate_series(1, 6) as i union all select 20) s;

update public.profiles
   set username = 'vpt_d' || right(id::text, 2), nickname = 'D' || right(id::text, 2), birth_date = '1990-01-01',
       position = 'MEI', foot = 'D', avatar_url = 'https://exemplo/x.webp', onboarding_done = true
 where id::text like '00000000-0000-4000-a000-0000000d10%';
update public.profiles set banned = true where id = vp_test.uid(6);

insert into public.platform_roles (profile_id, role) values (vp_test.uid(1), 'master'), (vp_test.uid(6), 'master');

insert into public.teams (slug, name, tag, modality, region_id, color_primary, color_secondary)
select 'vpt-omega', 'VPT Omega', 'OMG', 'society', id, '#00E5FF', '#05060C' from public.regions where slug = 'guarulhos-sp';
insert into public.team_members (team_id, profile_id, role, joined_via)
values (vp_test.team('VPT Omega'), vp_test.uid(3), 'captain', 'founder'),
       (vp_test.team('VPT Omega'), vp_test.uid(4), 'player', 'invite_link');

insert into public.venues (slug, name, owner_id, region_id, status)
select 'vpt-arena-deus', 'VPT Arena Deus', vp_test.uid(2), id, 'approved' from public.regions where slug = 'guarulhos-sp';
insert into public.courts (venue_id, name, modality) values (vp_test.venue_id(), 'Campo 1', 'society');
insert into public.court_hours (court_id, weekday, opens, closes) select vp_test.court_id(), d, '00:00', '24:00' from generate_series(0, 6) d;
insert into public.court_prices (court_id, minutes, price_cents, peak_price_cents) values (vp_test.court_id(), 60, 1000, 1500);

-- Base
select vp_test.as_user(vp_test.uid(1));
select vp_test.check(public.is_god_profile(vp_test.uid(1)), 'G1 master é Deus');
select vp_test.check(not public.is_god_profile(vp_test.uid(6)), 'G2 master banido não é Deus');
select vp_test.check(not public.is_god_profile(vp_test.uid(3)), 'G3 capitão comum não é Deus');

-- Reservas
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error(format($q$select public.request_reservation_as(%s, %s, %L, 60, 'each')$q$,
  vp_test.team('VPT Omega'), vp_test.court_id(), vp_test.at(2, '10:00')), 'VP_FORBIDDEN', 'G4 comum não pede por outro time');
select vp_test.as_user(vp_test.uid(6));
select vp_test.expect_error(format($q$select public.request_reservation_as(%s, %s, %L, 60, 'each')$q$,
  vp_test.team('VPT Omega'), vp_test.court_id(), vp_test.at(2, '10:00')), 'VP_FORBIDDEN', 'G5 master banido não pede');
select vp_test.as_user(vp_test.uid(1));
select public.request_reservation_as(vp_test.team('VPT Omega'), vp_test.court_id(), vp_test.at(2, '10:00'), 60, 'each');
select vp_test.check(vp_test.status(vp_test.res_at('VPT Omega', vp_test.at(2, '10:00'))) = 'pending', 'G6 master pede por qualquer time');
select vp_test.check(vp_test.last_audit(1, 'reservation_request') ->> 'god' = 'true', 'G7 pedido do master auditado como god');
select vp_test.expect_error(format($q$select public.request_reservation_as(%s, %s, %L, 60, 'each')$q$,
  vp_test.team('VPT Omega'), vp_test.court_id(), vp_test.at(2, '10:00')), 'VP_SLOT_UNAVAILABLE', 'G8 trava de horário vale para o master');

-- Antecedência: comum precisa de 1 h; master só depois de agora.
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error(format($q$select public.request_reservation(%s, vp_test.soon(), 60, 'each')$q$,
  vp_test.court_id()), 'VP_SLOT_TOO_SOON', 'G9 capitão comum não pede com menos de 1 h');
select vp_test.as_user(vp_test.uid(1));
select public.request_reservation_as(vp_test.team('VPT Omega'), vp_test.court_id(), vp_test.soon(), 60, 'each');
select vp_test.check(vp_test.res_soon('VPT Omega') is not null, 'G10 master pede para daqui a menos de 1 h');

-- Resposta: comum barrado, master aceita; o master não recebe aviso.
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error(format($q$select public.answer_reservation(%s, true, null)$q$,
  vp_test.res_at('VPT Omega', vp_test.at(2, '10:00'))), 'VP_NOT_VENUE_OWNER', 'G11 comum não responde');
select vp_test.as_user(vp_test.uid(1));
select public.answer_reservation(vp_test.res_at('VPT Omega', vp_test.at(2, '10:00')), true, null);
select vp_test.check(vp_test.status(vp_test.res_at('VPT Omega', vp_test.at(2, '10:00'))) = 'confirmed', 'G12 master aceita');
select vp_test.check(vp_test.notifs(1) = 0, 'G13 master não recebe aviso de local alheio');

-- Convidados
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error(format($q$select public.add_reservation_guest(%s, 'vpt_d20')$q$,
  vp_test.res_at('VPT Omega', vp_test.at(2, '10:00'))), 'VP_NOT_TEAM_STAFF', 'G14 comum não convida');
select vp_test.as_user(vp_test.uid(1));
select public.add_reservation_guest(vp_test.res_at('VPT Omega', vp_test.at(2, '10:00')), 'vpt_d20');
select public.remove_reservation_guest(vp_test.res_at('VPT Omega', vp_test.at(2, '10:00')), vp_test.uid(20));
select vp_test.check(vp_test.last_audit(1, 'reservation_guest_remove') ->> 'god' = 'true', 'G15 master mexe na lista');

-- Histórico
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error(format($q$select * from public.team_reservation_stats(%s)$q$, vp_test.team('VPT Omega')),
  'VP_FORBIDDEN', 'G16 comum não vê histórico');
select vp_test.as_user(vp_test.uid(1));
select vp_test.check((select completed from public.team_reservation_stats(vp_test.team('VPT Omega'))) = 0, 'G17 master vê histórico');

-- Cancelamento: master sem vínculo cancela como dono, com motivo.
select vp_test.expect_error(format($q$select public.cancel_reservation(%s, null)$q$,
  vp_test.res_at('VPT Omega', vp_test.at(2, '10:00'))), 'VP_NOTE_REQUIRED', 'G18 master cancela só com motivo');
select public.cancel_reservation(vp_test.res_at('VPT Omega', vp_test.at(2, '10:00')), 'teste');
select vp_test.check(vp_test.status(vp_test.res_at('VPT Omega', vp_test.at(2, '10:00'))) = 'cancelled_owner', 'G19 master cancela qualquer reserva');

-- Locais
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error(format($q$select public.set_court_prices(%s, '[{"minutes":60,"price_cents":2000,"peak_price_cents":2500}]'::jsonb)$q$,
  vp_test.court_id()), 'VP_NOT_VENUE_OWNER', 'G20 comum não edita local alheio');
select vp_test.as_user(vp_test.uid(1));
select public.set_court_prices(vp_test.court_id(), '[{"minutes":60,"price_cents":2000,"peak_price_cents":2500}]'::jsonb);
select vp_test.check(vp_test.price60(vp_test.court_id()) = 2000, 'G21 master edita preço de local alheio');
select vp_test.check(vp_test.last_audit(1, 'court_update') ->> 'god' = 'true', 'G21b edição de local auditada como god');
select vp_test.check(public.can_manage_venue_photos(vp_test.venue_id()::text), 'G22 master gerencia fotos de local alheio');

-- Times
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error(format($q$select public.transfer_captaincy(%s, %L)$q$, vp_test.team('VPT Omega'), vp_test.uid(4)),
  'VP_NOT_CAPTAIN', 'G23 comum não transfere capitania');
select vp_test.as_user(vp_test.uid(1));
select public.transfer_captaincy(vp_test.team('VPT Omega'), vp_test.uid(4));
select vp_test.check(vp_test.captains(vp_test.team('VPT Omega')) = 1
  and vp_test.role_of(vp_test.team('VPT Omega'), 4) = 'captain'
  and vp_test.role_of(vp_test.team('VPT Omega'), 3) = 'player',
  'G24 master transfere capitania sem deixar dois capitães');
select vp_test.check(public.can_manage_crest(vp_test.team('VPT Omega')::text), 'G25 master gerencia escudo de time alheio');
select public.remove_player(vp_test.team('VPT Omega'), vp_test.uid(3));
select vp_test.check(vp_test.role_of(vp_test.team('VPT Omega'), 3) is null, 'G26 master remove membro');
select vp_test.check(vp_test.last_audit(1, 'team_remove') ->> 'god' = 'true', 'G27 remoção auditada como god');

-- Usuários
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error(format($q$select public.admin_update_profile(%L, 'Novo', 10::smallint, 'ATA')$q$, vp_test.uid(4)),
  'VP_FORBIDDEN', 'G28 comum não edita perfil alheio');
select vp_test.as_user(vp_test.uid(1));
select public.admin_update_profile(vp_test.uid(4), 'Novo', 10::smallint, 'ATA');
select vp_test.as_admin();
select vp_test.check((select nickname = 'Novo' and shirt_number = 10 and "position" = 'ATA' from public.profiles where id = vp_test.uid(4)),
  'G29 master edita perfil');
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error(format($q$select public.admin_set_banned(%L, true)$q$, vp_test.uid(1)), 'VP_FORBIDDEN', 'G30 master não se bane');
select vp_test.expect_error(format($q$select public.admin_revoke_role(%L, 'master')$q$, vp_test.uid(1)), 'VP_INVALID_ROLE',
  'G31 master não remove o próprio papel');

-- Dissolver por último (cancela as reservas abertas do time).
select public.dissolve_team(vp_test.team('VPT Omega'));
select vp_test.check(vp_test.dissolved(vp_test.team('VPT Omega')), 'G32 master dissolve time alheio');
select vp_test.check(vp_test.notifs(1) = 0, 'G34 master não recebe aviso depois das ações de time');

-- Ação comum depois de uma do Deus não herda a marca.
select vp_test.as_user(vp_test.uid(2));
select public.set_court_prices(vp_test.court_id(), '[{"minutes":60,"price_cents":1000,"peak_price_cents":1500}]'::jsonb);
select vp_test.check(not (vp_test.last_audit(2, 'court_update') ? 'god'), 'G33 ação do dono não é marcada como god');

-- Limpeza
select vp_test.as_admin();
delete from public.teams where name like 'VPT %';
delete from public.venues where name like 'VPT %';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-0000000d10%';
delete from public.platform_roles where profile_id::text like '00000000-0000-4000-a000-0000000d10%';
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000d10%';
drop schema vp_test cascade;

select 'OK: 010_god_mode_test passou' as resultado;
