-- VarzeaPro · Testes do esquema de times (0003). Rode no SQL Editor depois de 0003.
-- Os casos de slugify são os mesmos de tests/team.test.js.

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

grant usage on schema vp_test to authenticated;
grant execute on all functions in schema vp_test to authenticated;

do $$
begin
  if public.slugify('Unidos da Vila Galvão') <> 'unidos-da-vila-galvao' then raise exception 'FAIL T1a slugify acento'; end if;
  if public.slugify('  E.C. São João!! ') <> 'e-c-sao-joao' then raise exception 'FAIL T1b slugify símbolos'; end if;
  if public.slugify('Açúcar & Café FC') <> 'acucar-cafe-fc' then raise exception 'FAIL T1c slugify &'; end if;
  if public.slugify('---') <> '' then raise exception 'FAIL T1d slugify vazio'; end if;
  if public.slugify(repeat('a', 39) || ' bc') <> repeat('a', 39) then raise exception 'FAIL T1e slugify corta hífen final'; end if;
  if char_length(public.slugify(repeat('x', 45))) <> 40 then raise exception 'FAIL T1f slugify 40'; end if;
  if public.team_roster_max('campo') <> 30 or public.team_roster_max('society') <> 20
     or public.team_roster_max('futsal') <> 15 then raise exception 'FAIL T2 limites de elenco'; end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notifications') then
    raise exception 'FAIL T3 notifications fora do Realtime';
  end if;
end $$;

-- A capitão, B jogador, C pediu para entrar, D estranho.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000101', 'authenticated', 'authenticated', 't1@teste.varzeapro', '{"full_name":"Time A","accepted_terms":"true"}', '{}', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000102', 'authenticated', 'authenticated', 't2@teste.varzeapro', '{"full_name":"Time B","accepted_terms":"true"}', '{}', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000103', 'authenticated', 'authenticated', 't3@teste.varzeapro', '{"full_name":"Time C","accepted_terms":"true"}', '{}', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000104', 'authenticated', 'authenticated', 't4@teste.varzeapro', '{"full_name":"Time D","accepted_terms":"true"}', '{}', now(), now(), now());

insert into public.teams (slug, name, tag, modality, region_id, color_primary, color_secondary, created_by)
values
  ('vpt-esquema', 'VPT Esquema', 'ESQ', 'society', (select id from public.regions where slug = 'guarulhos-sp'), '#00FF87', '#0B0F1A', '00000000-0000-4000-a000-000000000101'),
  ('vpt-antigo', 'VPT Antigo', 'ANT', 'campo', (select id from public.regions where slug = 'guarulhos-sp'), '#FFFFFF', '#000000', '00000000-0000-4000-a000-000000000101');
update public.teams set dissolved_at = now() where slug = 'vpt-antigo';

insert into public.team_members (team_id, profile_id, role, joined_via)
select t.id, m.profile_id::uuid, m.role, m.via
  from public.teams t,
       (values ('00000000-0000-4000-a000-000000000101', 'captain', 'founder'),
               ('00000000-0000-4000-a000-000000000102', 'player', 'request')) as m (profile_id, role, via)
 where t.slug = 'vpt-esquema';

insert into public.team_invites (code, team_id, created_by, expires_at)
select 'TESTE23456', id, '00000000-0000-4000-a000-000000000101', now() + interval '7 days' from public.teams where slug = 'vpt-esquema';

insert into public.requests (type, requester_id, team_id)
select 'team_join', '00000000-0000-4000-a000-000000000103', id from public.teams where slug = 'vpt-esquema';

insert into public.notifications (profile_id, type, payload)
values ('00000000-0000-4000-a000-000000000101', 'team_join_request', '{"team_name":"VPT Esquema"}');

-- Restrições
select vp_test.expect_error($q$insert into public.team_members (team_id, profile_id, role, joined_via) select id, '00000000-0000-4000-a000-000000000102', 'player', 'request' from public.teams where slug = 'vpt-antigo'$q$, 'team_members_one_active', 'T4 um time ativo por jogador');
select vp_test.expect_error($q$insert into public.team_members (team_id, profile_id, role, joined_via) select id, '00000000-0000-4000-a000-000000000104', 'captain', 'founder' from public.teams where slug = 'vpt-esquema'$q$, 'team_members_one_captain', 'T5 um capitão por time');
select vp_test.expect_error($q$insert into public.teams (slug, name, tag, modality, region_id, color_primary, color_secondary) values ('vpt-x', 'vpt esquema', 'XXX', 'campo', 1, '#000000', '#000000')$q$, 'teams_name_active', 'T6 nome único sem maiúsculas');
select vp_test.expect_rows($q$insert into public.teams (slug, name, tag, modality, region_id, color_primary, color_secondary) values ('vpt-antigo', 'VPT Antigo', 'ANT', 'campo', (select id from public.regions where slug = 'guarulhos-sp'), '#000000', '#000000')$q$, 1, 'T7 nome de time dissolvido fica livre');
delete from public.teams where slug = 'vpt-antigo' and dissolved_at is null;
select vp_test.expect_error($q$insert into public.teams (slug, name, tag, modality, region_id, color_primary, color_secondary) values ('vpt-y', 'VPT Y', 'abc', 'campo', 1, '#000000', '#000000')$q$, 'check', 'T8 sigla em minúsculas');
select vp_test.expect_error($q$insert into public.team_members (team_id, profile_id, role, status, joined_via) select id, '00000000-0000-4000-a000-000000000104', 'player', 'reserved', 'inclusion' from public.teams where slug = 'vpt-esquema'$q$, 'check', 'T9 vaga guardada exige prazo');
select vp_test.expect_rows($q$select 1 from public.profiles where id = '00000000-0000-4000-a000-000000000101' and email_notifications$q$, 1, 'T10 e-mail ligado por padrão');

