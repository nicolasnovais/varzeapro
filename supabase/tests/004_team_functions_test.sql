-- VarzeaPro · Testes das funções de time e elenco (0004). Rode depois de 0003 e 0004.
-- A..F jogadores com onboarding; X banido. Usernames vpt_01 a vpt_07.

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
  select ('00000000-0000-4000-a000-0000000002' || lpad(p_n::text, 2, '0'))::uuid
$$;

create function vp_test.team(p_slug text) returns bigint language sql stable security definer as $$
  select id from public.teams where slug = p_slug and dissolved_at is null
$$;

-- Lê o elenco como admin, ignorando RLS.
create function vp_test.member(p_slug text, p_n int) returns public.team_members language sql stable security definer as $$
  select m.* from public.team_members m join public.teams t on t.id = m.team_id
   where t.slug = p_slug and m.profile_id = vp_test.uid(p_n)
$$;

create function vp_test.notified(p_n int, p_type text) returns text language sql stable security definer as $$
  select coalesce(email_status, 'none') from public.notifications
   where profile_id = vp_test.uid(p_n) and type = p_type order by id desc limit 1
$$;

grant usage on schema vp_test to authenticated;
grant execute on all functions in schema vp_test to authenticated;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', vp_test.uid(i), 'authenticated', 'authenticated',
       'f' || i || '@teste.varzeapro', jsonb_build_object('full_name', 'Funcao ' || i, 'accepted_terms', 'true'),
       '{}', now(), now(), now()
  from generate_series(1, 7) i;

update public.profiles
   set username = 'vpt_' || right(id::text, 2), nickname = 'T' || right(id::text, 2), birth_date = '1995-01-01',
       position = 'MEI', foot = 'D', avatar_url = 'https://exemplo/x.webp', onboarding_done = true
 where id::text like '00000000-0000-4000-a000-0000000002%';
update public.profiles set banned = true where id = vp_test.uid(6);

-- 1 = A, 2 = B, 3 = C, 4 = D, 5 = E, 6 = X (banido), 7 = F

-- Criação
select vp_test.as_user(vp_test.uid(1));
select 1 from public.create_team('VPT Unidos', 'UNI', 'society', (select id from public.regions where slug = 'guarulhos-sp'), 'Centro', 1998, '#00FF87', '#0B0F1A');
do $$ begin
  if vp_test.team('vpt-unidos') is null then raise exception 'FAIL F1 slug do time'; end if;
  if (vp_test.member('vpt-unidos', 1)).role <> 'captain' then raise exception 'FAIL F2 criador vira capitão'; end if;
end $$;
select vp_test.expect_error($q$select public.create_team('VPT Outro', 'OUT', 'campo', 1, null, null, '#000000', '#FFFFFF')$q$, 'VP_ALREADY_CAPTAIN', 'F3 capitão não cria segundo time');
select vp_test.expect_error($q$select public.create_team('VPT Mais', 'ma1', 'campo', 1, null, null, '#000000', '#FFFFFF')$q$, 'VP_INVALID_TEAM', 'F4 sigla inválida');

select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.create_team('vpt unidos', 'UNX', 'campo', 1, null, null, '#000000', '#FFFFFF')$q$, 'VP_TEAM_NAME_TAKEN', 'F5 nome repetido');
select vp_test.expect_error($q$select public.create_team('VPT Futuro', 'FUT', 'campo', 1, null, 2999, '#000000', '#FFFFFF')$q$, 'VP_INVALID_TEAM', 'F6 ano no futuro');
select 1 from public.create_team('VPT Vila', 'VIL', 'futsal', (select id from public.regions where slug = 'guarulhos-sp'), null, null, '#FFFFFF', '#000000');

select vp_test.as_user(vp_test.uid(6));
select vp_test.expect_error($q$select public.create_team('VPT Banido', 'BAN', 'campo', 1, null, null, '#000000', '#FFFFFF')$q$, 'VP_FORBIDDEN', 'F7 banido não cria time');

-- Inclusão simples e aceite
select vp_test.as_user(vp_test.uid(3));
select public.include_player(vp_test.team('vpt-vila'), '@VPT_04');
do $$ begin
  if (vp_test.member('vpt-vila', 4)).refuse_until is null then raise exception 'FAIL F8 inclusão abre prazo'; end if;
  if vp_test.notified(4, 'team_inclusion') <> 'pending' then raise exception 'FAIL F9 aviso de inclusão com e-mail'; end if;
