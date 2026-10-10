# Parte 2: Banco de dados (Tarefas 6 e 7)

As migrações rodam no **SQL Editor** do Supabase, em ordem. Os testes SQL também: cada arquivo cria dados de teste, verifica as regras, apaga os dados e termina com uma linha `OK`. Se algum teste falhar, o editor mostra `FAIL ...` e o script inteiro é desfeito. Se sobrar lixo por qualquer motivo, rode `supabase/tests/cleanup.sql`.

O executor escreve os arquivos e pede ao usuário que rode no SQL Editor e cole a saída. Não avance sem `OK`.

---

### Task 6: Esquema base, triggers e master

**Files:**
- Create: `supabase/migrations/0001_foundation_schema.sql`
- Create: `supabase/tests/001_schema_test.sql`
- Create: `supabase/tests/cleanup.sql`

**Interfaces:**
- Produces (tabelas): `public.regions`, `public.profiles`, `public.platform_roles`, `public.audit_log` com as colunas da spec seção 6, mais `profiles.onboarding_completed_at timestamptz`.
- Produces (funções): `public.compute_overall(text, int, int, int, int, int, int) returns smallint`
- Produces (erros): `VP_FORBIDDEN`, `VP_PROTECTED_FIELD`, `VP_ATTR_CAP`, `VP_INVALID_BIRTH_DATE`, `VP_ONBOARDING_INCOMPLETE`
- Regra: o trigger considera "privilegiado" quem não é `authenticated` nem `anon` (SQL Editor, `service_role`, funções `security definer`).

- [ ] **Step 1: Escrever o teste SQL (falha antes da migração)**

`supabase/tests/001_schema_test.sql`:
```sql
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
```

`supabase/tests/cleanup.sql`:
```sql
-- Remove qualquer dado de teste que tenha sobrado.
reset role;
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-%' or target_id like '00000000-0000-4000-a000-%';
delete from auth.users where id::text like '00000000-0000-4000-a000-%';
drop schema if exists vp_test cascade;
select 'OK: limpeza concluída' as resultado;
```

- [ ] **Step 2: Checkpoint humano: rodar o teste antes da migração**

Peça ao usuário que rode `001_schema_test.sql` no SQL Editor.
Expected: erro `function public.compute_overall(...) does not exist`.

- [ ] **Step 3: Escrever a migração**

