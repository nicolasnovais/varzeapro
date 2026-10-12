-- VarzeaPro · Testes de pedidos, convites, notificações e prazos (0005). Rode depois de 0003 a 0005.
-- 1 = A capitão Leões, 2 = B sem time, 3 = C capitão Tigres, 4 = D estranho, 5 = E sem time.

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
  select ('00000000-0000-4000-a000-0000000004' || lpad(p_n::text, 2, '0'))::uuid
$$;

create function vp_test.team(p_slug text) returns bigint language sql stable security definer as $$
  select id from public.teams where slug = p_slug and dissolved_at is null
$$;

create function vp_test.last_request(p_n int) returns public.requests language sql stable security definer as $$
  select * from public.requests where requester_id = vp_test.uid(p_n) order by id desc limit 1
$$;

create function vp_test.member(p_slug text, p_n int) returns public.team_members language sql stable security definer as $$
  select m.* from public.team_members m join public.teams t on t.id = m.team_id
   where t.slug = p_slug and m.profile_id = vp_test.uid(p_n)
$$;

create table vp_test.codes (label text primary key, code text);

grant usage on schema vp_test to authenticated;
grant execute on all functions in schema vp_test to authenticated;
grant select, insert on vp_test.codes to authenticated;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', vp_test.uid(i), 'authenticated', 'authenticated',
       'p' || i || '@teste.varzeapro', jsonb_build_object('full_name', 'Pedido ' || i, 'accepted_terms', 'true'),
       '{}', now(), now(), now()
  from generate_series(1, 5) i;

update public.profiles
   set username = 'vpp_' || right(id::text, 2), nickname = 'P' || right(id::text, 2), birth_date = '1995-01-01',
       position = 'MEI', foot = 'D', avatar_url = 'https://exemplo/x.webp', onboarding_done = true
 where id::text like '00000000-0000-4000-a000-0000000004%';

select vp_test.as_user(vp_test.uid(1));
select 1 from public.create_team('VPT Leões', 'LEO', 'campo', (select id from public.regions where slug = 'guarulhos-sp'), null, null, '#F5C542', '#0B0F1A');
select vp_test.as_user(vp_test.uid(3));
select 1 from public.create_team('VPT Tigres', 'TIG', 'society', (select id from public.regions where slug = 'guarulhos-sp'), null, null, '#FF4D6D', '#FFFFFF');

-- Pedidos
select vp_test.as_user(vp_test.uid(2));
select public.request_join(vp_test.team('vpt-leoes'));
select vp_test.expect_error($q$select public.request_join(vp_test.team('vpt-leoes'))$q$, 'VP_REQUEST_PENDING', 'P1 pedido repetido');
select vp_test.expect_rows($q$select 1 from public.requests$q$, 1, 'P2 autor vê o pedido');
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.request_join(vp_test.team('vpt-leoes'))$q$, 'VP_ALREADY_CAPTAIN', 'P3 capitão não pede');
select vp_test.as_user(vp_test.uid(4));
select vp_test.expect_rows($q$select 1 from public.requests$q$, 0, 'P4 estranho não vê pedidos');
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_rows($q$select 1 from public.notifications where type = 'team_join_request' and email_status = 'pending'$q$, 1, 'P5 capitão avisado com e-mail');

select vp_test.as_user(vp_test.uid(2));
select public.cancel_request((vp_test.last_request(2)).id);
select vp_test.expect_error(format('select public.cancel_request(%s)', (vp_test.last_request(2)).id), 'VP_REQUEST_CLOSED', 'P6 cancelar duas vezes');

select public.request_join(vp_test.team('vpt-leoes'));
select vp_test.as_user(vp_test.uid(1));
select public.answer_request((vp_test.last_request(2)).id, false);
do $$ begin
  if (vp_test.last_request(2)).status <> 'rejected' then raise exception 'FAIL P7 pedido recusado'; end if;
end $$;

select vp_test.as_user(vp_test.uid(2));
select public.request_join(vp_test.team('vpt-leoes'));
select vp_test.as_user(vp_test.uid(1));
select public.answer_request((vp_test.last_request(2)).id, true);
do $$ begin
  if (vp_test.member('vpt-leoes', 2)).joined_via <> 'request' then raise exception 'FAIL P8 aprovado entra no time'; end if;
end $$;
select vp_test.expect_error(format('select public.answer_request(%s, true)', (vp_test.last_request(2)).id), 'VP_REQUEST_CLOSED', 'P9 responder duas vezes');
select vp_test.as_user(vp_test.uid(2));
select vp_test.expect_rows($q$select 1 from public.notifications where type = 'team_request_answered' and (payload ->> 'approved')::boolean$q$, 1, 'P10 autor avisado do aceite');

-- Pedido aprovado troca de time sem vaga guardada
select public.request_join(vp_test.team('vpt-tigres'));
select vp_test.as_user(vp_test.uid(3));
select public.answer_request((vp_test.last_request(2)).id, true);
do $$ begin
  if (vp_test.member('vpt-tigres', 2)).status <> 'active' then raise exception 'FAIL P11 mudou para Tigres'; end if;
  if (vp_test.member('vpt-leoes', 2)).id is not null then raise exception 'FAIL P12 sem vaga guardada em pedido'; end if;
end $$;

