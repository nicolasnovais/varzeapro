-- VarzeaPro · Testes de reservas (0008). Rode no SQL Editor depois de 0008.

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
  select ('00000000-0000-4000-a000-0000000008' || lpad(p_n::text, 2, '0'))::uuid
$$;

-- Instante no fuso de São Paulo: hoje + p_days, na hora p_time.
create function vp_test.at(p_days int, p_time text) returns timestamptz language sql stable as $$
  select (((now() at time zone 'America/Sao_Paulo')::date + p_days) + p_time::time) at time zone 'America/Sao_Paulo'
$$;

-- Início em hora cheia entre 2 e 4 horas à frente (menos de 24 h, mais que a antecedência mínima).
create function vp_test.soon() returns timestamptz language sql stable as $$
  select date_trunc('hour', now()) + interval '3 hours'
$$;

create function vp_test.court_id() returns bigint language sql stable security definer as $$
  select c.id from public.courts c join public.venues v on v.id = c.venue_id where v.name = 'VPT Arena Reservas'
$$;

create function vp_test.venue_id() returns bigint language sql stable security definer as $$
  select id from public.venues where name = 'VPT Arena Reservas'
$$;

create function vp_test.team(p_name text) returns bigint language sql stable security definer as $$
  select id from public.teams where name = p_name
$$;

-- Última reserva do time.
create function vp_test.res(p_team text) returns bigint language sql stable security definer as $$
  select r.id from public.reservations r join public.teams t on t.id = r.team_id where t.name = p_team order by r.id desc limit 1
$$;

create function vp_test.notifs(p_n int, p_type text) returns int language sql stable security definer as $$
  select count(*)::int from public.notifications where profile_id = vp_test.uid(p_n) and type = p_type
$$;

grant usage on schema vp_test to authenticated;
grant execute on all functions in schema vp_test to authenticated;

-- 1 = dono, 2 = operador, 3 = capitão Alfa, 4 = vice Alfa, 5 = jogador Alfa, 6 = capitão Beta,
-- 7 = estranho, 8 = moderador de Guarulhos, 20 a 30 = convidados.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', vp_test.uid(i), 'authenticated', 'authenticated',
       'r' || i || '@teste.varzeapro', jsonb_build_object('full_name', 'Reserva ' || i, 'accepted_terms', 'true'),
       '{}', now(), now(), now()
  from (select generate_series(1, 8) as i union all select generate_series(20, 30)) s;

update public.profiles
   set username = 'vpt_r' || right(id::text, 2), nickname = 'R' || right(id::text, 2), birth_date = '1990-01-01',
       position = 'MEI', foot = 'D', avatar_url = 'https://exemplo/x.webp', onboarding_done = true
 where id::text like '00000000-0000-4000-a000-0000000008%';

insert into public.platform_roles (profile_id, role, region_id)
select vp_test.uid(8), 'moderator', id from public.regions where slug = 'guarulhos-sp';

insert into public.teams (slug, name, tag, modality, region_id, color_primary, color_secondary)
select s, n, tg, 'society', (select id from public.regions where slug = 'guarulhos-sp'), '#00E5FF', '#05060C'
  from (values ('vpt-alfa', 'VPT Alfa', 'ALF'), ('vpt-beta', 'VPT Beta', 'BET')) x (s, n, tg);

insert into public.team_members (team_id, profile_id, role, joined_via)
values (vp_test.team('VPT Alfa'), vp_test.uid(3), 'captain', 'founder'),
       (vp_test.team('VPT Alfa'), vp_test.uid(4), 'vice', 'invite_link'),
       (vp_test.team('VPT Alfa'), vp_test.uid(5), 'player', 'invite_link'),
       (vp_test.team('VPT Beta'), vp_test.uid(6), 'captain', 'founder');

insert into public.venues (slug, name, owner_id, region_id, status)
select 'vpt-arena-reservas', 'VPT Arena Reservas', vp_test.uid(1), id, 'approved' from public.regions where slug = 'guarulhos-sp';
insert into public.venue_operators (venue_id, profile_id) values (vp_test.venue_id(), vp_test.uid(2));
insert into public.courts (venue_id, name, modality) values (vp_test.venue_id(), 'Campo 1', 'society');
insert into public.court_hours (court_id, weekday, opens, closes)
select vp_test.court_id(), d, '00:00', '24:00' from generate_series(0, 6) d;
insert into public.court_peaks (court_id, weekday, starts, ends)
select vp_test.court_id(), d, '19:00', '22:00' from generate_series(0, 6) d;
insert into public.court_prices (court_id, minutes, price_cents, peak_price_cents)
values (vp_test.court_id(), 60, 1000, 1500), (vp_test.court_id(), 120, 2000, 2500);
insert into public.court_blocks (court_id, starts_at, ends_at, reason)
values (vp_test.court_id(), vp_test.at(2, '03:00'), vp_test.at(2, '05:00'), 'Manutenção');

-- Pedido
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:00'), 60, 'each')$q$,
  'VP_NOT_TEAM_STAFF', 'R1 jogador comum não pede');