`supabase/migrations/0001_foundation_schema.sql`:
```sql
-- VarzeaPro · 0001 · Esquema base da Fase 1 (regiões, perfis, papéis, auditoria).

create table public.regions (
  id bigint generated always as identity primary key,
  name text not null,
  state char(2) not null,
  slug text not null unique,
  active boolean not null default true
);

insert into public.regions (name, state, slug) values ('Guarulhos', 'SP', 'guarulhos-sp');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique
    check (username ~ '^[a-z0-9_]{3,20}$'
           and username not in ('admin', 'master', 'varzeapro', 'suporte', 'moderador', 'root')),
  full_name text check (char_length(full_name) between 3 and 80),
  nickname text check (char_length(nickname) between 2 and 20),
  birth_date date check (birth_date >= date '1940-01-01'),
  region_id bigint references public.regions (id),
  neighborhood text check (char_length(neighborhood) <= 60),
  position text check (position in ('GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA')),
  foot text check (foot in ('D', 'E', 'AMBOS')),
  height_cm smallint check (height_cm between 120 and 230),
  bio text check (char_length(bio) <= 160),
  avatar_url text,
  attr_pac smallint not null default 50 check (attr_pac between 1 and 99),
  attr_sho smallint not null default 50 check (attr_sho between 1 and 99),
  attr_pas smallint not null default 50 check (attr_pas between 1 and 99),
  attr_dri smallint not null default 50 check (attr_dri between 1 and 99),
  attr_def smallint not null default 50 check (attr_def between 1 and 99),
  attr_phy smallint not null default 50 check (attr_phy between 1 and 99),
  overall smallint not null default 50,
  xp integer not null default 0,
  level smallint not null default 1,
  coins integer not null default 0,
  plan text not null default 'free' check (plan in ('free', 'craque', 'capitao', 'quadra')),
  plan_expires_at timestamptz,
  onboarding_done boolean not null default false,
  onboarding_completed_at timestamptz,
  banned boolean not null default false,
  accepted_terms_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platform_roles (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('master', 'moderator', 'partner')),
  region_id bigint references public.regions (id),
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now()
);

create unique index platform_roles_unique on public.platform_roles (profile_id, role, coalesce(region_id, 0));

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_created_at_idx on public.audit_log (created_at desc);

-- Mesma fórmula de assets/js/lib/overall.js. Mantenha as duas iguais.
create or replace function public.compute_overall(
  p_position text, p_pac int, p_sho int, p_pas int, p_dri int, p_def int, p_phy int
) returns smallint
language sql
immutable
as $$
  select round((
    case coalesce(p_position, 'MEI')
      when 'GOL' then p_pac * 5  + p_sho * 0  + p_pas * 15 + p_dri * 5  + p_def * 45 + p_phy * 30
      when 'ZAG' then p_pac * 10 + p_sho * 0  + p_pas * 10 + p_dri * 5  + p_def * 45 + p_phy * 30
      when 'LAT' then p_pac * 25 + p_sho * 5  + p_pas * 20 + p_dri * 15 + p_def * 25 + p_phy * 10
      when 'VOL' then p_pac * 10 + p_sho * 5  + p_pas * 25 + p_dri * 15 + p_def * 30 + p_phy * 15
      when 'ATA' then p_pac * 25 + p_sho * 35 + p_pas * 10 + p_dri * 20 + p_def * 0  + p_phy * 10
      else            p_pac * 10 + p_sho * 20 + p_pas * 30 + p_dri * 25 + p_def * 5  + p_phy * 10
    end
  )::numeric / 100)::smallint
$$;

create or replace function public.profiles_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_privileged boolean := current_user not in ('authenticated', 'anon');
  v_attrs_changed boolean;
begin
  if not v_privileged then
    if tg_op = 'INSERT' then
      raise exception 'VP_FORBIDDEN';
    end if;
    if (new.id, new.xp, new.level, new.coins, new.plan, new.plan_expires_at, new.banned,
        new.onboarding_done, new.onboarding_completed_at, new.accepted_terms_at, new.created_at)
       is distinct from
       (old.id, old.xp, old.level, old.coins, old.plan, old.plan_expires_at, old.banned,
        old.onboarding_done, old.onboarding_completed_at, old.accepted_terms_at, old.created_at) then
      raise exception 'VP_PROTECTED_FIELD';
    end if;
  end if;

  if new.birth_date is not null and new.birth_date > current_date then
    raise exception 'VP_INVALID_BIRTH_DATE';
  end if;

  new.overall := public.compute_overall(new.position, new.attr_pac, new.attr_sho, new.attr_pas,
                                        new.attr_dri, new.attr_def, new.attr_phy);

  if tg_op = 'INSERT' then
    v_attrs_changed := true;
  else
    v_attrs_changed := (new.position, new.attr_pac, new.attr_sho, new.attr_pas, new.attr_dri, new.attr_def, new.attr_phy)
      is distinct from (old.position, old.attr_pac, old.attr_sho, old.attr_pas, old.attr_dri, old.attr_def, old.attr_phy);
  end if;

  -- Teto da autoavaliação (Fase 1). A Fase 5 libera a evolução via funções privilegiadas.
  if not v_privileged and v_attrs_changed
     and (new.attr_pac + new.attr_sho + new.attr_pas + new.attr_dri + new.attr_def + new.attr_phy > 360
          or new.overall > 65) then
    raise exception 'VP_ATTR_CAP';
  end if;

  if not v_privileged and new.onboarding_done
     and (new.username is null or new.full_name is null or new.nickname is null or new.birth_date is null
          or new.region_id is null or new.position is null or new.foot is null or new.avatar_url is null) then
    raise exception 'VP_ONBOARDING_INCOMPLETE';
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger profiles_before_write
  before insert or update on public.profiles
  for each row execute function public.profiles_before_write();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''));
begin
  insert into public.profiles (id, full_name, region_id, accepted_terms_at)
  values (
    new.id,
    case when char_length(v_name) between 3 and 80 then v_name end,
    (select id from public.regions where slug = 'guarulhos-sp'),
    case when new.raw_user_meta_data ->> 'accepted_terms' = 'true' then now() end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Só concede master com e-mail confirmado, para ninguém "reservar" o endereço.
create or replace function public.grant_master_if_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(new.email) = 'varzeapro.master@gmail.com' and new.email_confirmed_at is not null then
    insert into public.platform_roles (profile_id, role)
    values (new.id, 'master')
    on conflict (profile_id, role, (coalesce(region_id, 0))) do nothing;
  end if;
  return new;
end;
$$;

-- Triggers AFTER disparam em ordem alfabética: on_auth_user_created cria o profile antes.
create trigger on_auth_user_master
  after insert or update of email_confirmed_at on auth.users
  for each row execute function public.grant_master_if_owner();

-- Caso o master já tenha se cadastrado antes desta migração.
insert into public.profiles (id, region_id)
select u.id, (select id from public.regions where slug = 'guarulhos-sp')
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

insert into public.platform_roles (profile_id, role)
select u.id, 'master'
from auth.users u
where lower(u.email) = 'varzeapro.master@gmail.com' and u.email_confirmed_at is not null
on conflict (profile_id, role, (coalesce(region_id, 0))) do nothing;
```

