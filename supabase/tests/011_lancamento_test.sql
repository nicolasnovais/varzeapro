-- VarzeaPro · Testes do Lançamento 1 (0011). Rode no SQL Editor depois de 0011.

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
  select ('00000000-0000-4000-a000-0000000e11' || lpad(p_n::text, 2, '0'))::uuid
$$;

create function vp_test.notifs(p_n int, p_type text) returns int language sql stable security definer as $$
  select count(*)::int from public.notifications where profile_id = vp_test.uid(p_n) and type = p_type
$$;

create function vp_test.seen(p_n int) returns text language sql stable security definer as $$
  select last_seen_release from public.profiles where id = vp_test.uid(p_n)
$$;

-- anon também precisa chamar vp_test.check no caso L16 (visitante).
grant usage on schema vp_test to authenticated, anon;
grant execute on all functions in schema vp_test to authenticated, anon;

-- 1 = jogador, 2 = sem onboarding, 3 = banido, 4 = master de teste.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', vp_test.uid(i), 'authenticated', 'authenticated',
       'e' || i || '@teste.varzeapro', jsonb_build_object('full_name', 'Lanc ' || i, 'accepted_terms', 'true'),
       '{}', now(), now(), now()
  from generate_series(1, 4) i;

update public.profiles
   set username = 'vpt_e' || right(id::text, 2), nickname = 'E' || right(id::text, 2), birth_date = '1990-01-01',
       position = 'MEI', foot = 'D', avatar_url = 'https://exemplo/x.webp', onboarding_done = true
 where id::text like '00000000-0000-4000-a000-0000000e11%';
update public.profiles set onboarding_done = false where id = vp_test.uid(2);
update public.profiles set banned = true where id = vp_test.uid(3);
insert into public.platform_roles (profile_id, role) values (vp_test.uid(4), 'master');

insert into public.app_releases (version, title, items) values ('2099.01.01', 'Versão de teste', '["Item de teste"]');

-- Novidades
select vp_test.as_user(vp_test.uid(1));
select vp_test.check((select count(*) from public.app_releases where version = '2099.01.01') = 1, 'L1 jogador lê novidades');
select public.ack_release('2099.01.01');
select vp_test.check(vp_test.seen(1) = '2099.01.01', 'L2 ack grava a versão');
select vp_test.check(vp_test.notifs(1, 'release_news') = 1, 'L3 ack cria um aviso no sino');
select public.ack_release('2099.01.01');
select vp_test.check(vp_test.notifs(1, 'release_news') = 1, 'L4 segundo ack não duplica');
select vp_test.expect_error($q$select public.ack_release('1999.01.01')$q$, 'VP_RELEASE_NOT_FOUND', 'L5 versão inexistente');
select vp_test.check((select email_status from public.notifications
                       where profile_id = vp_test.uid(1) and type = 'release_news' limit 1) is null,
  'L6 aviso de novidades não vai por e-mail');

-- Contato
select vp_test.as_user(vp_test.uid(2));
select vp_test.expect_error($q$select public.send_contact_message('Oi', 'Teste')$q$, 'VP_ONBOARDING_INCOMPLETE', 'L7 sem carta não envia');
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.send_contact_message('Oi', 'Teste')$q$, 'VP_FORBIDDEN', 'L8 banido não envia');
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error($q$select public.send_contact_message('   ', 'Teste')$q$, 'VP_INVALID_CONTACT', 'L9 assunto vazio');
select vp_test.expect_error(format($q$select public.send_contact_message('Oi', %L)$q$, repeat('x', 1001)),
  'VP_INVALID_CONTACT', 'L10 mensagem longa demais');
select public.send_contact_message('Oi 1', 'Mensagem 1');
select public.send_contact_message('Oi 2', 'Mensagem 2');
select public.send_contact_message('Oi 3', 'Mensagem 3');
select vp_test.expect_error($q$select public.send_contact_message('Oi 4', 'Mensagem 4')$q$, 'VP_CONTACT_LIMIT', 'L11 quarta mensagem do dia');
select vp_test.check(vp_test.notifs(4, 'contact_message') = 3, 'L12 master recebe um aviso por mensagem');
-- notifications tem RLS: o jogador não vê os avisos do master, então L13 lê como admin.
select vp_test.as_admin();
select vp_test.check((select bool_and(email_status = 'pending' and payload ->> 'reply_to' = 'e1@teste.varzeapro'
                                      and payload ->> 'username' = 'vpt_e01')
                        from public.notifications where profile_id = vp_test.uid(4) and type = 'contact_message'),
  'L13 aviso do master vai por e-mail com reply_to');
select vp_test.as_user(vp_test.uid(1));

-- Leitura
select vp_test.check((select count(*) from public.contact_messages) = 0, 'L14 jogador não lê mensagens de contato');
select vp_test.as_user(vp_test.uid(4));
select vp_test.check((select count(*) from public.contact_messages where profile_id = vp_test.uid(1)) = 3, 'L15 master lê mensagens');

-- Busca de jogadores
select vp_test.as_user(vp_test.uid(4));
select vp_test.check((select count(*) from public.search_players('vpt_e')) = 2, 'L17 busca acha só contas com carta e não banidas');
select vp_test.check((select count(*) from public.search_players('@VPT_E0')) = 2, 'L18 busca ignora @ e maiúsculas');
select vp_test.check((select count(*) from public.search_players('v')) = 0, 'L19 busca exige 2 letras');
select vp_test.check((select count(*) from public.search_players('vpt%')) = 0, 'L20 curinga % é literal');

-- Card do fundador
select vp_test.as_admin();
set role anon;
select vp_test.check((select count(*) from public.founder_card()) = 1, 'L16 visitante vê o card do fundador');
reset role;

-- Limpeza. O SQL Editor roda o script numa transação só, então os avisos de teste
-- enviados aos masters reais nunca ficam visíveis para o Apps Script; apagar aqui só deixa o banco limpo.
select vp_test.as_admin();
delete from public.notifications where type = 'contact_message' and payload ->> 'username' like 'vpt\_e%';
delete from public.app_releases where version = '2099.01.01';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-0000000e11%';
delete from public.platform_roles where profile_id::text like '00000000-0000-4000-a000-0000000e11%';
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000e11%';
drop schema vp_test cascade;

select 'OK: 011_lancamento_test passou' as resultado;
