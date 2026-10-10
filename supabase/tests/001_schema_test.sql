-- VarzeaPro · Testes do esquema (0001). Rode no SQL Editor.
-- Os casos de overall são os mesmos de tests/overall.test.js.

do $$
begin
  if public.compute_overall('MEI', 50, 50, 50, 50, 50, 50) <> 50 then raise exception 'FAIL S1a overall MEI 50'; end if;
  if public.compute_overall('ATA', 70, 80, 50, 65, 30, 60) <> 70 then raise exception 'FAIL S1b overall ATA'; end if;
  if public.compute_overall('ZAG', 70, 80, 50, 65, 30, 60) <> 47 then raise exception 'FAIL S1c overall ZAG'; end if;
  if public.compute_overall('GOL', 40, 20, 55, 35, 75, 70) <> 67 then raise exception 'FAIL S1d overall GOL'; end if;
  if public.compute_overall('MEI', 60, 60, 60, 60, 60, 60) <> 60 then raise exception 'FAIL S1e overall MEI 60'; end if;
  if public.compute_overall(null, 70, 80, 50, 65, 30, 60) <> 62 then raise exception 'FAIL S1f overall null usa MEI'; end if;
  if public.compute_overall('VOL', 55, 50, 50, 50, 50, 50) <> 51 then raise exception 'FAIL S1g overall arredonda .5 para cima'; end if;
end $$;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000011', 'authenticated', 'authenticated',
   's1@teste.varzeapro', '{"full_name":"Teste Um","accepted_terms":"true"}', '{}', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000012', 'authenticated', 'authenticated',
   's2@teste.varzeapro', '{"full_name":"ab"}', '{}', now(), now(), now());

do $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = '00000000-0000-4000-a000-000000000011';
  if not found then raise exception 'FAIL S2a cadastro não criou profile'; end if;
  if p.full_name is distinct from 'Teste Um' then raise exception 'FAIL S2b full_name não veio do cadastro'; end if;
  if p.region_id is distinct from (select id from public.regions where slug = 'guarulhos-sp') then raise exception 'FAIL S2c região padrão'; end if;
  if p.accepted_terms_at is null then raise exception 'FAIL S2d aceite de termos não registrado'; end if;
  if p.overall <> 50 or p.plan <> 'free' or p.level <> 1 or p.onboarding_done then raise exception 'FAIL S2e valores padrão'; end if;

  select * into p from public.profiles where id = '00000000-0000-4000-a000-000000000012';
  if p.full_name is not null then raise exception 'FAIL S3a nome curto deveria virar null'; end if;
  if p.accepted_terms_at is not null then raise exception 'FAIL S3b sem aceite deveria ficar null'; end if;
end $$;

do $$
declare v_existing uuid;
begin
  select id into v_existing from auth.users where lower(email) = 'varzeapro.master@gmail.com';
  if v_existing is null then
    insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-0000000000ff', 'authenticated', 'authenticated',
            'varzeapro.master@gmail.com', '{}', '{}', now(), now());
    if exists (select 1 from public.platform_roles where profile_id = '00000000-0000-4000-a000-0000000000ff' and role = 'master') then
      raise exception 'FAIL S4 master sem e-mail confirmado recebeu papel';
    end if;
    update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-a000-0000000000ff';
    if not exists (select 1 from public.platform_roles where profile_id = '00000000-0000-4000-a000-0000000000ff' and role = 'master') then
      raise exception 'FAIL S5 master confirmado não recebeu papel';
    end if;
    delete from auth.users where id = '00000000-0000-4000-a000-0000000000ff';
  elsif exists (select 1 from auth.users where id = v_existing and email_confirmed_at is not null)
    and not exists (select 1 from public.platform_roles where profile_id = v_existing and role = 'master') then
    raise exception 'FAIL S5b master existente sem papel';
  end if;
end $$;

do $$
begin
  begin
    update public.profiles set birth_date = current_date + 1 where id = '00000000-0000-4000-a000-000000000011';
    raise exception 'FAIL S6 data futura aceita';
  exception when others then
    if sqlerrm not like '%VP_INVALID_BIRTH_DATE%' then raise; end if;
  end;
  begin
    update public.profiles set username = 'admin' where id = '00000000-0000-4000-a000-000000000011';
    raise exception 'FAIL S7 username reservado aceito';
  exception when check_violation then null;
  end;
end $$;

delete from auth.users where id in ('00000000-0000-4000-a000-000000000011', '00000000-0000-4000-a000-000000000012');

select 'OK: 001_schema_test passou' as resultado;
