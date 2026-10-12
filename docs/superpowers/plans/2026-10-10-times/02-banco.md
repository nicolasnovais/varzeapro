# Parte 2: Banco de dados (Tarefas 3 a 5)

As migrações e os testes rodam no **SQL Editor** do Supabase, em ordem. Cada teste cria dados, verifica as regras, apaga os dados e termina com uma linha `OK`. Se algo falhar, o editor mostra `FAIL ...` e o script inteiro é desfeito. Se sobrar lixo, rode `supabase/tests/cleanup.sql`.

O executor escreve os arquivos e pede ao usuário que rode a migração e depois o teste, colando a saída. Não avance sem `OK`.

Convenções desta parte:

- Funções internas começam com `vp_` e têm `execute` revogado de `public`, `anon` e `authenticated`. Só outras funções `security definer` as chamam.
- Toda função pública de escrita começa chamando `public.vp_require_player()`, que trava o perfil de quem chama (`for update`), recusa conta banida e exige onboarding.
- Ordem das travas: perfil de quem chama, depois o time, depois o perfil do alvo.
- Todo teste usa usuários com UUID `00000000-0000-4000-a000-…` e times com nome começando por `VPT `, que o `cleanup.sql` apaga.

---

### Task 3: Tabelas, RLS, storage de escudos e helpers

**Files:**
- Create: `supabase/migrations/0003_teams_schema.sql`
- Create: `supabase/tests/003_teams_schema_test.sql`
- Modify: `supabase/tests/cleanup.sql`

**Interfaces:**
- Produces (tabelas): `public.teams`, `public.team_members`, `public.team_invites`, `public.requests`, `public.notifications`; coluna `profiles.email_notifications`.
- Produces (funções públicas): `slugify(text) returns text`, `team_roster_max(text) returns int`, `is_team_staff(bigint) returns boolean`, `can_manage_crest(text) returns boolean`.
- Produces (helpers internos, usados nas Tarefas 4 e 5):
  - `vp_require_player() returns profiles`: trava e devolve o perfil de quem chama. Erros `VP_FORBIDDEN`, `VP_ONBOARDING_INCOMPLETE`.
  - `vp_lock_team(bigint) returns teams`: trava o time. Erro `VP_TEAM_DISSOLVED`.
  - `vp_membership(uuid) returns team_members`: linha ativa do jogador (campos nulos se não tiver time).
  - `vp_require_staff(bigint) returns text`: papel de quem chama; erro `VP_NOT_TEAM_STAFF`.
  - `vp_require_captain(bigint) returns void`: erro `VP_NOT_CAPTAIN`.
  - `vp_roster_count(bigint) returns int`: linhas ativas mais reservadas do time.
  - `vp_settle(uuid) returns void`: consolida inclusão vencida e apaga vaga guardada vencida do jogador.
  - `vp_restore_reservation(uuid) returns bigint`: reativa a vaga guardada; devolve o `team_id` ou `null`.
  - `vp_leave_current_team(uuid) returns void`: sai do time ativo e apaga vagas guardadas; erro `VP_ALREADY_CAPTAIN`.
  - `vp_team_payload(teams) returns jsonb`: `{team_id, team_name, team_slug}`.
  - `vp_notify(uuid, text, jsonb) returns void`, `vp_notify_staff(bigint, text, jsonb, uuid) returns void`.
  - `vp_audit(text, teams, jsonb) returns void`: grava `audit_log` com `target_type = 'team'` e `payload = {team_name} || extra`.

- [ ] **Step 1: Escrever o teste SQL (falha antes da migração)**

`supabase/tests/003_teams_schema_test.sql`:
```sql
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
select vp_test.expect_error($q$insert into public.teams (slug, name, tag, modality, region_id, color_primary, color_secondary) values ('vpt-d', 'VPT D', 'DDD', 'campo', 1, '#000000', '#000000')$q$, 'row-level security', 'T16 D não cria time direto');
select vp_test.expect_rows($q$update public.team_members set role = 'captain' where profile_id = '00000000-0000-4000-a000-000000000102'$q$, 0, 'T17 D não muda elenco direto');
select vp_test.expect_rows($q$update public.notifications set read_at = now()$q$, 0, 'T18 D não mexe em avisos');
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
```

- [ ] **Step 2: Rodar o teste e ver falhar (checkpoint humano)**

Peça ao usuário para rodar `003_teams_schema_test.sql` no SQL Editor.
Expected: erro `function public.slugify(unknown) does not exist`. Se falhar no meio por outro motivo, rode `cleanup.sql`.

- [ ] **Step 3: Escrever `supabase/migrations/0003_teams_schema.sql`**