end $$;
select vp_test.as_user(vp_test.uid(4));
select public.respond_inclusion(vp_test.team('vpt-vila'), true);
do $$ begin
  if (vp_test.member('vpt-vila', 4)).refuse_until is not null then raise exception 'FAIL F10 aceite fecha prazo'; end if;
end $$;

select vp_test.as_user(vp_test.uid(1));
select public.include_player(vp_test.team('vpt-unidos'), 'vpt_02');
select vp_test.as_user(vp_test.uid(2));
select public.respond_inclusion(vp_test.team('vpt-unidos'), true);

-- Troca com vaga guardada e recusa
select vp_test.as_user(vp_test.uid(1));
select public.include_player(vp_test.team('vpt-unidos'), 'vpt_04');
do $$ begin
  if (vp_test.member('vpt-vila', 4)).status <> 'reserved' then raise exception 'FAIL F11 vaga antiga guardada'; end if;
  if (vp_test.member('vpt-unidos', 4)).status <> 'active' then raise exception 'FAIL F12 troca vale na hora'; end if;
  if vp_test.notified(3, 'team_player_transferred_out') <> 'none' then raise exception 'FAIL F13 capitão antigo avisado sem e-mail'; end if;
end $$;
select vp_test.expect_error($q$select public.include_player(vp_test.team('vpt-unidos'), 'vpt_04')$q$, 'VP_ALREADY_MEMBER', 'F14 já é do time');
select vp_test.expect_error($q$select public.include_player(vp_test.team('vpt-unidos'), 'vpt_03')$q$, 'VP_TARGET_IS_CAPTAIN', 'F15 capitão não é incluído');
select vp_test.expect_error($q$select public.include_player(vp_test.team('vpt-unidos'), 'vpt_06')$q$, 'VP_PLAYER_NOT_FOUND', 'F16 banido não é encontrado');
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.include_player(vp_test.team('vpt-vila'), 'vpt_04')$q$, 'VP_INCLUSION_PENDING', 'F17 sem cadeia de vagas');
select vp_test.as_user(vp_test.uid(4));
select public.respond_inclusion(vp_test.team('vpt-unidos'), false);
do $$ begin
  if (vp_test.member('vpt-vila', 4)).status <> 'active' then raise exception 'FAIL F18 recusa volta ao time antigo'; end if;
  if (vp_test.member('vpt-unidos', 4)).id is not null then raise exception 'FAIL F19 recusa sai do time novo'; end if;
  if vp_test.notified(1, 'team_inclusion_refused') is null then raise exception 'FAIL F20 capitão avisado da recusa'; end if;
end $$;
select vp_test.expect_error($q$select public.respond_inclusion(vp_test.team('vpt-unidos'), false)$q$, 'VP_REFUSE_WINDOW_CLOSED', 'F21 sem prazo aberto');

-- Vaga liberada: recusar deixa sem time
select vp_test.as_user(vp_test.uid(1));
select public.include_player(vp_test.team('vpt-unidos'), 'vpt_04');
select vp_test.as_user(vp_test.uid(4));
select vp_test.expect_error($q$select public.release_reservation(vp_test.team('vpt-vila'), vp_test.uid(4))$q$, 'VP_NOT_CAPTAIN', 'F22 só o capitão libera vaga');
select vp_test.as_user(vp_test.uid(3));
select public.release_reservation(vp_test.team('vpt-vila'), vp_test.uid(4));
select vp_test.as_user(vp_test.uid(4));
select public.respond_inclusion(vp_test.team('vpt-unidos'), false);
do $$ begin
  if exists (select 1 from public.team_members where profile_id = vp_test.uid(4)) then raise exception 'FAIL F23 sem vaga fica sem time'; end if;
  if vp_test.notified(4, 'team_reservation_released') is null then raise exception 'FAIL F24 aviso de vaga liberada'; end if;
end $$;

-- Permissões
select vp_test.as_user(vp_test.uid(2));
select vp_test.expect_error($q$select public.include_player(vp_test.team('vpt-unidos'), 'vpt_05')$q$, 'VP_NOT_TEAM_STAFF', 'F25 jogador não inclui');
select vp_test.expect_error($q$select public.update_team(vp_test.team('vpt-unidos'), 'VPT Hack', 'HAK', 1, null, null, '#000000', '#FFFFFF')$q$, 'VP_NOT_TEAM_STAFF', 'F26 jogador não edita time');

