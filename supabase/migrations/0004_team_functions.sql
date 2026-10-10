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
