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
