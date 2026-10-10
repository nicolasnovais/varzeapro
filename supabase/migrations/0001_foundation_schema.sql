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