```sql
-- VarzeaPro · 0003 · Times: tabelas, RLS, storage de escudos e helpers internos.

create extension if not exists pgcrypto with schema extensions;

alter table public.profiles add column email_notifications boolean not null default true;

create table public.teams (
  id bigint generated always as identity primary key,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 50),
  name text not null check (char_length(btrim(name)) between 3 and 40),
  tag char(3) not null check (tag ~ '^[A-Z]{3}$'),
  modality text not null check (modality in ('campo', 'society', 'futsal')),
  region_id bigint not null references public.regions (id),
  neighborhood text check (char_length(neighborhood) <= 60),
  founded_year smallint check (founded_year between 1900 and 2100),
  crest_url text check (char_length(crest_url) <= 500),
  color_primary text not null check (color_primary ~ '^#[0-9A-F]{6}$'),
  color_secondary text not null check (color_secondary ~ '^#[0-9A-F]{6}$'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  dissolved_at timestamptz
);

create unique index teams_slug_active on public.teams (slug) where dissolved_at is null;
create unique index teams_name_active on public.teams (lower(name)) where dissolved_at is null;

create table public.team_members (
  id bigint generated always as identity primary key,
  team_id bigint not null references public.teams (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('captain', 'vice', 'player')),
  status text not null default 'active' check (status in ('active', 'reserved')),
  joined_via text not null check (joined_via in ('founder', 'request', 'inclusion', 'invite_link')),
  joined_at timestamptz not null default now(),
  refuse_until timestamptz,
  reserved_until timestamptz,
  check ((status = 'reserved') = (reserved_until is not null)),
  check (status = 'active' or refuse_until is null)
);

create unique index team_members_pair on public.team_members (team_id, profile_id);
create unique index team_members_one_active on public.team_members (profile_id) where status = 'active';
create unique index team_members_one_captain on public.team_members (team_id) where role = 'captain' and status = 'active';

create table public.team_invites (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$'),
  team_id bigint not null references public.teams (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  uses integer not null default 0
);

create index team_invites_team on public.team_invites (team_id);

create table public.requests (
  id bigint generated always as identity primary key,
  type text not null check (type in ('team_join')),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  team_id bigint not null references public.teams (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'canceled', 'expired')),
  decided_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create unique index requests_one_pending on public.requests (requester_id, team_id) where status = 'pending';
create index requests_team_pending on public.requests (team_id) where status = 'pending';

create table public.notifications (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  email_status text check (email_status in ('pending', 'sent', 'skipped')),
  created_at timestamptz not null default now()
);

create index notifications_profile on public.notifications (profile_id, created_at desc);
create index notifications_email_pending on public.notifications (created_at) where email_status = 'pending';

alter publication supabase_realtime add table public.notifications;

-- Funções puras
-- Mesma regra de assets/js/lib/team.js (slugify). Mantenha as duas iguais.
create or replace function public.slugify(p_text text)
returns text language sql immutable
as $$
  select trim(both '-' from left(
    trim(both '-' from regexp_replace(
      translate(lower(coalesce(p_text, '')), 'áàâãäåéèêëíìîïóòôõöúùûüçñý', 'aaaaaaeeeeiiiiooooouuuucny'),
      '[^a-z0-9]+', '-', 'g')),
    40))
$$;

create or replace function public.team_roster_max(p_modality text)
returns int language sql immutable
as $$ select case p_modality when 'campo' then 30 when 'society' then 20 when 'futsal' then 15 else 0 end $$;

-- Helpers de leitura usados pelas políticas
create or replace function public.is_team_staff(p_team bigint)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.team_members
     where team_id = p_team and profile_id = auth.uid() and status = 'active' and role in ('captain', 'vice'))
$$;

create or replace function public.can_manage_crest(p_folder text)
returns boolean language plpgsql stable security definer set search_path = public
as $$
begin
  if p_folder is null or p_folder !~ '^[0-9]{1,18}$' then return false; end if;
  return public.is_team_staff(p_folder::bigint) and not public.current_user_banned();
end;
$$;

-- RLS: só leitura. Toda escrita passa pelas funções das migrações 0004 e 0005.
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;
alter table public.requests enable row level security;
alter table public.notifications enable row level security;

create policy teams_read on public.teams
  for select to authenticated
  using (dissolved_at is null and not public.current_user_banned());

create policy team_members_read on public.team_members
  for select to authenticated
  using (
    not public.current_user_banned()
    and (
      (status = 'active' and exists (select 1 from public.teams t where t.id = team_id and t.dissolved_at is null))
      or profile_id = auth.uid()
      or public.is_team_staff(team_id)
    )
  );

create policy team_invites_read on public.team_invites
  for select to authenticated using (public.is_team_staff(team_id));

create policy requests_read on public.requests
  for select to authenticated using (requester_id = auth.uid() or public.is_team_staff(team_id));

create policy notifications_read on public.notifications
  for select to authenticated using (profile_id = auth.uid());

-- Storage de escudos: leitura pública, escrita por capitão e vices em {team_id}/
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('crests', 'crests', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy crests_select_staff on storage.objects
  for select to authenticated
  using (bucket_id = 'crests' and public.can_manage_crest((storage.foldername(name))[1]));

create policy crests_insert_staff on storage.objects
  for insert to authenticated
  with check (bucket_id = 'crests' and public.can_manage_crest((storage.foldername(name))[1]));

create policy crests_update_staff on storage.objects
  for update to authenticated
  using (bucket_id = 'crests' and public.can_manage_crest((storage.foldername(name))[1]))
  with check (bucket_id = 'crests' and public.can_manage_crest((storage.foldername(name))[1]));

create policy crests_delete_staff on storage.objects
  for delete to authenticated
  using (bucket_id = 'crests' and public.can_manage_crest((storage.foldername(name))[1]));

-- Helpers internos (prefixo vp_). execute revogado no fim do arquivo.
create or replace function public.vp_require_player()
returns public.profiles language plpgsql security definer set search_path = public
as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid() for update;
  if not found or p.banned then raise exception 'VP_FORBIDDEN'; end if;
  if not p.onboarding_done then raise exception 'VP_ONBOARDING_INCOMPLETE'; end if;
  return p;
end;
$$;

create or replace function public.vp_lock_team(p_team bigint)
returns public.teams language plpgsql security definer set search_path = public
as $$
declare t public.teams;
begin
  select * into t from public.teams where id = p_team for update;
  if not found or t.dissolved_at is not null then raise exception 'VP_TEAM_DISSOLVED'; end if;
  return t;
end;
$$;

create or replace function public.vp_membership(p_profile uuid)
returns public.team_members language sql stable security definer set search_path = public
as $$ select * from public.team_members where profile_id = p_profile and status = 'active' $$;

create or replace function public.vp_require_staff(p_team bigint)
returns text language plpgsql security definer set search_path = public
as $$
declare v_role text;
begin
  select role into v_role from public.team_members
   where team_id = p_team and profile_id = auth.uid() and status = 'active';
  if v_role is null or v_role not in ('captain', 'vice') then raise exception 'VP_NOT_TEAM_STAFF'; end if;
  return v_role;
end;
$$;

create or replace function public.vp_require_captain(p_team bigint)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.team_members
                  where team_id = p_team and profile_id = auth.uid() and status = 'active' and role = 'captain') then
    raise exception 'VP_NOT_CAPTAIN';
  end if;
end;
$$;

create or replace function public.vp_roster_count(p_team bigint)
returns int language sql stable security definer set search_path = public
as $$ select count(*)::int from public.team_members where team_id = p_team $$;

create or replace function public.vp_settle(p_profile uuid)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from public.team_members
              where profile_id = p_profile and status = 'active' and refuse_until <= now()) then
    update public.team_members set refuse_until = null
     where profile_id = p_profile and status = 'active' and refuse_until <= now();
    delete from public.team_members where profile_id = p_profile and status = 'reserved';
  end if;
  delete from public.team_members where profile_id = p_profile and status = 'reserved' and reserved_until <= now();
end;
$$;

create or replace function public.vp_restore_reservation(p_profile uuid)
returns bigint language plpgsql security definer set search_path = public
as $$
declare
  r public.team_members;
  v_role text;
begin
  select * into r from public.team_members where profile_id = p_profile and status = 'reserved' for update;
  if not found then return null; end if;
  v_role := r.role;
  if v_role = 'vice' and (select count(*) from public.team_members
                           where team_id = r.team_id and role = 'vice' and status = 'active') >= 2 then
    v_role := 'player';
  end if;
  update public.team_members set status = 'active', reserved_until = null, role = v_role where id = r.id;
  return r.team_id;
end;
$$;

create or replace function public.vp_leave_current_team(p_profile uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare v_row public.team_members;
begin
  select * into v_row from public.team_members where profile_id = p_profile and status = 'active' for update;
  if found then
    if v_row.role = 'captain' then raise exception 'VP_ALREADY_CAPTAIN'; end if;
    delete from public.team_members where id = v_row.id;
  end if;
  delete from public.team_members where profile_id = p_profile and status = 'reserved';
end;
$$;

create or replace function public.vp_team_payload(t public.teams)
returns jsonb language sql immutable
as $$ select jsonb_build_object('team_id', t.id, 'team_name', t.name, 'team_slug', t.slug) $$;

create or replace function public.vp_notify(p_profile uuid, p_type text, p_payload jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.notifications (profile_id, type, payload, email_status)
  select p.id, p_type, p_payload,
         case
           when p_type not in ('team_inclusion', 'team_join_request', 'team_captaincy_received') then null
           when p.email_notifications and not p.banned then 'pending'
           else 'skipped'
         end
    from public.profiles p
   where p.id = p_profile;
end;
$$;

create or replace function public.vp_notify_staff(p_team bigint, p_type text, p_payload jsonb, p_except uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare r record;
begin
  for r in select profile_id from public.team_members
            where team_id = p_team and status = 'active' and role in ('captain', 'vice')
              and profile_id is distinct from p_except loop
    perform public.vp_notify(r.profile_id, p_type, p_payload);
  end loop;
end;
$$;

create or replace function public.vp_audit(p_action text, p_team public.teams, p_extra jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.audit_log (actor_id, action, target_type, target_id, payload)
  values (auth.uid(), p_action, 'team', p_team.id::text,
          jsonb_build_object('team_name', p_team.name) || coalesce(p_extra, '{}'::jsonb));
end;
$$;

-- Helpers vp_ só podem ser chamados por outras funções security definer.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'vp\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
```