-- Prazo vencido consolidado por vp_settle (o cron vem na Tarefa 5)
select vp_test.as_user(vp_test.uid(3));
select public.include_player(vp_test.team('vpt-vila'), 'vpt_02');
select vp_test.as_admin();
update public.team_members set refuse_until = now() - interval '1 minute' where profile_id = vp_test.uid(2) and status = 'active';
update public.team_members set reserved_until = now() - interval '1 minute' where profile_id = vp_test.uid(2) and status = 'reserved';
select vp_test.as_user(vp_test.uid(2));
select vp_test.expect_error($q$select public.respond_inclusion(vp_test.team('vpt-vila'), false)$q$, 'VP_REFUSE_WINDOW_CLOSED', 'F27 prazo vencido não recusa');
select vp_test.as_admin();
select public.vp_settle(vp_test.uid(2));
do $$ begin
  if (vp_test.member('vpt-vila', 2)).refuse_until is not null then raise exception 'FAIL F28 settle consolida a troca'; end if;
  if (vp_test.member('vpt-unidos', 2)).id is not null then raise exception 'FAIL F29 settle apaga a vaga vencida'; end if;
end $$;

-- Vices
select vp_test.as_user(vp_test.uid(1));
select public.include_player(vp_test.team('vpt-unidos'), 'vpt_05');
select public.include_player(vp_test.team('vpt-unidos'), 'vpt_07');
select public.include_player(vp_test.team('vpt-unidos'), 'vpt_04');
select vp_test.as_user(vp_test.uid(5)); select public.respond_inclusion(vp_test.team('vpt-unidos'), true);
select vp_test.as_user(vp_test.uid(7)); select public.respond_inclusion(vp_test.team('vpt-unidos'), true);
select vp_test.as_user(vp_test.uid(4)); select public.respond_inclusion(vp_test.team('vpt-unidos'), true);
select vp_test.as_user(vp_test.uid(1));
select public.set_vice(vp_test.team('vpt-unidos'), vp_test.uid(5), true);
select public.set_vice(vp_test.team('vpt-unidos'), vp_test.uid(4), true);
select vp_test.expect_error($q$select public.set_vice(vp_test.team('vpt-unidos'), vp_test.uid(7), true)$q$, 'VP_VICE_LIMIT', 'F30 no máximo 2 vices');
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error($q$select public.remove_player(vp_test.team('vpt-unidos'), vp_test.uid(4))$q$, 'VP_NOT_CAPTAIN', 'F31 vice não remove vice');
select vp_test.expect_error($q$select public.remove_player(vp_test.team('vpt-unidos'), vp_test.uid(1))$q$, 'VP_FORBIDDEN', 'F32 ninguém remove o capitão');
select public.remove_player(vp_test.team('vpt-unidos'), vp_test.uid(7));
do $$ begin
  if vp_test.notified(7, 'team_removed') is null then raise exception 'FAIL F33 removido avisado'; end if;
end $$;
select public.update_team(vp_test.team('vpt-unidos'), 'VPT Unidos Novo', 'UNN', (select id from public.regions where slug = 'guarulhos-sp'), '', null, '#112233', '#FFFFFF');
select public.set_team_crest(vp_test.team('vpt-unidos'), 'https://exemplo/escudo.webp');
select vp_test.expect_error($q$select public.set_team_crest(vp_test.team('vpt-unidos'), 'javascript:alert(1)')$q$, 'VP_INVALID_TEAM', 'F34 URL de escudo inválida');
do $$ begin
  if not exists (select 1 from public.teams where slug = 'vpt-unidos' and name = 'VPT Unidos Novo' and tag = 'UNN'
                 and neighborhood is null and crest_url = 'https://exemplo/escudo.webp') then
    raise exception 'FAIL F35 edição mantém slug e grava campos';
  end if;
end $$;

-- Saída e capitania
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error($q$select public.leave_team(vp_test.team('vpt-unidos'))$q$, 'VP_CAPTAIN_CANNOT_LEAVE', 'F36 capitão não sai');
select public.transfer_captaincy(vp_test.team('vpt-unidos'), vp_test.uid(5));
do $$ begin
  if (vp_test.member('vpt-unidos', 5)).role <> 'captain' or (vp_test.member('vpt-unidos', 1)).role <> 'player' then
    raise exception 'FAIL F37 capitania transferida';
  end if;
  if vp_test.notified(5, 'team_captaincy_received') <> 'pending' then raise exception 'FAIL F38 novo capitão recebe e-mail'; end if;
