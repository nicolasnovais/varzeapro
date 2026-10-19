-- VarzeaPro · 0010 · Modo Deus: o master (não banido) passa por cima das regras de permissão.
-- Funções de identidade (is_venue_owner, is_venue_staff, is_team_staff, has_role) não mudam:
-- avisos, listas e "quem é o time" continuam iguais. Toda ação que só passou pelo Modo Deus
-- grava payload.god = true no audit_log.

-- Base
create or replace function public.vp_is_god()
returns boolean language sql stable security definer set search_path = public
as $$ select public.is_master() and not public.current_user_banned() $$;

-- Marca por transação lida pelos helpers de auditoria. vp_require_player zera a marca no início de cada ação.
create or replace function public.vp_set_god(p_used boolean)
returns void language sql security definer set search_path = public
as $$ select set_config('vp.god', case when p_used then 'on' else 'off' end, true) $$;

create or replace function public.vp_god_payload()
returns jsonb language sql stable set search_path = public
as $$ select case when current_setting('vp.god', true) = 'on' then '{"god": true}'::jsonb else '{}'::jsonb end $$;

-- O card de qualquer jogador sabe se ele é o master.
create or replace function public.is_god_profile(p_profile uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.platform_roles r join public.profiles p on p.id = r.profile_id
                  where r.profile_id = p_profile and r.role = 'master' and not p.banned)
$$;
grant execute on function public.is_god_profile(uuid) to authenticated;

-- Jogador: corpo da 0003 + zera a marca do Modo Deus.
create or replace function public.vp_require_player()
returns public.profiles language plpgsql security definer set search_path = public
as $$
declare p public.profiles;
begin
  perform public.vp_set_god(false);
  select * into p from public.profiles where id = auth.uid() for update;
  if not found or p.banned then raise exception 'VP_FORBIDDEN'; end if;
  if not p.onboarding_done then raise exception 'VP_ONBOARDING_INCOMPLETE'; end if;
  return p;
end;
$$;

-- Times
create or replace function public.vp_require_staff(p_team bigint)
returns text language plpgsql security definer set search_path = public
as $$
declare v_role text;
begin
  select role into v_role from public.team_members
   where team_id = p_team and profile_id = auth.uid() and status = 'active';
  if v_role is null or v_role not in ('captain', 'vice') then
    if public.vp_is_god() then
      perform public.vp_set_god(true);
      return 'captain';
    end if;
    raise exception 'VP_NOT_TEAM_STAFF';
  end if;
  if v_role = 'vice' and public.vp_is_god() then
    perform public.vp_set_god(true);
    return 'captain';
  end if;
  return v_role;
end;
$$;

create or replace function public.vp_require_captain(p_team bigint)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.team_members
                  where team_id = p_team and profile_id = auth.uid() and status = 'active' and role = 'captain') then
    if public.vp_is_god() then
      perform public.vp_set_god(true);
      return;
    end if;
    raise exception 'VP_NOT_CAPTAIN';
  end if;
end;
$$;

create or replace function public.can_manage_crest(p_folder text)
returns boolean language plpgsql stable security definer set search_path = public
as $$
begin
  if p_folder is null or p_folder !~ '^[0-9]{1,18}$' then return false; end if;
  return (public.is_team_staff(p_folder::bigint) or public.vp_is_god()) and not public.current_user_banned();
end;
$$;

-- Transferir capitania: o master, que não é o capitão, rebaixa o capitão atual.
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
  if v_row.role = 'captain' then raise exception 'VP_FORBIDDEN'; end if;
  if v_row.refuse_until is not null and v_row.refuse_until > now() then raise exception 'VP_INCLUSION_PENDING'; end if;

  update public.team_members set role = 'player' where team_id = p_team and role = 'captain' and status = 'active';
  update public.team_members set role = 'captain' where id = v_row.id;
  perform public.vp_notify(p_profile, 'team_captaincy_received', public.vp_team_payload(v_team));
  perform public.vp_audit('team_transfer_captaincy', v_team,
    jsonb_build_object('player', (select username from public.profiles where id = p_profile)));