- [ ] **Step 4: Atualizar `supabase/tests/cleanup.sql`**

Substitua o arquivo inteiro por:
```sql
-- Remove qualquer dado de teste que tenha sobrado.
reset role;
delete from public.teams where name like 'VPT %';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-%' or target_id like '00000000-0000-4000-a000-%';
delete from auth.users where id::text like '00000000-0000-4000-a000-%';
drop schema if exists vp_test cascade;
select 'OK: limpeza concluída' as resultado;
```

- [ ] **Step 5: Rodar migração e teste (checkpoint humano)**

Peça ao usuário para rodar `0003_teams_schema.sql` e depois `003_teams_schema_test.sql`.
Expected: `OK: 003_teams_schema_test passou`. Rode também `001_schema_test.sql` e `002_rls_test.sql` para garantir que nada da Fase 1 quebrou.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/0003_teams_schema.sql supabase/tests/003_teams_schema_test.sql supabase/tests/cleanup.sql
git commit -m "feat(db): add teams schema, read-only RLS, crest storage and helpers" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Funções de time e elenco

**Files:**
- Create: `supabase/migrations/0004_team_functions.sql`
- Create: `supabase/tests/004_team_functions_test.sql`

**Interfaces:**
- Consumes: helpers `vp_*` da Tarefa 3.
- Produces (RPC, todas `security definer`, chamadas pelo frontend):
  - `create_team(p_name text, p_tag text, p_modality text, p_region_id bigint, p_neighborhood text, p_founded_year int, p_color_primary text, p_color_secondary text) returns table (id bigint, slug text)`
  - `update_team(p_team bigint, p_name text, p_tag text, p_region_id bigint, p_neighborhood text, p_founded_year int, p_color_primary text, p_color_secondary text) returns void`
  - `set_team_crest(p_team bigint, p_url text) returns void`
  - `dissolve_team(p_team bigint) returns void`
  - `include_player(p_team bigint, p_username text) returns void`
  - `respond_inclusion(p_team bigint, p_accept boolean) returns bigint` (em recusa, o `team_id` para onde o jogador voltou, ou `null`)
  - `release_reservation(p_team bigint, p_profile uuid) returns void`
  - `remove_player(p_team bigint, p_profile uuid) returns void`
  - `leave_team(p_team bigint) returns void`
  - `set_vice(p_team bigint, p_profile uuid, p_is_vice boolean) returns void`
  - `transfer_captaincy(p_team bigint, p_profile uuid) returns void`
  - `list_teams(p_region bigint, p_modality text, p_search text, p_limit int, p_offset int) returns table (id, slug, name, tag, modality, region_id, neighborhood, crest_url, color_primary, color_secondary, roster_count int, roster_max int, my_request_id bigint, is_mine boolean)`
