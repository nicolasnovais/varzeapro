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

-- Privilégios explícitos: leitura para quem está logado, nenhuma escrita direta.
revoke all on public.teams, public.team_members, public.team_invites, public.requests, public.notifications from anon, authenticated;
grant select on public.teams, public.team_members, public.team_invites, public.requests, public.notifications to authenticated;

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