select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:15'), 60, 'each')$q$,
  'VP_SLOT_OUTSIDE_HOURS', 'R2 fora de 30 em 30');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '03:00'), 60, 'each')$q$,
  'VP_SLOT_OUTSIDE_HOURS', 'R3 toca bloqueio');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '23:30'), 60, 'each')$q$,
  'VP_SLOT_OUTSIDE_HOURS', 'R4 passa da meia-noite');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), date_trunc('hour', now()) + interval '30 minutes', 60, 'each')$q$,
  'VP_SLOT_TOO_SOON', 'R5 menos de 1 hora');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(61, '19:00'), 60, 'each')$q$,
  'VP_SLOT_TOO_SOON', 'R6 mais de 60 dias');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:00'), 90, 'each')$q$,
  'VP_DURATION_UNAVAILABLE', 'R7 duração sem preço');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:00'), 60, 'pix')$q$,
  'VP_INVALID_RESERVATION', 'R8 modo de pagamento inválido');
select vp_test.expect_rows($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:00'), 60, 'each')$q$,
  1, 'R9 capitão pede');

select vp_test.as_admin();
select vp_test.check((select price_cents = 1500 and is_peak and status = 'pending' and team_id = vp_test.team('VPT Alfa')
                        from public.reservations where id = vp_test.res('VPT Alfa')), 'R10 preço de pico congelado');
select vp_test.check(vp_test.notifs(1, 'reservation_requested') = 1 and vp_test.notifs(2, 'reservation_requested') = 1,
  'R11 dono e operador avisados');
select vp_test.check((select email_status = 'pending' from public.notifications
                       where profile_id = vp_test.uid(1) and type = 'reservation_requested'), 'R12 pedido vai por e-mail');

select vp_test.as_user(vp_test.uid(6));
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:30'), 60, 'each')$q$,
  'VP_SLOT_UNAVAILABLE', 'R13 sobreposição');

-- Leitura
select vp_test.as_user(vp_test.uid(7));
select vp_test.expect_rows($q$select * from public.court_busy(vp_test.court_id(), vp_test.at(2, '00:00'), vp_test.at(3, '00:00'))$q$,
  2, 'R14 ocupado mostra bloqueio e reserva');
select vp_test.expect_rows($q$select 1 from public.reservations$q$, 0, 'R15 estranho não lê');
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_rows($q$select 1 from public.reservations$q$, 1, 'R16 elenco lê');
select vp_test.as_user(vp_test.uid(2));
select vp_test.expect_rows($q$select 1 from public.reservations$q$, 1, 'R17 operador lê');

-- Resposta
select vp_test.expect_error($q$select public.answer_reservation(vp_test.res('VPT Alfa'), true, null)$q$,
  'VP_NOT_VENUE_OWNER', 'R18 operador não responde');
select vp_test.as_user(vp_test.uid(1));
select public.answer_reservation(vp_test.res('VPT Alfa'), true, null);
select vp_test.expect_error($q$select public.answer_reservation(vp_test.res('VPT Alfa'), false, null)$q$,
  'VP_RESERVATION_CLOSED', 'R19 responder de novo');
select vp_test.as_admin();
select vp_test.check((select status = 'confirmed' from public.reservations where id = vp_test.res('VPT Alfa')), 'R20 confirmada');
select vp_test.check(vp_test.notifs(3, 'reservation_accepted') = 1 and vp_test.notifs(4, 'reservation_accepted') = 1,
  'R21 capitão e vice avisados');

-- Convidados
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error($q$select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'vpt_r20')$q$,
  'VP_NOT_TEAM_STAFF', 'R22 jogador comum não convida');
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'vpt_r05')$q$,
  'VP_GUEST_IN_TEAM', 'R23 elenco não vira convidado');
select vp_test.expect_error($q$select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'ninguem_aqui')$q$,
  'VP_PLAYER_NOT_FOUND', 'R24 username inexistente');
select public.add_reservation_guest(vp_test.res('VPT Alfa'), '@VPT_R20');
select vp_test.expect_error($q$select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'vpt_r20')$q$,
  'VP_GUEST_ALREADY', 'R25 convidado repetido');
select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'vpt_r' || i) from generate_series(21, 29) i;
select vp_test.expect_error($q$select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'vpt_r30')$q$,
  'VP_GUEST_LIMIT', 'R26 décimo primeiro convidado');
select vp_test.expect_rows($q$select * from public.reservation_roster(vp_test.res('VPT Alfa'))$q$, 13, 'R27 lista 3 + 10');
select vp_test.check((select count(*) = 3 from public.reservation_roster(vp_test.res('VPT Alfa')) where origin = 'team'),
  'R28 três do elenco');
select public.remove_reservation_guest(vp_test.res('VPT Alfa'), vp_test.uid(29));
select vp_test.expect_error(format($q$select public.remove_reservation_guest(vp_test.res('VPT Alfa'), %L)$q$, vp_test.uid(29)),
  'VP_GUEST_NOT_FOUND', 'R29 remover de novo');

