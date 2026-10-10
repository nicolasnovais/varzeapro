-- VarzeaPro · Testes de RLS e funções (0002). Rode no SQL Editor depois de 0001 e 0002.
-- A = jogador, B = jogador, M = master de teste. Todos em Guarulhos.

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

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-00000000000a', 'authenticated', 'authenticated', 'a@teste.varzeapro', '{"full_name":"Jogador A","accepted_terms":"true"}', '{}', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-00000000000b', 'authenticated', 'authenticated', 'b@teste.varzeapro', '{"full_name":"Jogador B","accepted_terms":"true"}', '{}', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-00000000000c', 'authenticated', 'authenticated', 'm@teste.varzeapro', '{"full_name":"Master Teste","accepted_terms":"true"}', '{}', now(), now(), now());

insert into public.platform_roles (profile_id, role) values ('00000000-0000-4000-a000-00000000000c', 'master');

-- Jogador A
select vp_test.as_user('00000000-0000-4000-a000-00000000000a');
select vp_test.expect_rows($q$select 1 from public.profiles where id = '00000000-0000-4000-a000-00000000000a'$q$, 1, 'R1 A lê o próprio perfil');
select vp_test.expect_rows($q$update public.profiles set bio = 'invadido' where id = '00000000-0000-4000-a000-00000000000b'$q$, 0, 'R2 A não edita B');
select vp_test.expect_rows($q$update public.profiles set bio = 'Camisa 10' where id = '00000000-0000-4000-a000-00000000000a'$q$, 1, 'R3 A edita a própria bio');
select vp_test.expect_error($q$update public.profiles set xp = 999 where id = '00000000-0000-4000-a000-00000000000a'$q$, 'VP_PROTECTED_FIELD', 'R4 A não muda xp');
select vp_test.expect_error($q$update public.profiles set plan = 'craque' where id = '00000000-0000-4000-a000-00000000000a'$q$, 'VP_PROTECTED_FIELD', 'R5a A não muda plano');
select vp_test.expect_error($q$update public.profiles set banned = true where id = '00000000-0000-4000-a000-00000000000a'$q$, 'VP_PROTECTED_FIELD', 'R5b A não muda banned');
select vp_test.expect_error($q$update public.profiles set onboarding_done = true where id = '00000000-0000-4000-a000-00000000000a'$q$, 'VP_PROTECTED_FIELD', 'R5c A não marca onboarding direto');
select vp_test.expect_error($q$update public.profiles set attr_pac = 61, attr_sho = 60, attr_pas = 60, attr_dri = 60, attr_def = 60, attr_phy = 60 where id = '00000000-0000-4000-a000-00000000000a'$q$, 'VP_ATTR_CAP', 'R6 soma acima de 360');
select vp_test.expect_error($q$update public.profiles set position = 'ATA', attr_pac = 70, attr_sho = 80, attr_pas = 50, attr_dri = 65, attr_def = 30, attr_phy = 60 where id = '00000000-0000-4000-a000-00000000000a'$q$, 'VP_ATTR_CAP', 'R7 overall acima de 65');
select vp_test.expect_rows($q$update public.profiles set position = 'ZAG', attr_pac = 70, attr_sho = 80, attr_pas = 50, attr_dri = 65, attr_def = 30, attr_phy = 60 where id = '00000000-0000-4000-a000-00000000000a'$q$, 1, 'R8a atributos válidos');
select vp_test.expect_rows($q$select 1 from public.profiles where id = '00000000-0000-4000-a000-00000000000a' and overall = 47$q$, 1, 'R8b overall calculado pelo banco');
select vp_test.expect_error($q$insert into public.platform_roles (profile_id, role) values ('00000000-0000-4000-a000-00000000000a', 'master')$q$, 'row-level security', 'R9 A não se promove');
select vp_test.expect_error($q$select public.admin_grant_role('00000000-0000-4000-a000-00000000000a', 'moderator')$q$, 'VP_FORBIDDEN', 'R10 A não concede papel');
select vp_test.expect_rows($q$select 1 from public.audit_log$q$, 0, 'R11a A não lê auditoria');
select vp_test.expect_error($q$select public.complete_onboarding()$q$, 'VP_ONBOARDING_INCOMPLETE', 'R12a onboarding incompleto');
select vp_test.expect_rows($q$update public.profiles set username = 'jogador_a', nickname = 'Zé', birth_date = '1995-01-01', foot = 'D', avatar_url = 'https://exemplo/a.webp' where id = '00000000-0000-4000-a000-00000000000a'$q$, 1, 'R12b preenche perfil');
select public.complete_onboarding();
select vp_test.expect_rows($q$select 1 from public.profiles where id = '00000000-0000-4000-a000-00000000000a' and onboarding_done and onboarding_completed_at is not null$q$, 1, 'R12c onboarding concluído');
select vp_test.expect_error($q$update public.profiles set avatar_url = null where id = '00000000-0000-4000-a000-00000000000a'$q$, 'VP_ONBOARDING_INCOMPLETE', 'R12d não apaga campo obrigatório');
select vp_test.expect_error($q$insert into storage.objects (bucket_id, name) values ('avatars', '00000000-0000-4000-a000-00000000000b/avatar.webp')$q$, 'row-level security', 'R13 A não envia foto na pasta de B');
select vp_test.expect_error($q$select public.daily_summary(now())$q$, 'permission denied', 'R14 A não chama daily_summary');
select vp_test.expect_error($q$select 1 from public.admin_list_users()$q$, 'VP_FORBIDDEN', 'R15 A não lista usuários');