- Produces (erros): `VP_INVALID_TEAM`, `VP_TEAM_NAME_TAKEN`, `VP_ALREADY_CAPTAIN`, `VP_TARGET_IS_CAPTAIN`, `VP_ALREADY_MEMBER`, `VP_INCLUSION_PENDING`, `VP_PLAYER_NOT_FOUND`, `VP_NOT_TEAM_STAFF`, `VP_NOT_CAPTAIN`, `VP_NOT_MEMBER`, `VP_CAPTAIN_CANNOT_LEAVE`, `VP_VICE_LIMIT`, `VP_REFUSE_WINDOW_CLOSED`, `VP_TEAM_FULL`, `VP_TEAM_DISSOLVED`, `VP_FORBIDDEN`.
- Produces (ações de auditoria): `team_create`, `team_update`, `team_crest`, `team_dissolve`, `team_include`, `team_inclusion_accept`, `team_inclusion_refuse`, `team_release_reservation`, `team_remove`, `team_leave`, `team_set_vice`, `team_transfer_captaincy`. O `payload` tem `team_name` e, quando houver, `player` (username).

- [ ] **Step 1: Escrever o teste SQL**

`supabase/tests/004_team_functions_test.sql`:
```sql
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
```

Em F49, D estava no prazo de recusa do time dissolvido, mas sem vaga guardada em outro time. Quem volta a uma vaga guardada não recebe `team_dissolved`; quem não tem para onde voltar recebe.

- [ ] **Step 2: Rodar o teste e ver falhar (checkpoint humano)**

Expected: erro `function public.create_team(...) does not exist`. Rode `cleanup.sql` em seguida.

- [ ] **Step 3: Escrever `supabase/migrations/0004_team_functions.sql`**