- [ ] **Step 4: Checkpoint humano: aplicar a migração e rodar o teste**

Peça ao usuário que rode `0001_foundation_schema.sql` e depois `001_schema_test.sql` no SQL Editor.
Expected: migração sem erro; teste retorna `OK: 001_schema_test passou`.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0001_foundation_schema.sql supabase/tests/001_schema_test.sql supabase/tests/cleanup.sql
git commit -m "feat(db): add foundation schema, profile triggers and master grant" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: RLS, funções administrativas e storage

**Files:**
- Create: `supabase/migrations/0002_rls_and_functions.sql`
- Create: `supabase/tests/002_rls_test.sql`

**Interfaces:**
- Consumes: tabelas e trigger da Task 6.
- Produces (RPC chamadas pelo frontend, todas `security definer`):
  - `has_role(p_role text, p_region bigint default null) returns boolean`
  - `is_master() returns boolean`, `is_staff() returns boolean`, `current_user_banned() returns boolean`
  - `accept_terms() returns void`
  - `complete_onboarding() returns void`
  - `admin_grant_role(p_target uuid, p_role text, p_region bigint default null) returns void` (só master; `p_role` em `moderator|partner`)
  - `admin_revoke_role(p_target uuid, p_role text, p_region bigint default null) returns void` (só master; `p_region` nulo remove todas as regiões)
  - `admin_set_banned(p_target uuid, p_banned boolean) returns void` (master ou moderador da região do alvo)
  - `admin_list_users(p_search text default null, p_limit int default 50, p_offset int default 0) returns table (id uuid, username text, full_name text, email text, banned boolean, onboarding_done boolean, region_id bigint, roles text[], created_at timestamptz)` (staff; `email` só para o master)
  - `daily_summary(p_since timestamptz) returns jsonb` (só `service_role`)
- Produces (storage): bucket `avatars`, público, 2 MB, `image/webp|jpeg|png`; escrita só em `{auth.uid()}/...`.
- Ações de auditoria: `grant_role`, `revoke_role`, `ban`, `unban`.

- [ ] **Step 1: Escrever o teste SQL**

`supabase/tests/002_rls_test.sql`:
```sql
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
```

- [ ] **Step 2: Checkpoint humano: rodar o teste antes da migração**

Peça ao usuário que rode `002_rls_test.sql`.
Expected: `FAIL R2 A não edita B` (sem RLS, A edita B) ou erro de função inexistente. Em seguida o usuário roda `cleanup.sql`.

- [ ] **Step 3: Escrever a migração**