-- Convites
select vp_test.as_user(vp_test.uid(1));
insert into vp_test.codes values ('leoes', public.create_invite(vp_test.team('vpt-leoes')));
select vp_test.expect_rows($q$select 1 from public.team_invites$q$, 1, 'P13 capitão vê o convite');
select vp_test.as_user(vp_test.uid(4));
select vp_test.expect_rows($q$select 1 from public.team_invites$q$, 0, 'P14 estranho não vê convites');
select vp_test.expect_rows($q$select 1 from public.invite_preview((select code from vp_test.codes where label = 'leoes')) where name = 'VPT Leões' and roster_max = 30$q$, 1, 'P15 prévia do convite');
select public.join_by_invite((select code from vp_test.codes where label = 'leoes'));
do $$ begin
  if (vp_test.member('vpt-leoes', 4)).joined_via <> 'invite_link' or (vp_test.member('vpt-leoes', 4)).refuse_until is not null then
    raise exception 'FAIL P16 entrada por link vale na hora';
  end if;
end $$;
-- team_invites só é legível por staff; confere como admin.
select vp_test.as_admin();
do $$ begin
  if coalesce((select uses from public.team_invites where code = (select code from vp_test.codes where label = 'leoes')), 0) <> 1 then
    raise exception 'FAIL P17 uso contado';
  end if;
end $$;
select vp_test.as_user(vp_test.uid(4));
select vp_test.expect_error($q$select public.join_by_invite((select code from vp_test.codes where label = 'leoes'))$q$, 'VP_ALREADY_MEMBER', 'P18 já é do time');
select vp_test.expect_error($q$select public.create_invite(vp_test.team('vpt-leoes'))$q$, 'VP_NOT_TEAM_STAFF', 'P19 jogador não cria convite');

select vp_test.as_user(vp_test.uid(1));
select public.revoke_invite((select code from vp_test.codes where label = 'leoes'));
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error($q$select public.join_by_invite((select code from vp_test.codes where label = 'leoes'))$q$, 'VP_INVITE_REVOKED', 'P20 convite revogado');
select vp_test.expect_error($q$select public.join_by_invite('ZZZZZZZZZZ')$q$, 'VP_INVITE_NOT_FOUND', 'P21 convite inexistente');

select vp_test.as_user(vp_test.uid(1));
insert into vp_test.codes values ('velho', public.create_invite(vp_test.team('vpt-leoes')));
select vp_test.as_admin();
update public.team_invites set expires_at = now() - interval '1 minute' where code = (select code from vp_test.codes where label = 'velho');
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error($q$select public.join_by_invite((select code from vp_test.codes where label = 'velho'))$q$, 'VP_INVITE_EXPIRED', 'P22 convite expirado');

-- Notificações
select vp_test.as_user(vp_test.uid(2));
select public.mark_notifications_read();
select vp_test.expect_rows($q$select 1 from public.notifications where read_at is null$q$, 0, 'P23 todas lidas');
select vp_test.as_user(vp_test.uid(4));
select vp_test.expect_rows(format($q$select 1 from public.notifications where profile_id = '%s'$q$, vp_test.uid(2)), 0, 'P24 não lê avisos alheios');
select vp_test.expect_error($q$select 1 from public.pending_email_notifications(10)$q$, 'permission denied', 'P25 só service_role lê fila de e-mail');
select vp_test.expect_error($q$select public.process_team_deadlines()$q$, 'permission denied', 'P26 só cron roda prazos');

select vp_test.as_admin();
do $$
declare v_ids bigint[];
begin
  select array_agg(id) into v_ids from public.pending_email_notifications(100) where email like '%teste.varzeapro';
  if coalesce(array_length(v_ids, 1), 0) < 1 then raise exception 'FAIL P27 fila de e-mail vazia'; end if;
  perform public.mark_notifications_emailed(v_ids, 'sent');
  if exists (select 1 from public.notifications where id = any (v_ids) and email_status <> 'sent') then
    raise exception 'FAIL P28 marcados como enviados';
  end if;
  begin
    perform public.mark_notifications_emailed(v_ids, 'lido');
    raise exception 'FAIL P29 status inválido aceito';
  exception when others then
    if sqlerrm not like '%VP_INVALID_STATUS%' then raise; end if;
  end;
end $$;

-- Prazos
select vp_test.as_user(vp_test.uid(5));
select public.request_join(vp_test.team('vpt-tigres'));
select vp_test.as_user(vp_test.uid(1));
select public.include_player(vp_test.team('vpt-leoes'), 'vpp_02');
select vp_test.as_admin();
update public.requests set created_at = now() - interval '15 days' where requester_id = vp_test.uid(5) and status = 'pending';
update public.team_members set refuse_until = now() - interval '1 minute' where profile_id = vp_test.uid(2) and status = 'active';
do $$
declare v_result jsonb := public.process_team_deadlines();
begin
  if (v_result ->> 'settled')::int < 1 or (v_result ->> 'expired')::int < 1 then
    raise exception 'FAIL P30 process_team_deadlines devolveu %', v_result;
  end if;
  if (vp_test.last_request(5)).status <> 'expired' then raise exception 'FAIL P31 pedido expirado'; end if;
  if (vp_test.member('vpt-leoes', 2)).refuse_until is not null then raise exception 'FAIL P32 inclusão consolidada'; end if;
  if (vp_test.member('vpt-tigres', 2)).id is not null then raise exception 'FAIL P33 vaga guardada liberada'; end if;
  if not exists (select 1 from cron.job where jobname = 'vp-team-deadlines' and schedule = '*/15 * * * *') then
    raise exception 'FAIL P34 job do cron';
  end if;
end $$;

-- Limpeza
delete from public.teams where name like 'VPT %';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-%';
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000004%';
drop schema vp_test cascade;

select 'OK: 005_requests_invites_test passou' as resultado;