```sql
-- VarzeaPro · 0004 · Funções de time e elenco. Toda escrita em times passa por aqui.

create or replace function public.vp_validate_team(
  p_name text, p_tag text, p_region_id bigint, p_neighborhood text, p_founded_year int,
  p_color_primary text, p_color_secondary text
) returns void language plpgsql security definer set search_path = public
as $$
begin
  if char_length(btrim(coalesce(p_name, ''))) not between 3 and 40
     or coalesce(p_tag, '') !~ '^[A-Z]{3}$'
     or coalesce(p_color_primary, '') !~ '^#[0-9A-F]{6}$'
     or coalesce(p_color_secondary, '') !~ '^#[0-9A-F]{6}$'
     or char_length(coalesce(p_neighborhood, '')) > 60
     or (p_founded_year is not null and p_founded_year not between 1900 and extract(year from now())::int)
     or not exists (select 1 from public.regions where id = p_region_id and active) then
    raise exception 'VP_INVALID_TEAM';
  end if;
end;
$$;

create or replace function public.create_team(
  p_name text, p_tag text, p_modality text, p_region_id bigint, p_neighborhood text,
  p_founded_year int, p_color_primary text, p_color_secondary text
) returns table (id bigint, slug text)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  v_me public.profiles := public.vp_require_player();
  v_name text := btrim(p_name);
  v_base text;
  v_slug text;
  v_n int := 1;
  v_team public.teams;
begin
  if p_modality is null or p_modality not in ('campo', 'society', 'futsal') then raise exception 'VP_INVALID_TEAM'; end if;
  perform public.vp_validate_team(v_name, p_tag, p_region_id, p_neighborhood, p_founded_year, p_color_primary, p_color_secondary);
  perform public.vp_settle(v_me.id);
  if (public.vp_membership(v_me.id)).role = 'captain' then raise exception 'VP_ALREADY_CAPTAIN'; end if;
  if exists (select 1 from public.teams t where lower(t.name) = lower(v_name) and t.dissolved_at is null) then
    raise exception 'VP_TEAM_NAME_TAKEN';
  end if;
  perform public.vp_leave_current_team(v_me.id);

  v_base := public.slugify(v_name);
  if v_base = '' then v_base := lower(p_tag); end if;
  v_slug := v_base;
  while exists (select 1 from public.teams t where t.slug = v_slug and t.dissolved_at is null) loop
    v_n := v_n + 1;
    v_slug := rtrim(left(v_base, 36), '-') || '-' || v_n;
  end loop;

  insert into public.teams (slug, name, tag, modality, region_id, neighborhood, founded_year,
                            color_primary, color_secondary, created_by)
  values (v_slug, v_name, p_tag, p_modality, p_region_id, nullif(btrim(p_neighborhood), ''), p_founded_year,
          p_color_primary, p_color_secondary, v_me.id)
  returning * into v_team;

  insert into public.team_members (team_id, profile_id, role, joined_via) values (v_team.id, v_me.id, 'captain', 'founder');
  perform public.vp_audit('team_create', v_team, null);
  return query select v_team.id, v_team.slug;
end;
$$;

create or replace function public.update_team(
  p_team bigint, p_name text, p_tag text, p_region_id bigint, p_neighborhood text,
  p_founded_year int, p_color_primary text, p_color_secondary text
) returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_name text := btrim(p_name);
  v_team public.teams := public.vp_lock_team(p_team);
begin
  perform public.vp_require_staff(p_team);
  perform public.vp_validate_team(v_name, p_tag, p_region_id, p_neighborhood, p_founded_year, p_color_primary, p_color_secondary);
  if exists (select 1 from public.teams t
              where lower(t.name) = lower(v_name) and t.dissolved_at is null and t.id <> p_team) then
    raise exception 'VP_TEAM_NAME_TAKEN';
  end if;
  update public.teams
     set name = v_name, tag = p_tag, region_id = p_region_id, neighborhood = nullif(btrim(p_neighborhood), ''),
         founded_year = p_founded_year, color_primary = p_color_primary, color_secondary = p_color_secondary,
         updated_at = now()
   where id = p_team
  returning * into v_team;
  perform public.vp_audit('team_update', v_team, null);
end;
$$;

create or replace function public.set_team_crest(p_team bigint, p_url text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_team public.teams := public.vp_lock_team(p_team);
begin
  perform public.vp_require_staff(p_team);
  if p_url is not null and (p_url !~ '^https://' or char_length(p_url) > 500) then raise exception 'VP_INVALID_TEAM'; end if;
  update public.teams set crest_url = p_url, updated_at = now() where id = p_team;
  perform public.vp_audit('team_crest', v_team, null);
end;
$$;

create or replace function public.dissolve_team(p_team bigint)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_team public.teams := public.vp_lock_team(p_team);
  v_payload jsonb;
  v_back bigint;
  r public.team_members;
begin
  perform public.vp_require_captain(p_team);
  v_payload := public.vp_team_payload(v_team);
  update public.teams set dissolved_at = now(), updated_at = now() where id = p_team;

  for r in select * from public.team_members where team_id = p_team for update loop
    delete from public.team_members where id = r.id;
    if r.status = 'reserved' then
      perform public.vp_notify(r.profile_id, 'team_reservation_released', v_payload);
    elsif r.profile_id <> v_me.id then
      -- Quem estava no prazo de recusa volta à vaga guardada, como numa recusa.
      v_back := null;
      if r.refuse_until is not null and r.refuse_until > now() then
        v_back := public.vp_restore_reservation(r.profile_id);
      end if;
      if v_back is null then
        perform public.vp_notify(r.profile_id, 'team_dissolved', v_payload);
      end if;
    end if;
  end loop;

  update public.requests set status = 'canceled', decided_at = now() where team_id = p_team and status = 'pending';
  update public.team_invites set revoked_at = now() where team_id = p_team and revoked_at is null;
  perform public.vp_audit('team_dissolve', v_team, null);
end;
$$;

create or replace function public.include_player(p_team bigint, p_username text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_team public.teams := public.vp_lock_team(p_team);
  v_target public.profiles;
  v_cur public.team_members;
  v_old public.teams;
  v_until timestamptz := now() + interval '48 hours';
begin
  perform public.vp_require_staff(p_team);
  select * into v_target from public.profiles
   where username = lower(ltrim(btrim(coalesce(p_username, '')), '@')) and onboarding_done and not banned
   for update;
  if not found then raise exception 'VP_PLAYER_NOT_FOUND'; end if;

  perform public.vp_settle(v_target.id);
  v_cur := public.vp_membership(v_target.id);
  if v_cur.team_id = p_team then raise exception 'VP_ALREADY_MEMBER'; end if;
  if v_cur.role = 'captain' then raise exception 'VP_TARGET_IS_CAPTAIN'; end if;
  if v_cur.refuse_until is not null then raise exception 'VP_INCLUSION_PENDING'; end if;
  if public.vp_roster_count(p_team) >= public.team_roster_max(v_team.modality) then raise exception 'VP_TEAM_FULL'; end if;

  delete from public.team_members where profile_id = v_target.id and status = 'reserved';
  if v_cur.id is not null then
    update public.team_members set status = 'reserved', reserved_until = v_until where id = v_cur.id;
    select * into v_old from public.teams where id = v_cur.team_id;
  end if;
  insert into public.team_members (team_id, profile_id, role, joined_via, refuse_until)
  values (p_team, v_target.id, 'player', 'inclusion', v_until);

  perform public.vp_notify(v_target.id, 'team_inclusion',
    public.vp_team_payload(v_team) || jsonb_build_object('actor', v_me.username, 'refuse_until', v_until));
  if v_cur.id is not null then
    perform public.vp_notify(
      (select profile_id from public.team_members where team_id = v_old.id and role = 'captain' and status = 'active'),
      'team_player_transferred_out',
      public.vp_team_payload(v_old) || jsonb_build_object(
        'player', v_target.username, 'new_team_name', v_team.name, 'reserved_until', v_until));
  end if;
  perform public.vp_audit('team_include', v_team, jsonb_build_object('player', v_target.username));
end;
$$;

create or replace function public.respond_inclusion(p_team bigint, p_accept boolean)
returns bigint language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_row public.team_members;
  v_team public.teams;
  v_back bigint;
begin
  select * into v_row from public.team_members
   where team_id = p_team and profile_id = v_me.id and status = 'active' for update;
  if not found or v_row.refuse_until is null or v_row.refuse_until <= now() then
    raise exception 'VP_REFUSE_WINDOW_CLOSED';
  end if;
  select * into v_team from public.teams where id = p_team;

  if p_accept then
    update public.team_members set refuse_until = null where id = v_row.id;
    delete from public.team_members where profile_id = v_me.id and status = 'reserved';
    perform public.vp_audit('team_inclusion_accept', v_team, jsonb_build_object('player', v_me.username));
    return null;
  end if;

  delete from public.team_members where id = v_row.id;
  v_back := public.vp_restore_reservation(v_me.id);
  perform public.vp_notify_staff(p_team, 'team_inclusion_refused',
    public.vp_team_payload(v_team) || jsonb_build_object('player', v_me.username), null);
  perform public.vp_audit('team_inclusion_refuse', v_team,
    jsonb_build_object('player', v_me.username, 'returned_to', v_back));
  return v_back;
end;
$$;

create or replace function public.release_reservation(p_team bigint, p_profile uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_team public.teams := public.vp_lock_team(p_team);
begin
  perform public.vp_require_captain(p_team);
  delete from public.team_members where team_id = p_team and profile_id = p_profile and status = 'reserved';
  if not found then raise exception 'VP_NOT_MEMBER'; end if;
  perform public.vp_notify(p_profile, 'team_reservation_released', public.vp_team_payload(v_team));
  perform public.vp_audit('team_release_reservation', v_team,
    jsonb_build_object('player', (select username from public.profiles where id = p_profile)));
end;
$$;

create or replace function public.remove_player(p_team bigint, p_profile uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_team public.teams := public.vp_lock_team(p_team);
  v_my_role text := public.vp_require_staff(p_team);
  v_row public.team_members;
begin
  select * into v_row from public.team_members
   where team_id = p_team and profile_id = p_profile and status = 'active' for update;
  if not found then raise exception 'VP_NOT_MEMBER'; end if;
  if v_row.role = 'captain' or p_profile = v_me.id then raise exception 'VP_FORBIDDEN'; end if;
  if v_my_role = 'vice' and v_row.role <> 'player' then raise exception 'VP_NOT_CAPTAIN'; end if;

  delete from public.team_members where id = v_row.id;
  if v_row.refuse_until is not null and v_row.refuse_until > now() then
    perform public.vp_restore_reservation(p_profile);
  end if;
  perform public.vp_notify(p_profile, 'team_removed', public.vp_team_payload(v_team));
  perform public.vp_audit('team_remove', v_team,
    jsonb_build_object('player', (select username from public.profiles where id = p_profile)));
end;
$$;

create or replace function public.leave_team(p_team bigint)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_row public.team_members;
  v_team public.teams;
begin
  select * into v_row from public.team_members
   where team_id = p_team and profile_id = v_me.id and status = 'active' for update;
  if not found then raise exception 'VP_NOT_MEMBER'; end if;
  if v_row.role = 'captain' then raise exception 'VP_CAPTAIN_CANNOT_LEAVE'; end if;
  delete from public.team_members where id = v_row.id;
  delete from public.team_members where profile_id = v_me.id and status = 'reserved';
  select * into v_team from public.teams where id = p_team;
  perform public.vp_audit('team_leave', v_team, jsonb_build_object('player', v_me.username));
end;
$$;

create or replace function public.set_vice(p_team bigint, p_profile uuid, p_is_vice boolean)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_team public.teams := public.vp_lock_team(p_team);
  v_row public.team_members;
begin
  perform public.vp_require_captain(p_team);
  select * into v_row from public.team_members
   where team_id = p_team and profile_id = p_profile and status = 'active' for update;
  if not found then raise exception 'VP_NOT_MEMBER'; end if;
  if v_row.role = 'captain' then raise exception 'VP_FORBIDDEN'; end if;
  if (v_row.role = 'vice') = p_is_vice then return; end if;
  if p_is_vice and (select count(*) from public.team_members
                     where team_id = p_team and role = 'vice' and status = 'active') >= 2 then
    raise exception 'VP_VICE_LIMIT';
  end if;
  update public.team_members set role = case when p_is_vice then 'vice' else 'player' end where id = v_row.id;
  perform public.vp_notify(p_profile, 'team_vice_changed',
    public.vp_team_payload(v_team) || jsonb_build_object('is_vice', p_is_vice));
  perform public.vp_audit('team_set_vice', v_team, jsonb_build_object(
    'player', (select username from public.profiles where id = p_profile), 'is_vice', p_is_vice));
end;
$$;

create or replace function public.transfer_captaincy(p_team bigint, p_profile uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_team public.teams := public.vp_lock_team(p_team);
  v_row public.team_members;
begin
  perform public.vp_require_captain(p_team);
  if p_profile = v_me.id then raise exception 'VP_FORBIDDEN'; end if;
  select * into v_row from public.team_members
   where team_id = p_team and profile_id = p_profile and status = 'active' for update;
  if not found then raise exception 'VP_NOT_MEMBER'; end if;
  if v_row.refuse_until is not null and v_row.refuse_until > now() then raise exception 'VP_INCLUSION_PENDING'; end if;

  update public.team_members set role = 'player' where team_id = p_team and profile_id = v_me.id and status = 'active';
  update public.team_members set role = 'captain' where id = v_row.id;
  perform public.vp_notify(p_profile, 'team_captaincy_received', public.vp_team_payload(v_team));
  perform public.vp_audit('team_transfer_captaincy', v_team,
    jsonb_build_object('player', (select username from public.profiles where id = p_profile)));
end;
$$;

create or replace function public.list_teams(
  p_region bigint default null, p_modality text default null, p_search text default null,
  p_limit int default 30, p_offset int default 0
) returns table (
  id bigint, slug text, name text, tag text, modality text, region_id bigint, neighborhood text,
  crest_url text, color_primary text, color_secondary text,
  roster_count int, roster_max int, my_request_id bigint, is_mine boolean
)
language sql stable security definer set search_path = public
as $$
  select t.id, t.slug, t.name, t.tag::text, t.modality, t.region_id, t.neighborhood,
         t.crest_url, t.color_primary, t.color_secondary,
         (select count(*)::int from public.team_members m where m.team_id = t.id),
         public.team_roster_max(t.modality),
         (select r.id from public.requests r
           where r.team_id = t.id and r.requester_id = auth.uid() and r.status = 'pending'),
         exists (select 1 from public.team_members m
                  where m.team_id = t.id and m.profile_id = auth.uid() and m.status = 'active')
    from public.teams t
   where t.dissolved_at is null
     and auth.uid() is not null
     and not public.current_user_banned()
     and (p_region is null or t.region_id = p_region)
     and (p_modality is null or t.modality = p_modality)
     and (coalesce(p_search, '') = '' or t.name ilike '%' || p_search || '%' or t.tag = upper(p_search))
   order by t.name
   limit least(greatest(p_limit, 1), 60) offset greatest(p_offset, 0)
$$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'vp\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
```

