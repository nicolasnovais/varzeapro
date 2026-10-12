-- VarzeaPro · Testes do número da camisa e do avatar gerado (0006). Rode no SQL Editor depois de 0006.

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

-- A edita o próprio perfil; B é outro jogador.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000601', 'authenticated', 'authenticated', 'a6@teste.varzeapro', '{"full_name":"Avatar A","accepted_terms":"true"}', '{}', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000602', 'authenticated', 'authenticated', 'b6@teste.varzeapro', '{"full_name":"Avatar B","accepted_terms":"true"}', '{}', now(), now(), now());

select vp_test.as_user('00000000-0000-4000-a000-000000000601');
select vp_test.expect_error($q$update public.profiles set shirt_number = 0 where id = auth.uid()$q$, 'VP_SHIRT_NUMBER', 'S1 número 0');
select vp_test.expect_error($q$update public.profiles set shirt_number = 100 where id = auth.uid()$q$, 'VP_SHIRT_NUMBER', 'S2 número 100');
select vp_test.expect_rows($q$update public.profiles set shirt_number = 7 where id = auth.uid()$q$, 1, 'S3 número 7');
select vp_test.expect_rows($q$update public.profiles set shirt_number = null where id = auth.uid()$q$, 1, 'S4 número nulo');
select vp_test.expect_error($q$update public.profiles set avatar_config = '[1]'::jsonb where id = auth.uid()$q$, 'VP_AVATAR_CONFIG', 'S5 config que não é objeto');
select vp_test.expect_error($q$update public.profiles set avatar_config = jsonb_build_object('x', repeat('a', 2100)) where id = auth.uid()$q$, 'VP_AVATAR_CONFIG', 'S6 config maior que 2048 bytes');
select vp_test.expect_rows($q$update public.profiles set avatar_config = '{"skin":"#D29A6E","hair":"curto","number":10}'::jsonb, shirt_number = 10 where id = auth.uid()$q$, 1, 'S7 config pequeno e número');
select vp_test.expect_rows($q$update public.profiles set shirt_number = 9 where id = '00000000-0000-4000-a000-000000000602'$q$, 0, 'S8 A não altera o número de B');

select vp_test.as_admin();
do $$ begin
  if (select shirt_number from public.profiles where id = '00000000-0000-4000-a000-000000000602') is not null then
    raise exception 'FAIL S9 número de B mudou';
  end if;
  if (select avatar_config->>'hair' from public.profiles where id = '00000000-0000-4000-a000-000000000601') <> 'curto'
     or (select shirt_number from public.profiles where id = '00000000-0000-4000-a000-000000000601') <> 10 then
    raise exception 'FAIL S10 config e número de A não salvaram';
  end if;
end $$;

-- Limpeza
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000006%';
drop schema vp_test cascade;

select 'OK: 006_profile_avatar_test passou' as resultado;