end $$;
select vp_test.as_user(vp_test.uid(4));
select public.leave_team(vp_test.team('vpt-unidos'));
select vp_test.expect_error($q$select public.leave_team(vp_test.team('vpt-unidos'))$q$, 'VP_NOT_MEMBER', 'F39 não sai de time que não é seu');

-- Remoção durante o prazo devolve à vaga guardada
select vp_test.as_user(vp_test.uid(3));
select public.include_player(vp_test.team('vpt-vila'), 'vpt_01');
select public.remove_player(vp_test.team('vpt-vila'), vp_test.uid(1));
do $$ begin
  if (vp_test.member('vpt-unidos', 1)).status <> 'active' then raise exception 'FAIL F40 removido no prazo volta ao antigo'; end if;
end $$;

-- Opt-out de e-mail
select vp_test.as_admin();
update public.profiles set email_notifications = false where id = vp_test.uid(4);
select vp_test.as_user(vp_test.uid(5));
select public.include_player(vp_test.team('vpt-unidos'), 'vpt_04');
do $$ begin
  if vp_test.notified(4, 'team_inclusion') <> 'skipped' then raise exception 'FAIL F41 opt-out pula e-mail'; end if;
end $$;

-- Lista de times
select vp_test.as_user(vp_test.uid(2));
select vp_test.expect_rows($q$select 1 from public.list_teams(null, 'society', 'VPT', 30, 0) where roster_count = 3 and roster_max = 20 and not is_mine$q$, 1, 'F42 list_teams conta elenco');
select vp_test.expect_rows($q$select 1 from public.list_teams(null, 'futsal', null, 30, 0) where is_mine and slug = 'vpt-vila'$q$, 1, 'F43 list_teams marca meu time');

-- Elenco cheio (futsal = 15)
select vp_test.as_admin();
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('00000000-0000-4000-a000-0000000003' || lpad(i::text, 2, '0'))::uuid,
       'authenticated', 'authenticated', 'cheio' || i || '@teste.varzeapro', '{}', '{}', now(), now(), now()
  from generate_series(1, 15) i;
insert into public.team_members (team_id, profile_id, role, joined_via)
select vp_test.team('vpt-vila'), ('00000000-0000-4000-a000-0000000003' || lpad(i::text, 2, '0'))::uuid, 'player', 'request'
  from generate_series(1, 15 - public.vp_roster_count(vp_test.team('vpt-vila'))) i;
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.include_player(vp_test.team('vpt-vila'), 'vpt_07')$q$, 'VP_TEAM_FULL', 'F44 elenco cheio');

-- Dissolução
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error($q$select public.dissolve_team(vp_test.team('vpt-unidos'))$q$, 'VP_NOT_CAPTAIN', 'F45 só o capitão dissolve');
select vp_test.as_user(vp_test.uid(5));
select public.dissolve_team(vp_test.team('vpt-unidos'));
do $$ begin
  if vp_test.team('vpt-unidos') is not null then raise exception 'FAIL F46 time dissolvido'; end if;
  if exists (select 1 from public.team_members m join public.teams t on t.id = m.team_id where t.slug = 'vpt-unidos') then
    raise exception 'FAIL F47 elenco esvaziado';
  end if;
  if vp_test.notified(1, 'team_dissolved') is null then raise exception 'FAIL F48 elenco avisado'; end if;
  if vp_test.notified(4, 'team_dissolved') is null then raise exception 'FAIL F49 incluído no prazo sem vaga guardada é avisado'; end if;
end $$;
select vp_test.expect_rows($q$select 1 from public.list_teams(null, null, 'VPT Unidos', 30, 0)$q$, 0, 'F50 dissolvido some da lista');
-- audit_log só é legível por staff; confere como admin.
select vp_test.as_admin();
do $$ begin
  if not exists (select 1 from public.audit_log where action = 'team_include' and payload ->> 'player' = 'vpt_04') then
    raise exception 'FAIL F51 inclusão auditada';
  end if;
end $$;

-- Limpeza
select vp_test.as_admin();
delete from public.teams where name like 'VPT %';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-%';
delete from auth.users where id::text like '00000000-0000-4000-a000-00000000020%' or id::text like '00000000-0000-4000-a000-0000000003%';
drop schema vp_test cascade;

select 'OK: 004_team_functions_test passou' as resultado;