end;
$$;

-- Locais
create or replace function public.can_manage_venue_photos(p_folder text)
returns boolean language plpgsql stable security definer set search_path = public
as $$
begin
  if p_folder is null or p_folder !~ '^[0-9]{1,18}$' then return false; end if;
  return (public.is_venue_owner(p_folder::bigint) or public.vp_is_god()) and not public.current_user_banned();
end;
$$;

create or replace function public.vp_require_venue_owner(p_venue bigint)
returns public.venues language plpgsql security definer set search_path = public
as $$
declare v public.venues;
begin
  perform public.vp_require_player();
  v := public.vp_lock_venue(p_venue);
  if v.owner_id <> auth.uid() then
    if not public.vp_is_god() then raise exception 'VP_NOT_VENUE_OWNER'; end if;
    perform public.vp_set_god(true);
  end if;
  return v;
end;
$$;

create or replace function public.remove_venue_operator(p_venue bigint, p_profile uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare v public.venues;
begin
  perform public.vp_require_player();
  v := public.vp_lock_venue(p_venue);
  if v.owner_id <> auth.uid() and p_profile is distinct from auth.uid() then
    if not public.vp_is_god() then raise exception 'VP_NOT_VENUE_OWNER'; end if;
    perform public.vp_set_god(true);
  end if;
  delete from public.venue_operators where venue_id = v.id and profile_id = p_profile;
  perform public.vp_venue_audit('venue_operator_remove', v,
    jsonb_build_object('player', (select username from public.profiles where id = p_profile)));
end;
$$;

-- Auditoria: mesmos corpos de 0003, 0007 e 0008 + a marca do Modo Deus.
create or replace function public.vp_audit(p_action text, p_team public.teams, p_extra jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.audit_log (actor_id, action, target_type, target_id, payload)
  values (auth.uid(), p_action, 'team', p_team.id::text,
          jsonb_build_object('team_name', p_team.name) || coalesce(p_extra, '{}'::jsonb) || public.vp_god_payload());
end;
$$;

create or replace function public.vp_venue_audit(p_action text, v public.venues, p_extra jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.audit_log (actor_id, action, target_type, target_id, payload)
  values (auth.uid(), p_action, 'venue', v.id::text,
          jsonb_build_object('venue_name', v.name) || coalesce(p_extra, '{}'::jsonb) || public.vp_god_payload());
end;
$$;

create or replace function public.vp_reservation_audit(p_action text, p_res bigint, p_extra jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.audit_log (actor_id, action, target_type, target_id, payload)
  values (auth.uid(), p_action, 'reservation', p_res::text,
          coalesce(public.vp_reservation_payload(p_res), '{}'::jsonb) || coalesce(p_extra, '{}'::jsonb)
          || public.vp_god_payload());
end;
$$;

-- Horário: corpo da 0008; na via auditada do Modo Deus (marca ligada) a antecedência mínima é 1 minuto em vez de 1 h.
create or replace function public.vp_check_slot(p_court bigint, p_starts timestamptz, p_minutes int)
returns boolean language plpgsql stable security definer set search_path = public
as $$
declare
  v_local timestamp;
  v_day date;
  v_dow int;
  v_t int;
  v_end timestamptz;
begin
  if p_starts is null or p_minutes is null then raise exception 'VP_SLOT_OUTSIDE_HOURS'; end if;
  v_local := p_starts at time zone 'America/Sao_Paulo';
  v_day := v_local::date;
  v_dow := extract(dow from v_local)::int;
  v_t := extract(hour from v_local)::int * 60 + extract(minute from v_local)::int;
  v_end := p_starts + make_interval(mins => p_minutes);
  if extract(second from v_local) <> 0 or v_t % 30 <> 0 then raise exception 'VP_SLOT_OUTSIDE_HOURS'; end if;
  if p_starts < now() + (case when current_setting('vp.god', true) = 'on' then interval '1 minute' else interval '1 hour' end)
     or p_starts > now() + interval '60 days' then
    raise exception 'VP_SLOT_TOO_SOON';
  end if;
  if not exists (select 1 from public.court_hours h
                  where h.court_id = p_court and h.weekday = v_dow
                    and public.vp_minutes_of(h.opens) <= v_t and v_t + p_minutes <= public.vp_minutes_of(h.closes))
     and not exists (select 1 from public.court_extra_windows w
                      where w.court_id = p_court and w.day = v_day
                        and public.vp_minutes_of(w.starts) <= v_t and v_t + p_minutes <= public.vp_minutes_of(w.ends)) then
    raise exception 'VP_SLOT_OUTSIDE_HOURS';
  end if;
  if exists (select 1 from public.court_blocks b
              where b.court_id = p_court and b.starts_at < v_end and p_starts < b.ends_at) then
    raise exception 'VP_SLOT_OUTSIDE_HOURS';
  end if;
  if exists (select 1 from public.reservations r
              where r.court_id = p_court and r.status in ('pending', 'confirmed')
                and r.starts_at < v_end and p_starts < r.ends_at) then
    raise exception 'VP_SLOT_UNAVAILABLE';
  end if;
  return exists (select 1 from public.court_peaks k
                  where k.court_id = p_court and k.weekday = v_dow
                    and public.vp_minutes_of(k.starts) <= v_t and v_t < public.vp_minutes_of(k.ends));
end;
$$;

-- Pedido em nome de qualquer time: só o master.
create or replace function public.request_reservation_as(
  p_team bigint, p_court bigint, p_starts timestamptz, p_minutes int, p_payment_mode text
) returns bigint language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles := public.vp_require_player();
  t public.teams;
  c public.courts;
  v public.venues;
  v_price int;
  v_peak_price int;
  v_peak boolean;
  v_id bigint;
begin
  if not public.vp_is_god() then raise exception 'VP_FORBIDDEN'; end if;
  perform public.vp_set_god(true);
  t := public.vp_lock_team(p_team);
  select * into c from public.courts where id = p_court for update;
  if not found then raise exception 'VP_VENUE_NOT_FOUND'; end if;
  select * into v from public.venues where id = c.venue_id;
  if v.status <> 'approved' then raise exception 'VP_VENUE_NOT_APPROVED'; end if;
  if not c.active then raise exception 'VP_VENUE_NOT_FOUND'; end if;
  if p_payment_mode is null or p_payment_mode not in ('each', 'captain') then raise exception 'VP_INVALID_RESERVATION'; end if;
  select price_cents, peak_price_cents into v_price, v_peak_price
    from public.court_prices where court_id = c.id and minutes = p_minutes;
  if v_price is null then raise exception 'VP_DURATION_UNAVAILABLE'; end if;
  v_peak := public.vp_check_slot(c.id, p_starts, p_minutes);
  begin
    insert into public.reservations (court_id, team_id, requested_by, starts_at, ends_at, minutes, price_cents, is_peak, payment_mode)
    values (c.id, t.id, me.id, p_starts, p_starts + make_interval(mins => p_minutes), p_minutes,
            case when v_peak then v_peak_price else v_price end, v_peak, p_payment_mode)
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'VP_SLOT_UNAVAILABLE';
  end;
  perform public.vp_notify_venue_staff(v.id, 'reservation_requested',
    public.vp_reservation_payload(v_id) || jsonb_build_object('actor', me.username));
  perform public.vp_reservation_audit('reservation_request', v_id, null);
  return v_id;
end;
$$;
grant execute on function public.request_reservation_as(bigint, bigint, timestamptz, int, text) to authenticated;

-- Resposta: corpo da 0008b; o master responde por qualquer dono.
create or replace function public.answer_reservation(p_res bigint, p_accept boolean, p_reason text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles := public.vp_require_player();
  r public.reservations := public.vp_lock_reservation(p_res);
  v public.venues := public.vp_reservation_venue(r);
  v_reason text := nullif(btrim(p_reason), '');
begin
  if v.owner_id <> me.id then
    if not public.vp_is_god() then raise exception 'VP_NOT_VENUE_OWNER'; end if;
    perform public.vp_set_god(true);
  end if;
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

-- Cancelamento: corpo da 0008b. O master como capitão ou vice não tem a regra das 24 h;
-- o master sem vínculo cancela como dono (só confirmada, motivo obrigatório).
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
    if r.status = 'confirmed' and r.starts_at - now() < interval '24 hours' then
      if not public.vp_is_god() then raise exception 'VP_CANCEL_TOO_LATE'; end if;
      perform public.vp_set_god(true);
    end if;
    update public.reservations
       set status = 'cancelled_team', status_reason = v_reason, cancelled_by = me.id, cancelled_at = now()
     where id = r.id;
    perform public.vp_notify_venue_staff(v.id, 'reservation_cancelled', v_payload || jsonb_build_object('by', 'team'));
    perform public.vp_reservation_audit('reservation_cancel_team', r.id, null);
  elsif v.owner_id = me.id or public.vp_is_god() then
    if v.owner_id <> me.id then perform public.vp_set_god(true); end if;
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

-- Convidados: corpos da 0008b; o master mexe em qualquer lista.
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
    if not public.vp_is_god() then raise exception 'VP_NOT_TEAM_STAFF'; end if;
    perform public.vp_set_god(true);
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
    if not public.vp_is_god() then raise exception 'VP_NOT_TEAM_STAFF'; end if;
    perform public.vp_set_god(true);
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

-- Histórico do time: corpo da 0008 + master.
create or replace function public.team_reservation_stats(p_team bigint)
returns table (completed int, no_show int)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if auth.uid() is null or public.current_user_banned() or not (
       public.vp_is_god()
    or exists (select 1 from public.team_members m
                where m.team_id = p_team and m.profile_id = auth.uid() and m.status = 'active')
    or exists (select 1 from public.reservations r join public.courts c on c.id = r.court_id
                where r.team_id = p_team and public.is_venue_staff(c.venue_id))) then
    raise exception 'VP_FORBIDDEN';
  end if;
  return query
    select count(*) filter (where r.status = 'completed')::int, count(*) filter (where r.status = 'no_show')::int
      from public.reservations r
     where r.team_id = p_team and r.ends_at > now() - interval '180 days';
end;
$$;

-- Usuários: o master edita apelido, número e posição de qualquer jogador.
create or replace function public.admin_update_profile(
  p_profile uuid, p_nickname text, p_shirt_number smallint, p_position text
) returns void language plpgsql security definer set search_path = public
as $$
declare v_nickname text := btrim(coalesce(p_nickname, ''));
begin
  perform public.vp_require_player();
  if not public.vp_is_god() then raise exception 'VP_FORBIDDEN'; end if;
  if not exists (select 1 from public.profiles where id = p_profile) then raise exception 'VP_NOT_FOUND'; end if;
  if char_length(v_nickname) not between 2 and 20 then raise exception 'VP_INVALID_PROFILE'; end if;
  if p_position is not null and p_position not in ('GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA') then
    raise exception 'VP_INVALID_PROFILE';
  end if;
  update public.profiles
     set nickname = v_nickname, shirt_number = p_shirt_number, position = coalesce(p_position, position), updated_at = now()
   where id = p_profile;
  insert into public.audit_log (actor_id, action, target_type, target_id, payload)
  values (auth.uid(), 'admin_update_profile', 'profile', p_profile::text,
          jsonb_build_object('nickname', v_nickname, 'shirt_number', p_shirt_number, 'position', p_position, 'god', true));
end;
$$;
grant execute on function public.admin_update_profile(uuid, text, smallint, text) to authenticated;

-- Card "Dono da Rua": nível e XP fictícios do master. Roda como administrador, então o trigger de campos protegidos deixa.
update public.profiles
   set level = 99, xp = 999999
 where id in (select profile_id from public.platform_roles where role = 'master');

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