- [ ] **Step 4: Rodar migração e teste (checkpoint humano)**

Peça ao usuário para rodar `0004_team_functions.sql` e depois `004_team_functions_test.sql`.
Expected: `OK: 004_team_functions_test passou`. Se aparecer `FAIL`, corrija a função indicada, rode `cleanup.sql`, reaplique a migração (as funções usam `create or replace`) e rode o teste de novo.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0004_team_functions.sql supabase/tests/004_team_functions_test.sql
git commit -m "feat(db): add team and roster functions with held spot on inclusion" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Pedidos, convites, notificações e prazos

**Files:**
- Create: `supabase/migrations/0005_requests_invites_notifications.sql`
- Create: `supabase/tests/005_requests_invites_test.sql`

**Interfaces:**
- Consumes: helpers `vp_*` da Tarefa 3.
- Produces (RPC para o frontend):
  - `request_join(p_team bigint) returns bigint` (id do pedido)
  - `answer_request(p_request bigint, p_approve boolean) returns void`
  - `cancel_request(p_request bigint) returns void`
  - `create_invite(p_team bigint) returns text` (código)
  - `revoke_invite(p_code text) returns void`
  - `invite_preview(p_code text) returns table (team_id bigint, slug text, name text, tag text, modality text, crest_url text, color_primary text, color_secondary text, roster_count int, roster_max int, expires_at timestamptz)`
  - `join_by_invite(p_code text) returns text` (slug do time)
  - `mark_notifications_read(p_ids bigint[] default null) returns void`
- Produces (só `service_role`, para o Apps Script):
  - `pending_email_notifications(p_limit int default 50) returns table (id bigint, email text, nickname text, type text, payload jsonb, created_at timestamptz)`
  - `mark_notifications_emailed(p_ids bigint[], p_status text) returns void`
