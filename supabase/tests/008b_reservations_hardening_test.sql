-- VarzeaPro · Testes dos ajustes de reservas (0008b). Rode no SQL Editor depois de 0008b.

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

create function vp_test.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_label; end if;
end $$;

create function vp_test.uid(p_n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-a000-0000000b08' || lpad(p_n::text, 2, '0'))::uuid
$$;

-- Instante no fuso de São Paulo: hoje + p_days, na hora p_time.
create function vp_test.at(p_days int, p_time text) returns timestamptz language sql stable as $$
  select (((now() at time zone 'America/Sao_Paulo')::date + p_days) + p_time::time) at time zone 'America/Sao_Paulo'
$$;

-- Dia da semana (0 = domingo) de hoje + p_days em São Paulo.
create function vp_test.dow(p_days int) returns int language sql stable as $$
  select extract(dow from (now() at time zone 'America/Sao_Paulo')::date + p_days)::int
$$;

create function vp_test.court_id() returns bigint language sql stable security definer as $$
  select c.id from public.courts c join public.venues v on v.id = c.venue_id where v.name = 'VPT Arena Ajustes'
$$;

create function vp_test.venue_id() returns bigint language sql stable security definer as $$
  select id from public.venues where name = 'VPT Arena Ajustes'
$$;

create function vp_test.team(p_name text) returns bigint language sql stable security definer as $$
  select id from public.teams where name = p_name
$$;

-- Reserva do time que começa no instante dado.
create function vp_test.res_at(p_team text, p_starts timestamptz) returns bigint language sql stable security definer as $$
  select r.id from public.reservations r join public.teams t on t.id = r.team_id
   where t.name = p_team and r.starts_at = p_starts order by r.id desc limit 1
$$;

create function vp_test.notifs(p_n int, p_type text) returns int language sql stable security definer as $$
  select count(*)::int from public.notifications where profile_id = vp_test.uid(p_n) and type = p_type
$$;

-- Resultado de vp_check_slot: 'pico', 'normal' ou o código do erro. Roda como admin (o helper é revogado do app).
create function vp_test.slot(p_days int, p_time text, p_minutes int) returns text language plpgsql as $$
begin
  return case when public.vp_check_slot(vp_test.court_id(), vp_test.at(p_days, p_time), p_minutes) then 'pico' else 'normal' end;
exception when others then
  return sqlerrm;
end $$;

grant usage on schema vp_test to authenticated;
grant execute on all functions in schema vp_test to authenticated;

-- 1 = dono, 2 = operador, 3 = capitão Gama, 4 = jogador Gama, 5 = capitão Delta, 6 = vice Delta, 20 e 21 = convidados.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', vp_test.uid(i), 'authenticated', 'authenticated',
       'h' || i || '@teste.varzeapro', jsonb_build_object('full_name', 'Ajuste ' || i, 'accepted_terms', 'true'),
       '{}', now(), now(), now()
  from (select generate_series(1, 6) as i union all select generate_series(20, 21)) s;

update public.profiles
   set username = 'vpt_h' || right(id::text, 2), nickname = 'H' || right(id::text, 2), birth_date = '1990-01-01',
       position = 'MEI', foot = 'D', avatar_url = 'https://exemplo/x.webp', onboarding_done = true
 where id::text like '00000000-0000-4000-a000-0000000b08%';

insert into public.teams (slug, name, tag, modality, region_id, color_primary, color_secondary)
select s, n, tg, 'society', (select id from public.regions where slug = 'guarulhos-sp'), '#00E5FF', '#05060C'
  from (values ('vpt-gama', 'VPT Gama', 'GAM'), ('vpt-delta', 'VPT Delta', 'DEL')) x (s, n, tg);

insert into public.team_members (team_id, profile_id, role, joined_via)
values (vp_test.team('VPT Gama'), vp_test.uid(3), 'captain', 'founder'),
       (vp_test.team('VPT Gama'), vp_test.uid(4), 'player', 'invite_link'),
       (vp_test.team('VPT Delta'), vp_test.uid(5), 'captain', 'founder'),
       (vp_test.team('VPT Delta'), vp_test.uid(6), 'vice', 'invite_link');

insert into public.venues (slug, name, owner_id, region_id, status)
select 'vpt-arena-ajustes', 'VPT Arena Ajustes', vp_test.uid(1), id, 'approved' from public.regions where slug = 'guarulhos-sp';
insert into public.venue_operators (venue_id, profile_id) values (vp_test.venue_id(), vp_test.uid(2));
insert into public.courts (venue_id, name, modality) values (vp_test.venue_id(), 'Campo 1', 'society');
-- Grade: hoje + 3 abre das 18h à meia-noite (pico 19h–21h); hoje + 4 abre das 18h às 20h, com horário extra das 20h às 22h;
-- os outros dias da semana abrem o dia todo.
insert into public.court_hours (court_id, weekday, opens, closes)
select vp_test.court_id(), d, '00:00', '24:00' from generate_series(0, 6) d where d not in (vp_test.dow(3), vp_test.dow(4));
insert into public.court_hours (court_id, weekday, opens, closes) values (vp_test.court_id(), vp_test.dow(3), '18:00', '24:00');
insert into public.court_hours (court_id, weekday, opens, closes) values (vp_test.court_id(), vp_test.dow(4), '18:00', '20:00');
insert into public.court_peaks (court_id, weekday, starts, ends) values (vp_test.court_id(), vp_test.dow(3), '19:00', '21:00');
insert into public.court_extra_windows (court_id, day, starts, ends)
values (vp_test.court_id(), (now() at time zone 'America/Sao_Paulo')::date + 4, '20:00', '22:00');
insert into public.court_prices (court_id, minutes, price_cents, peak_price_cents) values (vp_test.court_id(), 60, 1000, 1500);

-- Paridade com tests/schedule.test.js (freeStarts)
select vp_test.as_admin();
insert into public.reservations (court_id, team_id, starts_at, ends_at, minutes, price_cents, is_peak, payment_mode, status)
values (vp_test.court_id(), vp_test.team('VPT Gama'), vp_test.at(3, '19:00'), vp_test.at(3, '20:00'), 60, 1500, true, 'each', 'confirmed');
select vp_test.check(vp_test.slot(3, '18:00', 60) = 'normal' and vp_test.slot(3, '20:00', 60) = 'pico',
  'S1 ocupado encostado não bloqueia');
select vp_test.check(vp_test.slot(3, '18:30', 60) = 'VP_SLOT_UNAVAILABLE' and vp_test.slot(3, '19:30', 60) = 'VP_SLOT_UNAVAILABLE',
  'S2 ocupado sobreposto bloqueia');
select vp_test.check(vp_test.slot(3, '20:30', 60) = 'pico' and vp_test.slot(3, '21:00', 60) = 'normal',
  'S3 pico vale pelo início e termina antes do fim da faixa');
select vp_test.check(vp_test.slot(3, '22:30', 90) = 'normal' and vp_test.slot(3, '23:00', 90) = 'VP_SLOT_OUTSIDE_HOURS',
  'S4 1 h 30 até a meia-noite');
select vp_test.check(vp_test.slot(4, '19:00', 60) = 'normal' and vp_test.slot(4, '19:30', 60) = 'VP_SLOT_OUTSIDE_HOURS'
                     and vp_test.slot(4, '20:00', 60) = 'normal' and vp_test.slot(4, '21:00', 60) = 'normal',
  'S5 faixas vizinhas não se somam');
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_rows($q$select public.request_reservation(vp_test.court_id(), vp_test.at(3, '20:00'), 60, 'each')$q$,
  1, 'S6 pedido encostado no ocupado passa');
select vp_test.as_admin();
select vp_test.check((select is_peak and price_cents = 1500 from public.reservations
                       where id = vp_test.res_at('VPT Gama', vp_test.at(3, '20:00'))), 'S7 pedido no pico com preço de pico');

-- Time dissolvido cancela as reservas futuras
select vp_test.as_user(vp_test.uid(5));
select public.request_reservation(vp_test.court_id(), vp_test.at(5, '19:00'), 60, 'each');
select vp_test.as_user(vp_test.uid(6));
select public.request_reservation(vp_test.court_id(), vp_test.at(6, '19:00'), 60, 'captain');
select vp_test.as_user(vp_test.uid(1));
select public.answer_reservation(vp_test.res_at('VPT Delta', vp_test.at(6, '19:00')), true, null);
select vp_test.as_admin();
insert into public.reservations (court_id, team_id, starts_at, ends_at, minutes, price_cents, is_peak, payment_mode, status)
values (vp_test.court_id(), vp_test.team('VPT Delta'), date_trunc('hour', now()) - interval '3 hours',
        date_trunc('hour', now()) - interval '2 hours', 60, 1000, false, 'each', 'confirmed');
delete from public.notifications where profile_id in (vp_test.uid(1), vp_test.uid(2)) and type = 'reservation_cancelled';

select vp_test.as_user(vp_test.uid(5));
select public.dissolve_team(vp_test.team('VPT Delta'));
select vp_test.as_admin();
select vp_test.check((select count(*) = 2 from public.reservations
                       where team_id = vp_test.team('VPT Delta') and status = 'cancelled_team'
                         and status_reason = 'time dissolvido' and cancelled_by = vp_test.uid(5) and starts_at > now()),
  'H1 reservas futuras do time dissolvido canceladas');
select vp_test.check((select count(*) = 1 from public.reservations
                       where team_id = vp_test.team('VPT Delta') and status = 'confirmed' and starts_at < now()),
  'H2 reserva passada fica como estava');
select vp_test.check(vp_test.notifs(1, 'reservation_cancelled') = 2 and vp_test.notifs(2, 'reservation_cancelled') = 2,
  'H3 dono e operador avisados');
select vp_test.check((select count(*) = 2 from public.notifications
                       where profile_id = vp_test.uid(1) and type = 'reservation_cancelled' and email_status = 'pending'
                         and payload ->> 'by' = 'team' and payload ->> 'reason' = 'time dissolvido'
                         and payload ->> 'actor' = 'vpt_h05' and payload ? 'reservation_id'),
  'H4 aviso no formato do cancelamento pelo time, com e-mail');
select vp_test.check((select count(*) = 2 from public.audit_log a
                       join public.reservations r on r.id::text = a.target_id
                      where a.action = 'reservation_cancel_team' and a.target_type = 'reservation'
                        and a.actor_id = vp_test.uid(5) and r.team_id = vp_test.team('VPT Delta')),
  'H5 auditoria do cancelamento');
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_rows($q$select public.request_reservation(vp_test.court_id(), vp_test.at(5, '19:00'), 60, 'each')$q$,
  1, 'H6 horário do time dissolvido fica livre');

-- Aceitar exige time ativo e quadra ativa; recusar continua possível
select vp_test.as_admin();
insert into public.reservations (court_id, team_id, starts_at, ends_at, minutes, price_cents, is_peak, payment_mode, status)
values (vp_test.court_id(), vp_test.team('VPT Delta'), vp_test.at(7, '19:00'), vp_test.at(7, '20:00'), 60, 1000, false, 'each', 'pending');
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error($q$select public.answer_reservation(vp_test.res_at('VPT Delta', vp_test.at(7, '19:00')), true, null)$q$,
  'VP_TEAM_DISSOLVED', 'H7 não aceita pedido de time dissolvido');
select public.answer_reservation(vp_test.res_at('VPT Delta', vp_test.at(7, '19:00')), false, null);
select vp_test.as_admin();
select vp_test.check((select status = 'rejected' from public.reservations
                       where id = vp_test.res_at('VPT Delta', vp_test.at(7, '19:00'))), 'H8 recusa pedido de time dissolvido');

select vp_test.as_user(vp_test.uid(3));
select public.request_reservation(vp_test.court_id(), vp_test.at(7, '20:00'), 60, 'each');
select vp_test.as_admin();
update public.courts set active = false where id = vp_test.court_id();
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error($q$select public.answer_reservation(vp_test.res_at('VPT Gama', vp_test.at(7, '20:00')), true, null)$q$,
  'VP_VENUE_NOT_FOUND', 'H9 não aceita em quadra inativa');
select public.answer_reservation(vp_test.res_at('VPT Gama', vp_test.at(7, '20:00')), false, 'Quadra em reforma');
select vp_test.as_admin();
select vp_test.check((select status = 'rejected' from public.reservations
                       where id = vp_test.res_at('VPT Gama', vp_test.at(7, '20:00'))), 'H10 recusa em quadra inativa');
update public.courts set active = true where id = vp_test.court_id();

-- Lista: convidado que entrou no elenco aparece uma vez só
select vp_test.as_user(vp_test.uid(3));
select public.add_reservation_guest(vp_test.res_at('VPT Gama', vp_test.at(5, '19:00')), 'vpt_h20');
select vp_test.as_admin();
insert into public.team_members (team_id, profile_id, role, joined_via)
values (vp_test.team('VPT Gama'), vp_test.uid(20), 'player', 'invite_link');
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_rows($q$select * from public.reservation_roster(vp_test.res_at('VPT Gama', vp_test.at(5, '19:00')))$q$,
  3, 'H11 lista sem linha repetida');
select vp_test.check((select count(*) filter (where origin = 'guest') = 0
                             and count(*) filter (where origin = 'team' and profile_id = vp_test.uid(20)) = 1
                        from public.reservation_roster(vp_test.res_at('VPT Gama', vp_test.at(5, '19:00')))),
  'H12 quem entrou no elenco conta como elenco, não como convidado');

-- Dono não cancela pedido pendente
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error($q$select public.cancel_reservation(vp_test.res_at('VPT Gama', vp_test.at(5, '19:00')), 'Chuva')$q$,
  'VP_RESERVATION_CLOSED', 'H13 dono não cancela pedido pendente');
select vp_test.as_admin();
select vp_test.check((select status = 'pending' from public.reservations
                       where id = vp_test.res_at('VPT Gama', vp_test.at(5, '19:00'))), 'H14 pedido continua pendente');

-- Pedido pendente com início já passado está encerrado para convidados
insert into public.reservations (court_id, team_id, starts_at, ends_at, minutes, price_cents, is_peak, payment_mode, status)
values (vp_test.court_id(), vp_test.team('VPT Gama'), date_trunc('hour', now()), date_trunc('hour', now()) + interval '2 hours',
        120, 2000, false, 'each', 'pending');
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.add_reservation_guest(vp_test.res_at('VPT Gama', date_trunc('hour', now())), 'vpt_h21')$q$,
  'VP_RESERVATION_CLOSED', 'H15 não convida em pedido pendente já iniciado');
select vp_test.as_admin();
insert into public.reservation_guests (reservation_id, profile_id, added_by)
values (vp_test.res_at('VPT Gama', date_trunc('hour', now())), vp_test.uid(21), vp_test.uid(3));
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error(format($q$select public.remove_reservation_guest(vp_test.res_at('VPT Gama', date_trunc('hour', now())), %L)$q$,
                                   vp_test.uid(21)),
  'VP_RESERVATION_CLOSED', 'H16 não remove convidado de pedido pendente já iniciado');

-- Limpeza
select vp_test.as_admin();
delete from public.teams where name like 'VPT %';
delete from public.venues where name like 'VPT %';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-0000000b08%';
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000b08%';
drop schema vp_test cascade;

select 'OK: 008b_reservations_hardening_test passou' as resultado;
