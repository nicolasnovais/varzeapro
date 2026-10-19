-- VarzeaPro · 0008b · Ajustes de reservas após a revisão final (Fase 3B).

-- Time dissolvido: as reservas futuras (pendentes ou confirmadas) viram cancelled_team e o local é avisado.
-- Trigger em vez de mexer em dissolve_team: vale para qualquer caminho que marque dissolved_at.
create or replace function public.vp_teams_after_dissolve()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  r record;
  v_actor text := (select username from public.profiles where id = auth.uid());
begin
  for r in update public.reservations
              set status = 'cancelled_team', status_reason = 'time dissolvido', cancelled_by = auth.uid(), cancelled_at = now()
            where team_id = new.id and status in ('pending', 'confirmed') and starts_at > now()
           returning id, court_id loop
    perform public.vp_notify_venue_staff((select c.venue_id from public.courts c where c.id = r.court_id), 'reservation_cancelled',
      public.vp_reservation_payload(r.id) || jsonb_build_object('reason', 'time dissolvido', 'actor', v_actor, 'by', 'team'));
    perform public.vp_reservation_audit('reservation_cancel_team', r.id, jsonb_build_object('reason', 'time dissolvido'));
  end loop;
  return null;
end;
$$;

drop trigger if exists teams_after_dissolve on public.teams;
create trigger teams_after_dissolve
  after update of dissolved_at on public.teams
  for each row when (old.dissolved_at is null and new.dissolved_at is not null)
  execute function public.vp_teams_after_dissolve();