-- Master M
select vp_test.as_user('00000000-0000-4000-a000-00000000000c');
select public.admin_grant_role('00000000-0000-4000-a000-00000000000a', 'moderator', (select id from public.regions where slug = 'guarulhos-sp'));
select vp_test.expect_rows($q$select 1 from public.platform_roles where profile_id = '00000000-0000-4000-a000-00000000000a' and role = 'moderator'$q$, 1, 'R16a master nomeia moderador');
select vp_test.expect_rows($q$select 1 from public.audit_log where action = 'grant_role' and target_id = '00000000-0000-4000-a000-00000000000a'$q$, 1, 'R16b concessão auditada');
select vp_test.expect_rows($q$select 1 from public.admin_list_users('teste.varzeapro') where email is not null$q$, 3, 'R16c master vê e-mails');
select vp_test.expect_error($q$select public.admin_set_banned('00000000-0000-4000-a000-00000000000c', true)$q$, 'VP_FORBIDDEN', 'R16d master não se bane');

-- Moderador A bane B
select vp_test.as_user('00000000-0000-4000-a000-00000000000a');
select vp_test.expect_rows($q$select 1 from public.admin_list_users('Jogador') where email is null and full_name in ('Jogador A', 'Jogador B')$q$, 2, 'R17a moderador lista sem e-mail');
select public.admin_set_banned('00000000-0000-4000-a000-00000000000b', true);
select vp_test.expect_rows($q$select 1 from public.audit_log where action = 'ban' and target_id = '00000000-0000-4000-a000-00000000000b'$q$, 1, 'R17b moderador lê auditoria do ban');
select vp_test.expect_error($q$select public.admin_set_banned('00000000-0000-4000-a000-00000000000c', true)$q$, 'VP_FORBIDDEN', 'R17c moderador não bane master');
select vp_test.expect_error($q$select public.admin_grant_role('00000000-0000-4000-a000-00000000000b', 'partner')$q$, 'VP_FORBIDDEN', 'R17d moderador não concede papel');

-- B banido
select vp_test.as_user('00000000-0000-4000-a000-00000000000b');
select vp_test.expect_rows($q$select 1 from public.profiles where id = '00000000-0000-4000-a000-00000000000b'$q$, 1, 'R18a banido lê o próprio perfil');
select vp_test.expect_rows($q$select 1 from public.profiles where id = '00000000-0000-4000-a000-00000000000a'$q$, 0, 'R18b banido não lê outros');
select vp_test.expect_rows($q$update public.profiles set bio = 'voltei' where id = '00000000-0000-4000-a000-00000000000b'$q$, 0, 'R18c banido não edita');

-- Outro jogador não vê o banido
select vp_test.as_user('00000000-0000-4000-a000-00000000000c');
select public.admin_revoke_role('00000000-0000-4000-a000-00000000000a', 'moderator');
select vp_test.as_user('00000000-0000-4000-a000-00000000000a');
select vp_test.expect_rows($q$select 1 from public.profiles where id = '00000000-0000-4000-a000-00000000000b'$q$, 0, 'R19 jogador comum não vê banido');
select vp_test.expect_rows($q$select 1 from public.platform_roles where profile_id = '00000000-0000-4000-a000-00000000000a'$q$, 0, 'R20 papel revogado');

-- Limpeza
select vp_test.as_admin();
delete from public.audit_log where target_id like '00000000-0000-4000-a000-%' or actor_id::text like '00000000-0000-4000-a000-%';
delete from auth.users where id in ('00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b', '00000000-0000-4000-a000-00000000000c');
drop schema vp_test cascade;

select 'OK: 002_rls_test passou' as resultado;
