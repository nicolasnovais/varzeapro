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