select vp_test.as_user(vp_test.uid(20));
select vp_test.expect_rows($q$select 1 from public.reservations$q$, 1, 'R30 convidado lê');
select vp_test.check((select origin = 'guest' from public.my_upcoming_reservations() limit 1), 'R31 minhas reservas do convidado');
select vp_test.as_admin();
select vp_test.check(vp_test.notifs(20, 'reservation_guest_added') = 1, 'R32 convidado avisado');

-- Cancelamento
select vp_test.as_user(vp_test.uid(3));
select public.cancel_reservation(vp_test.res('VPT Alfa'), null);
select vp_test.as_admin();
select vp_test.check((select status = 'cancelled_team' from public.reservations where id = vp_test.res('VPT Alfa')),
  'R33 time cancela com mais de 24 h');
select vp_test.check(vp_test.notifs(1, 'reservation_cancelled') = 1, 'R34 dono avisado do cancelamento');

select vp_test.as_user(vp_test.uid(4));
select public.request_reservation(vp_test.court_id(), vp_test.soon(), 60, 'captain');
select vp_test.as_user(vp_test.uid(1));
select public.answer_reservation(vp_test.res('VPT Alfa'), true, null);
select vp_test.as_user(vp_test.uid(4));
select vp_test.expect_error($q$select public.cancel_reservation(vp_test.res('VPT Alfa'), null)$q$,
  'VP_CANCEL_TOO_LATE', 'R35 time não cancela com menos de 24 h');
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error($q$select public.cancel_reservation(vp_test.res('VPT Alfa'), '  ')$q$,
  'VP_NOTE_REQUIRED', 'R36 dono cancela só com motivo');
select public.cancel_reservation(vp_test.res('VPT Alfa'), 'Chuva forte');
select vp_test.as_admin();
select vp_test.check((select status = 'cancelled_owner' and status_reason = 'Chuva forte' from public.reservations
                       where id = vp_test.res('VPT Alfa')), 'R37 dono cancelou');

select vp_test.as_user(vp_test.uid(6));
select public.request_reservation(vp_test.court_id(), vp_test.at(3, '20:00'), 60, 'each');
select public.cancel_reservation(vp_test.res('VPT Beta'), 'Mudamos o dia');
select public.request_reservation(vp_test.court_id(), vp_test.at(4, '20:00'), 60, 'each');
select vp_test.as_user(vp_test.uid(7));
select vp_test.expect_error($q$select public.cancel_reservation(vp_test.res('VPT Beta'), 'x')$q$,
  'VP_FORBIDDEN', 'R38 estranho não cancela');

-- Encerramento
select vp_test.as_admin();
insert into public.reservations (court_id, team_id, starts_at, ends_at, minutes, price_cents, is_peak, payment_mode, status)
values (vp_test.court_id(), vp_test.team('VPT Beta'), date_trunc('hour', now()) - interval '3 hours',
        date_trunc('hour', now()) - interval '2 hours', 60, 1000, false, 'each', 'pending'),
       (vp_test.court_id(), vp_test.team('VPT Beta'), date_trunc('hour', now()) - interval '6 hours',
        date_trunc('hour', now()) - interval '5 hours', 60, 1000, false, 'each', 'confirmed');
select public.close_reservations();
select vp_test.check((select count(*) = 1 from public.reservations
                       where team_id = vp_test.team('VPT Beta') and status = 'rejected' and status_reason = 'sem resposta'),
  'R39 pedido sem resposta expira');
select vp_test.check((select count(*) = 1 from public.reservations
                       where team_id = vp_test.team('VPT Beta') and status = 'completed'), 'R40 confirmada passada conclui');
select vp_test.check(vp_test.notifs(6, 'reservation_expired') = 1, 'R41 capitão avisado da expiração');
select vp_test.check((select count(*) = 1 from public.reservations
                       where team_id = vp_test.team('VPT Beta') and status = 'pending' and starts_at > now()),
  'R42 pedido futuro continua pendente');

select vp_test.as_user(vp_test.uid(1));
select vp_test.check((select completed = 1 and no_show = 0 from public.team_reservation_stats(vp_test.team('VPT Beta'))),
  'R43 histórico do time');

-- Local suspenso e reativado
select vp_test.as_admin();
update public.venues set status = 'suspended' where id = vp_test.venue_id();
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(5, '19:00'), 60, 'each')$q$,
  'VP_VENUE_NOT_APPROVED', 'R44 local suspenso não recebe pedido');
select vp_test.as_user(vp_test.uid(8));
select public.set_venue_status(vp_test.venue_id(), 'approved', null);
select vp_test.as_admin();
select vp_test.check(vp_test.notifs(1, 'venue_reactivated') = 1 and vp_test.notifs(1, 'venue_approved') = 0,
  'R45 reativação avisa só no sino');
select vp_test.check((select email_status is null from public.notifications
                       where profile_id = vp_test.uid(1) and type = 'venue_reactivated'), 'R46 reativação sem e-mail');

-- Limpeza
select vp_test.as_admin();
delete from public.teams where name like 'VPT %';
delete from public.venues where name like 'VPT %';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-0000000008%';
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000008%';
drop schema vp_test cascade;

select 'OK: 008_reservations_test passou' as resultado;