-- Resposta: aceitar exige time não dissolvido e quadra ativa. Recusar continua livre.
create or replace function public.answer_reservation(p_res bigint, p_accept boolean, p_reason text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles := public.vp_require_player();
  r public.reservations := public.vp_lock_reservation(p_res);
  v public.venues := public.vp_reservation_venue(r);
  v_reason text := nullif(btrim(p_reason), '');
begin
  if v.owner_id <> me.id then raise exception 'VP_NOT_VENUE_OWNER'; end if;
  if p_accept is null or char_length(coalesce(v_reason, '')) > 300 then raise exception 'VP_INVALID_RESERVATION'; end if;
  if r.status <> 'pending' or r.starts_at <= now() then raise exception 'VP_RESERVATION_CLOSED'; end if;
  if p_accept and v.status <> 'approved' then raise exception 'VP_VENUE_NOT_APPROVED'; end if;
  if p_accept and exists (select 1 from public.teams t where t.id = r.team_id and t.dissolved_at is not null) then
    raise exception 'VP_TEAM_DISSOLVED';
  end if;
  if p_accept and not exists (select 1 from public.courts c where c.id = r.court_id and c.active) then
    raise exception 'VP_VENUE_NOT_FOUND';
  end if;
  update public.reservations
     set status = case when p_accept then 'confirmed' else 'rejected' end,
         status_reason = v_reason, answered_by = me.id, answered_at = now()
   where id = r.id;
  perform public.vp_notify_staff(r.team_id, case when p_accept then 'reservation_accepted' else 'reservation_rejected' end,
    public.vp_reservation_payload(r.id) || jsonb_build_object('reason', v_reason), null);
  perform public.vp_reservation_audit(case when p_accept then 'reservation_accept' else 'reservation_reject' end, r.id, null);
end;
$$;

-- Cancelamento: o dono só cancela reserva confirmada (pedido pendente se responde, não se cancela).
create or replace function public.cancel_reservation(p_res bigint, p_reason text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles := public.vp_require_player();
  r public.reservations := public.vp_lock_reservation(p_res);
  v public.venues := public.vp_reservation_venue(r);
  v_reason text := nullif(btrim(p_reason), '');
  v_payload jsonb;
begin
  if char_length(coalesce(v_reason, '')) > 300 then raise exception 'VP_INVALID_RESERVATION'; end if;
  if r.status not in ('pending', 'confirmed') or r.ends_at <= now()
     or (r.status = 'pending' and r.starts_at <= now()) then
    raise exception 'VP_RESERVATION_CLOSED';
  end if;
  v_payload := public.vp_reservation_payload(r.id) || jsonb_build_object('reason', v_reason, 'actor', me.username);
  if exists (select 1 from public.team_members
              where team_id = r.team_id and profile_id = me.id and status = 'active' and role in ('captain', 'vice')) then
    if r.status = 'confirmed' and r.starts_at - now() < interval '24 hours' then raise exception 'VP_CANCEL_TOO_LATE'; end if;
    update public.reservations
       set status = 'cancelled_team', status_reason = v_reason, cancelled_by = me.id, cancelled_at = now()
     where id = r.id;
    perform public.vp_notify_venue_staff(v.id, 'reservation_cancelled', v_payload || jsonb_build_object('by', 'team'));
    perform public.vp_reservation_audit('reservation_cancel_team', r.id, null);
  elsif v.owner_id = me.id then
    if r.status <> 'confirmed' then raise exception 'VP_RESERVATION_CLOSED'; end if;
    if v_reason is null then raise exception 'VP_NOTE_REQUIRED'; end if;
    update public.reservations
       set status = 'cancelled_owner', status_reason = v_reason, cancelled_by = me.id, cancelled_at = now()
     where id = r.id;
    perform public.vp_notify_staff(r.team_id, 'reservation_cancelled', v_payload || jsonb_build_object('by', 'owner'), null);
    perform public.vp_reservation_audit('reservation_cancel_owner', r.id, null);
  else
    raise exception 'VP_FORBIDDEN';
  end if;
end;
$$;

-- Convidados: pedido pendente cujo início já passou conta como encerrado (igual a isOpenReservation no front).
create or replace function public.add_reservation_guest(p_res bigint, p_username text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles := public.vp_require_player();
  r public.reservations := public.vp_lock_reservation(p_res);
  g public.profiles;
begin
  if not exists (select 1 from public.team_members
                  where team_id = r.team_id and profile_id = me.id and status = 'active' and role in ('captain', 'vice')) then
    raise exception 'VP_NOT_TEAM_STAFF';
  end if;
  if r.status not in ('pending', 'confirmed') or r.ends_at <= now()
     or (r.status = 'pending' and r.starts_at <= now()) then
    raise exception 'VP_RESERVATION_CLOSED';
  end if;
  select * into g from public.profiles
   where username = lower(ltrim(btrim(coalesce(p_username, '')), '@')) and onboarding_done and not banned;
  if not found then raise exception 'VP_PLAYER_NOT_FOUND'; end if;
  if exists (select 1 from public.team_members where team_id = r.team_id and profile_id = g.id and status = 'active') then
    raise exception 'VP_GUEST_IN_TEAM';
  end if;
  if exists (select 1 from public.reservation_guests where reservation_id = r.id and profile_id = g.id) then
    raise exception 'VP_GUEST_ALREADY';
  end if;
  if (select count(*) from public.reservation_guests where reservation_id = r.id) >= 10 then
    raise exception 'VP_GUEST_LIMIT';
  end if;
  insert into public.reservation_guests (reservation_id, profile_id, added_by) values (r.id, g.id, me.id);
  perform public.vp_notify(g.id, 'reservation_guest_added',
    public.vp_reservation_payload(r.id) || jsonb_build_object('actor', me.username));
  perform public.vp_reservation_audit('reservation_guest_add', r.id, jsonb_build_object('player', g.username));
end;
$$;

create or replace function public.remove_reservation_guest(p_res bigint, p_profile uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles := public.vp_require_player();
  r public.reservations := public.vp_lock_reservation(p_res);
  v_username text;
begin
  if not exists (select 1 from public.team_members
                  where team_id = r.team_id and profile_id = me.id and status = 'active' and role in ('captain', 'vice')) then
    raise exception 'VP_NOT_TEAM_STAFF';
  end if;
  if r.status not in ('pending', 'confirmed') or r.ends_at <= now()
     or (r.status = 'pending' and r.starts_at <= now()) then
    raise exception 'VP_RESERVATION_CLOSED';
  end if;
  delete from public.reservation_guests where reservation_id = r.id and profile_id = p_profile;
  if not found then raise exception 'VP_GUEST_NOT_FOUND'; end if;
  select username into v_username from public.profiles where id = p_profile;
  perform public.vp_reservation_audit('reservation_guest_remove', r.id, jsonb_build_object('player', v_username));
end;
$$;

-- Lista da reserva: convidado que entrou no elenco ativo aparece uma vez só, como elenco.
create or replace function public.reservation_roster(p_res bigint)
returns table (profile_id uuid, username text, nickname text, avatar_url text, shirt_number smallint,
               "position" text, origin text, role text)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.can_see_reservation(p_res) then raise exception 'VP_RESERVATION_NOT_FOUND'; end if;
  return query
    select p.id, p.username, p.nickname, p.avatar_url, p.shirt_number, p.position, 'team'::text, m.role
      from public.team_members m
      join public.profiles p on p.id = m.profile_id
     where m.team_id = (select r.team_id from public.reservations r where r.id = p_res) and m.status = 'active'
    union all
    select p.id, p.username, p.nickname, p.avatar_url, p.shirt_number, p.position, 'guest'::text, null::text
      from public.reservation_guests g
      join public.profiles p on p.id = g.profile_id
     where g.reservation_id = p_res
       and not exists (select 1 from public.team_members m2
                        where m2.team_id = (select r.team_id from public.reservations r where r.id = p_res)
                          and m2.profile_id = g.profile_id and m2.status = 'active')
     order by 7 desc, 3;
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