`supabase/migrations/0002_rls_and_functions.sql`:
```sql
-- VarzeaPro · 0002 · RLS, funções administrativas e storage de avatares.

-- Helpers de papel. security definer evita recursão de RLS.
create or replace function public.has_role(p_role text, p_region bigint default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_roles
    where profile_id = auth.uid()
      and role = p_role
      and (p_region is null or region_id is null or region_id = p_region)
  )
$$;

create or replace function public.is_master()
returns boolean language sql stable security definer set search_path = public
as $$ select public.has_role('master') $$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public
as $$ select public.has_role('master') or public.has_role('moderator') $$;

create or replace function public.current_user_banned()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select banned from public.profiles where id = auth.uid()), false) $$;

-- RLS
alter table public.regions enable row level security;
alter table public.profiles enable row level security;
alter table public.platform_roles enable row level security;
alter table public.audit_log enable row level security;

create policy regions_read on public.regions
  for select to anon, authenticated using (true);

create policy regions_master_write on public.regions
  for all to authenticated using (public.is_master()) with check (public.is_master());

create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or public.is_staff()
    or (not banned and not public.current_user_banned())
  );

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() and not banned)
  with check (id = auth.uid());

create policy platform_roles_read on public.platform_roles
  for select to anon, authenticated using (true);

create policy audit_log_staff_read on public.audit_log
  for select to authenticated using (public.is_staff());

-- Ações do próprio usuário
create or replace function public.accept_terms()
returns void language plpgsql security definer set search_path = public
as $$
begin
  update public.profiles set accepted_terms_at = coalesce(accepted_terms_at, now()) where id = auth.uid();
end;
$$;

create or replace function public.complete_onboarding()
returns void language plpgsql security definer set search_path = public
as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid();
  if not found or p.banned then
    raise exception 'VP_FORBIDDEN';
  end if;
  if p.username is null or p.full_name is null or p.nickname is null or p.birth_date is null
     or p.region_id is null or p.position is null or p.foot is null or p.avatar_url is null
     or p.accepted_terms_at is null then
    raise exception 'VP_ONBOARDING_INCOMPLETE';
  end if;
  update public.profiles
     set onboarding_done = true,
         onboarding_completed_at = coalesce(onboarding_completed_at, now())
   where id = auth.uid();
end;
$$;

-- Ações administrativas (sempre auditadas)
create or replace function public.admin_grant_role(p_target uuid, p_role text, p_region bigint default null)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_master() then raise exception 'VP_FORBIDDEN'; end if;
  if p_role not in ('moderator', 'partner') then raise exception 'VP_INVALID_ROLE'; end if;
  if not exists (select 1 from public.profiles where id = p_target) then raise exception 'VP_NOT_FOUND'; end if;

  insert into public.platform_roles (profile_id, role, region_id, granted_by)
  values (p_target, p_role, p_region, auth.uid())
  on conflict (profile_id, role, (coalesce(region_id, 0))) do nothing;

  insert into public.audit_log (actor_id, action, target_type, target_id, payload)
  values (auth.uid(), 'grant_role', 'profile', p_target::text, jsonb_build_object('role', p_role, 'region_id', p_region));
end;
$$;

create or replace function public.admin_revoke_role(p_target uuid, p_role text, p_region bigint default null)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_master() then raise exception 'VP_FORBIDDEN'; end if;
  if p_role not in ('moderator', 'partner') then raise exception 'VP_INVALID_ROLE'; end if;

  delete from public.platform_roles
   where profile_id = p_target and role = p_role and (p_region is null or region_id = p_region);

  insert into public.audit_log (actor_id, action, target_type, target_id, payload)
  values (auth.uid(), 'revoke_role', 'profile', p_target::text, jsonb_build_object('role', p_role, 'region_id', p_region));
end;
$$;

create or replace function public.admin_set_banned(p_target uuid, p_banned boolean)
returns void language plpgsql security definer set search_path = public
as $$
declare v_region bigint;
begin
  select region_id into v_region from public.profiles where id = p_target;
  if not found then raise exception 'VP_NOT_FOUND'; end if;
  if not (public.is_master() or public.has_role('moderator', v_region)) then raise exception 'VP_FORBIDDEN'; end if;
  if p_target = auth.uid() then raise exception 'VP_FORBIDDEN'; end if;
  if exists (select 1 from public.platform_roles where profile_id = p_target and role = 'master') then
    raise exception 'VP_FORBIDDEN';
  end if;

  update public.profiles set banned = p_banned where id = p_target;

  insert into public.audit_log (actor_id, action, target_type, target_id, payload)
  values (auth.uid(), case when p_banned then 'ban' else 'unban' end, 'profile', p_target::text, '{}'::jsonb);
end;
$$;

create or replace function public.admin_list_users(p_search text default null, p_limit int default 50, p_offset int default 0)
returns table (
  id uuid, username text, full_name text, email text, banned boolean,
  onboarding_done boolean, region_id bigint, roles text[], created_at timestamptz
)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
declare v_master boolean := public.is_master();
begin
  if not public.is_staff() then raise exception 'VP_FORBIDDEN'; end if;
  return query
    select p.id, p.username, p.full_name,
           case when v_master then u.email::text end,
           p.banned, p.onboarding_done, p.region_id,
           coalesce(array_agg(r.role order by r.role) filter (where r.role is not null), '{}')::text[],
           p.created_at
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.platform_roles r on r.profile_id = p.id
     where coalesce(p_search, '') = ''
        or p.username ilike '%' || p_search || '%'
        or p.full_name ilike '%' || p_search || '%'
        or (v_master and u.email ilike '%' || p_search || '%')
     group by p.id, u.email
     order by p.created_at desc
     limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end;
$$;

-- Resumo para o Apps Script (só service_role).
create or replace function public.daily_summary(p_since timestamptz)
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'since', p_since,
    'new_users', (select count(*) from public.profiles where created_at >= p_since),
    'completed_profiles', (select count(*) from public.profiles where onboarding_completed_at >= p_since),
    'banned', (select count(*) from public.audit_log where action = 'ban' and created_at >= p_since),
    'total_users', (select count(*) from public.profiles)
  )
$$;

revoke execute on function public.daily_summary(timestamptz) from public, anon, authenticated;
grant execute on function public.daily_summary(timestamptz) to service_role;

-- Storage de avatares
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy avatars_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
              and not public.current_user_banned());

create policy avatars_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
              and not public.current_user_banned());

create policy avatars_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
```

- [ ] **Step 4: Checkpoint humano: aplicar e testar**

Peça ao usuário que rode `0002_rls_and_functions.sql`, depois `001_schema_test.sql` e `002_rls_test.sql`.
Expected: os dois testes retornam `OK`. Se o R13 falhar com uma mensagem de storage diferente de `row-level security`, registre a mensagem real e ajuste só o padrão esperado do R13, nunca a política.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0002_rls_and_functions.sql supabase/tests/002_rls_test.sql
git commit -m "feat(db): add RLS policies, admin functions and avatar storage" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