-- Estranho D
select vp_test.as_user('00000000-0000-4000-a000-000000000104');
select vp_test.expect_rows($q$select 1 from public.teams where name like 'VPT %'$q$, 1, 'T11 D vê só o time ativo');
select vp_test.expect_rows($q$select 1 from public.team_members m join public.teams t on t.id = m.team_id where t.slug = 'vpt-esquema'$q$, 2, 'T12 D vê o elenco');
select vp_test.expect_rows($q$select 1 from public.team_invites where code = 'TESTE23456'$q$, 0, 'T13 D não vê convites');
select vp_test.expect_rows($q$select 1 from public.requests where requester_id = '00000000-0000-4000-a000-000000000103'$q$, 0, 'T14 D não vê pedidos alheios');
select vp_test.expect_rows($q$select 1 from public.notifications$q$, 0, 'T15 D não vê avisos alheios');
select vp_test.expect_error($q$insert into public.teams (slug, name, tag, modality, region_id, color_primary, color_secondary) values ('vpt-d', 'VPT D', 'DDD', 'campo', 1, '#000000', '#000000')$q$, 'permission denied', 'T16 D não cria time direto');
select vp_test.expect_error($q$update public.team_members set role = 'captain' where profile_id = '00000000-0000-4000-a000-000000000102'$q$, 'permission denied', 'T17 D não muda elenco direto');
select vp_test.expect_error($q$update public.notifications set read_at = now()$q$, 'permission denied', 'T18 D não mexe em avisos');
select vp_test.expect_error($q$select public.vp_settle('00000000-0000-4000-a000-000000000104')$q$, 'permission denied', 'T19 helper interno bloqueado');
do $$ begin
  if public.can_manage_crest((select id::text from public.teams where slug = 'vpt-esquema')) then raise exception 'FAIL T20 D gerencia escudo'; end if;
  if public.can_manage_crest('abc') then raise exception 'FAIL T21 pasta inválida'; end if;
end $$;
select vp_test.expect_error($q$insert into storage.objects (bucket_id, name) select 'crests', id || '/crest.webp' from public.teams where slug = 'vpt-esquema'$q$, 'row-level security', 'T22 D não envia escudo');

-- Capitão A
select vp_test.as_user('00000000-0000-4000-a000-000000000101');
select vp_test.expect_rows($q$select 1 from public.team_invites where code = 'TESTE23456'$q$, 1, 'T23 capitão vê convites');
select vp_test.expect_rows($q$select 1 from public.requests$q$, 1, 'T24 capitão vê pedidos do time');
select vp_test.expect_rows($q$select 1 from public.notifications$q$, 1, 'T25 A vê o próprio aviso');
do $$ begin
  if not public.can_manage_crest((select id::text from public.teams where slug = 'vpt-esquema')) then raise exception 'FAIL T26 capitão gerencia escudo'; end if;
  if not public.is_team_staff((select id from public.teams where slug = 'vpt-esquema')) then raise exception 'FAIL T27 is_team_staff'; end if;
end $$;

-- Autor do pedido C e jogador B
select vp_test.as_user('00000000-0000-4000-a000-000000000103');
select vp_test.expect_rows($q$select 1 from public.requests$q$, 1, 'T28 C vê o próprio pedido');
select vp_test.as_user('00000000-0000-4000-a000-000000000102');
select vp_test.expect_rows($q$select 1 from public.requests$q$, 0, 'T29 jogador comum não vê pedidos');
do $$ begin
  if public.is_team_staff((select id from public.teams where slug = 'vpt-esquema')) then raise exception 'FAIL T30 jogador não é staff'; end if;
end $$;

-- Limpeza
select vp_test.as_admin();
delete from public.teams where name like 'VPT %';
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000001%';
drop schema vp_test cascade;

select 'OK: 003_teams_schema_test passou' as resultado;