- Produces (só cron/admin): `process_team_deadlines() returns jsonb` (`{settled, released, expired}`), job `vp-team-deadlines` a cada 15 minutos.
- Produces (erros): `VP_REQUEST_PENDING`, `VP_REQUEST_CLOSED`, `VP_INVITE_NOT_FOUND`, `VP_INVITE_EXPIRED`, `VP_INVITE_REVOKED`, `VP_INVALID_STATUS`.
- Produces (ações de auditoria): `team_request`, `team_request_answer`, `team_request_cancel`, `team_invite_create`, `team_invite_revoke`, `team_join_invite`.

- [ ] **Step 1: Escrever o teste SQL**

`supabase/tests/005_requests_invites_test.sql`:
```sql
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
```

- [ ] **Step 2: Rodar o teste e ver falhar (checkpoint humano)**

Expected: erro `function public.request_join(bigint) does not exist`. Rode `cleanup.sql`.

- [ ] **Step 3: Escrever `supabase/migrations/0005_requests_invites_notifications.sql`**

```sql
-- VarzeaPro · 0005 · Pedidos, convites, notificações e prazos (pg_cron).

create or replace function public.request_join(p_team bigint)
returns bigint language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_team public.teams := public.vp_lock_team(p_team);
  v_cur public.team_members;
  v_id bigint;
begin
  perform public.vp_settle(v_me.id);
  v_cur := public.vp_membership(v_me.id);
  if v_cur.team_id = p_team then raise exception 'VP_ALREADY_MEMBER'; end if;
  if v_cur.role = 'captain' then raise exception 'VP_ALREADY_CAPTAIN'; end if;
  if public.vp_roster_count(p_team) >= public.team_roster_max(v_team.modality) then raise exception 'VP_TEAM_FULL'; end if;
  if exists (select 1 from public.requests where requester_id = v_me.id and team_id = p_team and status = 'pending') then
    raise exception 'VP_REQUEST_PENDING';
  end if;

  insert into public.requests (type, requester_id, team_id) values ('team_join', v_me.id, p_team) returning id into v_id;
  perform public.vp_notify_staff(p_team, 'team_join_request',
    public.vp_team_payload(v_team) || jsonb_build_object('actor', v_me.username, 'request_id', v_id), null);
  perform public.vp_audit('team_request', v_team, jsonb_build_object('player', v_me.username));
  return v_id;
end;
$$;

create or replace function public.answer_request(p_request bigint, p_approve boolean)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_req public.requests;
  v_team public.teams;
  v_target public.profiles;
  v_cur public.team_members;
begin
  select * into v_req from public.requests where id = p_request for update;
  if not found or v_req.status <> 'pending' then raise exception 'VP_REQUEST_CLOSED'; end if;
  v_team := public.vp_lock_team(v_req.team_id);
  perform public.vp_require_staff(v_req.team_id);
  select * into v_target from public.profiles where id = v_req.requester_id for update;

  if p_approve then
    if v_target.banned then raise exception 'VP_PLAYER_NOT_FOUND'; end if;
    perform public.vp_settle(v_target.id);
    v_cur := public.vp_membership(v_target.id);
    if v_cur.team_id = v_req.team_id then raise exception 'VP_ALREADY_MEMBER'; end if;
    if v_cur.role = 'captain' then raise exception 'VP_TARGET_IS_CAPTAIN'; end if;
    if public.vp_roster_count(v_req.team_id) >= public.team_roster_max(v_team.modality) then raise exception 'VP_TEAM_FULL'; end if;
    perform public.vp_leave_current_team(v_target.id);
    insert into public.team_members (team_id, profile_id, role, joined_via) values (v_req.team_id, v_target.id, 'player', 'request');
    update public.requests set status = 'canceled', decided_at = now()
     where requester_id = v_target.id and status = 'pending' and id <> p_request;
  end if;

  update public.requests
     set status = case when p_approve then 'approved' else 'rejected' end, decided_by = v_me.id, decided_at = now()
   where id = p_request;
  perform public.vp_notify(v_target.id, 'team_request_answered',
    public.vp_team_payload(v_team) || jsonb_build_object('approved', p_approve));
  perform public.vp_audit('team_request_answer', v_team,
    jsonb_build_object('player', v_target.username, 'approved', p_approve));
end;
$$;

create or replace function public.cancel_request(p_request bigint)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_team public.teams;
begin
  update public.requests set status = 'canceled', decided_at = now()
   where id = p_request and requester_id = v_me.id and status = 'pending';
  if not found then raise exception 'VP_REQUEST_CLOSED'; end if;
  select t.* into v_team from public.teams t join public.requests r on r.team_id = t.id where r.id = p_request;
  perform public.vp_audit('team_request_cancel', v_team, jsonb_build_object('player', v_me.username));
end;
$$;

create or replace function public.vp_random_code(p_len int)
returns text language sql volatile
as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', (get_byte(b.bytes, i) % 31) + 1, 1), '' order by i)
    from (select extensions.gen_random_bytes(p_len) as bytes) b, generate_series(0, p_len - 1) as i
$$;

create or replace function public.vp_check_invite(p_code text)
returns public.team_invites language plpgsql security definer set search_path = public
as $$
declare v public.team_invites;
begin
  select * into v from public.team_invites where code = upper(btrim(coalesce(p_code, '')));
  if not found then raise exception 'VP_INVITE_NOT_FOUND'; end if;
  if v.revoked_at is not null then raise exception 'VP_INVITE_REVOKED'; end if;
  if v.expires_at <= now() then raise exception 'VP_INVITE_EXPIRED'; end if;
  if exists (select 1 from public.teams where id = v.team_id and dissolved_at is not null) then
    raise exception 'VP_TEAM_DISSOLVED';
  end if;
  return v;
end;
$$;

create or replace function public.create_invite(p_team bigint)
returns text language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_team public.teams := public.vp_lock_team(p_team);
  v_code text;
begin
  perform public.vp_require_staff(p_team);
  loop
    v_code := public.vp_random_code(10);
    exit when not exists (select 1 from public.team_invites where code = v_code);
  end loop;
  insert into public.team_invites (code, team_id, created_by, expires_at)
  values (v_code, p_team, v_me.id, now() + interval '7 days');
  perform public.vp_audit('team_invite_create', v_team, null);
  return v_code;
end;
$$;

create or replace function public.revoke_invite(p_code text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_inv public.team_invites;
  v_team public.teams;
begin
  select * into v_inv from public.team_invites where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then raise exception 'VP_INVITE_NOT_FOUND'; end if;
  v_team := public.vp_lock_team(v_inv.team_id);
  perform public.vp_require_staff(v_inv.team_id);
  update public.team_invites set revoked_at = coalesce(revoked_at, now()) where id = v_inv.id;
  perform public.vp_audit('team_invite_revoke', v_team, null);
end;
$$;

create or replace function public.invite_preview(p_code text)
returns table (
  team_id bigint, slug text, name text, tag text, modality text, crest_url text,
  color_primary text, color_secondary text, roster_count int, roster_max int, expires_at timestamptz
)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  v_me public.profiles := public.vp_require_player();
  v_inv public.team_invites := public.vp_check_invite(p_code);
begin
  return query
    select t.id, t.slug, t.name, t.tag::text, t.modality, t.crest_url, t.color_primary, t.color_secondary,
           public.vp_roster_count(t.id), public.team_roster_max(t.modality), v_inv.expires_at
      from public.teams t
     where t.id = v_inv.team_id;
end;
$$;

create or replace function public.join_by_invite(p_code text)
returns text language plpgsql security definer set search_path = public
as $$
declare
  v_me public.profiles := public.vp_require_player();
  v_inv public.team_invites := public.vp_check_invite(p_code);
  v_team public.teams := public.vp_lock_team(v_inv.team_id);
  v_cur public.team_members;
begin
  perform 1 from public.team_invites where id = v_inv.id for update;
  perform public.vp_settle(v_me.id);
  v_cur := public.vp_membership(v_me.id);
  if v_cur.team_id = v_team.id then raise exception 'VP_ALREADY_MEMBER'; end if;
  if v_cur.role = 'captain' then raise exception 'VP_ALREADY_CAPTAIN'; end if;
  if public.vp_roster_count(v_team.id) >= public.team_roster_max(v_team.modality) then raise exception 'VP_TEAM_FULL'; end if;

  perform public.vp_leave_current_team(v_me.id);
  insert into public.team_members (team_id, profile_id, role, joined_via) values (v_team.id, v_me.id, 'player', 'invite_link');
  update public.team_invites set uses = uses + 1 where id = v_inv.id;
  update public.requests set status = 'canceled', decided_at = now()
   where requester_id = v_me.id and team_id = v_team.id and status = 'pending';
  perform public.vp_notify_staff(v_team.id, 'team_joined_by_invite',
    public.vp_team_payload(v_team) || jsonb_build_object('player', v_me.username), null);
  perform public.vp_audit('team_join_invite', v_team, jsonb_build_object('player', v_me.username));
  return v_team.slug;
end;
$$;

create or replace function public.mark_notifications_read(p_ids bigint[] default null)
returns void language sql security definer set search_path = public
as $$
  update public.notifications set read_at = now()
   where profile_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids))
$$;

-- Fila de e-mail para o Apps Script (só service_role).
create or replace function public.pending_email_notifications(p_limit int default 50)
returns table (id bigint, email text, nickname text, type text, payload jsonb, created_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select n.id, u.email::text, p.nickname, n.type, n.payload, n.created_at
    from public.notifications n
    join public.profiles p on p.id = n.profile_id
    join auth.users u on u.id = n.profile_id
   where n.email_status = 'pending'
   order by n.created_at
   limit least(greatest(p_limit, 1), 100)
$$;

create or replace function public.mark_notifications_emailed(p_ids bigint[], p_status text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if p_status is null or p_status not in ('sent', 'skipped') then raise exception 'VP_INVALID_STATUS'; end if;
  update public.notifications set email_status = p_status where id = any (p_ids) and email_status = 'pending';
end;
$$;

-- Prazos: inclusão de 48h, vaga guardada de 48h, pedido de 14 dias.
create or replace function public.process_team_deadlines()
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v_settled int;
  v_released int;
  v_extra int;
  v_expired int;
begin
  with done as (
    update public.team_members set refuse_until = null
     where status = 'active' and refuse_until <= now()
    returning profile_id
  ), gone as (
    delete from public.team_members r using done
     where r.profile_id = done.profile_id and r.status = 'reserved'
    returning r.id
  )
  select (select count(*) from done), (select count(*) from gone) into v_settled, v_released;

  delete from public.team_members where status = 'reserved' and reserved_until <= now();
  get diagnostics v_extra = row_count;

  update public.requests set status = 'expired', decided_at = now()
   where status = 'pending' and created_at <= now() - interval '14 days';
  get diagnostics v_expired = row_count;

  return jsonb_build_object('settled', v_settled, 'released', v_released + v_extra, 'expired', v_expired);
end;
$$;

revoke execute on function public.pending_email_notifications(int) from public, anon, authenticated;
revoke execute on function public.mark_notifications_emailed(bigint[], text) from public, anon, authenticated;
revoke execute on function public.process_team_deadlines() from public, anon, authenticated;
grant execute on function public.pending_email_notifications(int) to service_role;
grant execute on function public.mark_notifications_emailed(bigint[], text) to service_role;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'vp\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- Se esta linha falhar, ative pg_cron em Database → Extensions e rode o arquivo de novo.
create extension if not exists pg_cron;
select cron.schedule('vp-team-deadlines', '*/15 * * * *', 'select public.process_team_deadlines()');
```

- [ ] **Step 4: Rodar migração e teste (checkpoint humano)**

Peça ao usuário para rodar `0005_requests_invites_notifications.sql` e depois `005_requests_invites_test.sql`. Em seguida, rode de novo `003`, `004`, `001` e `002`.
Expected: as cinco linhas `OK`.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0005_requests_invites_notifications.sql supabase/tests/005_requests_invites_test.sql
git commit -m "feat(db): add join requests, invite links, notification queue and deadline job" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
