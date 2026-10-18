-- VarzeaPro · 0008 · Reservas (Fase 3B): pedido, resposta, cancelamento, convidados e encerramento.

-- Se esta linha falhar, ative btree_gist em Database → Extensions e rode o arquivo de novo.
create extension if not exists btree_gist with schema extensions;

create table public.reservations (
  id bigint generated always as identity primary key,
  court_id bigint not null references public.courts (id) on delete cascade,
  team_id bigint not null references public.teams (id) on delete cascade,
  requested_by uuid references public.profiles (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  minutes smallint not null check (minutes in (60, 90, 120)),
  price_cents int not null check (price_cents between 500 and 5000 and price_cents % 500 = 0),
  is_peak boolean not null,
  payment_mode text not null check (payment_mode in ('each', 'captain')),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'rejected', 'cancelled_team', 'cancelled_owner', 'no_show', 'completed')),
  status_reason text check (char_length(status_reason) <= 300),
  answered_by uuid references public.profiles (id) on delete set null,
  answered_at timestamptz,
  cancelled_by uuid references public.profiles (id) on delete set null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  check (extract(epoch from ends_at - starts_at) = minutes * 60),
  constraint reservations_no_overlap exclude using gist (court_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('pending', 'confirmed'))
);
create index reservations_court_starts on public.reservations (court_id, starts_at);
create index reservations_team_starts on public.reservations (team_id, starts_at);

create table public.reservation_guests (
  reservation_id bigint not null references public.reservations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (reservation_id, profile_id)
);
create index reservation_guests_profile on public.reservation_guests (profile_id);

-- Leitura: o elenco ativo do time, os convidados, o dono e os operadores do local, e a moderação da região.
create or replace function public.can_see_reservation(p_res bigint)
returns boolean language sql stable security definer set search_path = public
as $$
  select not public.current_user_banned() and exists (
    select 1
      from public.reservations r
      join public.courts c on c.id = r.court_id
      join public.venues v on v.id = c.venue_id
     where r.id = p_res
       and (exists (select 1 from public.team_members m
                     where m.team_id = r.team_id and m.profile_id = auth.uid() and m.status = 'active')
            or exists (select 1 from public.reservation_guests g where g.reservation_id = r.id and g.profile_id = auth.uid())
            or public.is_venue_staff(v.id)
            or public.can_moderate_region(v.region_id)))
$$;

alter table public.reservations enable row level security;
alter table public.reservation_guests enable row level security;
create policy reservations_read on public.reservations for select to authenticated using (public.can_see_reservation(id));
create policy reservation_guests_read on public.reservation_guests for select to authenticated
  using (public.can_see_reservation(reservation_id));
revoke all on public.reservations, public.reservation_guests from anon, authenticated;
grant select on public.reservations, public.reservation_guests to authenticated;

-- Avisos: os de reserva também vão por e-mail.
create or replace function public.vp_notify(p_profile uuid, p_type text, p_payload jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.notifications (profile_id, type, payload, email_status)
  select p.id, p_type, p_payload,
         case
           when p_type not in ('team_inclusion', 'team_join_request', 'team_captaincy_received',
                               'venue_approved', 'venue_rejected',
                               'reservation_requested', 'reservation_accepted', 'reservation_rejected',
                               'reservation_cancelled') then null
           when p.email_notifications and not p.banned then 'pending'
           else 'skipped'
         end
    from public.profiles p
   where p.id = p_profile;
end;
$$;

-- Reativar um local avisa só no sino (antes saía venue_approved, que manda o e-mail de aprovação).
create or replace function public.set_venue_status(p_venue bigint, p_status text, p_note text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v public.venues := public.vp_require_moderator(p_venue);
  v_note text := nullif(btrim(p_note), '');
begin
  if p_status is null then raise exception 'VP_VENUE_STATE'; end if;
  if not ((v.status = 'approved' and p_status = 'suspended') or (v.status = 'suspended' and p_status = 'approved')) then
    raise exception 'VP_VENUE_STATE';
  end if;
  if p_status = 'suspended' and v_note is null then raise exception 'VP_NOTE_REQUIRED'; end if;
  if char_length(coalesce(v_note, '')) > 500 then raise exception 'VP_INVALID_VENUE'; end if;
  if p_status = 'approved' and exists (select 1 from public.venues x where x.id <> v.id and x.cep = v.cep
       and x.number = v.number and x.status in ('pending', 'approved')) then
    raise exception 'VP_VENUE_DUPLICATE';
  end if;
  update public.venues
     set status = p_status, review_note = v_note, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
   where id = v.id;
  perform public.vp_notify(v.owner_id, case when p_status = 'suspended' then 'venue_suspended' else 'venue_reactivated' end,
                           public.vp_venue_payload(v) || jsonb_build_object('note', v_note));
  perform public.vp_venue_audit(case when p_status = 'suspended' then 'venue_suspend' else 'venue_reactivate' end, v, null);
end;
$$;

-- Helpers internos (prefixo vp_). execute revogado no fim do arquivo.
create or replace function public.vp_minutes_of(p time)
returns int language sql immutable
as $$ select (extract(epoch from p) / 60)::int $$;

create or replace function public.vp_reservation_payload(p_res bigint)
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
           'reservation_id', r.id, 'starts_at', r.starts_at, 'minutes', r.minutes,
           'court_name', c.name, 'venue_id', v.id, 'venue_name', v.name, 'venue_slug', v.slug,
           'team_id', t.id, 'team_name', t.name, 'team_slug', t.slug)
    from public.reservations r
    join public.courts c on c.id = r.court_id
    join public.venues v on v.id = c.venue_id
    join public.teams t on t.id = r.team_id
   where r.id = p_res
$$;

create or replace function public.vp_notify_venue_staff(p_venue bigint, p_type text, p_payload jsonb)
returns void language plpgsql security definer set search_path = public
as $$
declare r record;
begin
  for r in select owner_id as profile_id from public.venues where id = p_venue
           union
           select profile_id from public.venue_operators where venue_id = p_venue loop
    perform public.vp_notify(r.profile_id, p_type, p_payload);
  end loop;
end;
$$;

create or replace function public.vp_reservation_audit(p_action text, p_res bigint, p_extra jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.audit_log (actor_id, action, target_type, target_id, payload)
  values (auth.uid(), p_action, 'reservation', p_res::text,
          coalesce(public.vp_reservation_payload(p_res), '{}'::jsonb) || coalesce(p_extra, '{}'::jsonb));
end;
$$;

-- Mesma regra de freeStarts em assets/js/lib/schedule.js. Mantenha as duas iguais.
-- Devolve se o início cai no pico; levanta erro VP_ se o horário não serve.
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
  if p_starts < now() + interval '1 hour' or p_starts > now() + interval '60 days' then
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

-- Pedido: capitão ou vice, em nome do próprio time.
create or replace function public.request_reservation(p_court bigint, p_starts timestamptz, p_minutes int, p_payment_mode text)
returns bigint language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles := public.vp_require_player();
  m public.team_members := public.vp_membership(me.id);
  t public.teams;
  c public.courts;
  v public.venues;
  v_price int;
  v_peak_price int;
  v_peak boolean;
  v_id bigint;
begin
  if m.id is null or m.role not in ('captain', 'vice') then raise exception 'VP_NOT_TEAM_STAFF'; end if;
  t := public.vp_lock_team(m.team_id);
  -- Trava a quadra: dois pedidos simultâneos no mesmo horário viram um sucesso e um VP_SLOT_UNAVAILABLE.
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

create or replace function public.vp_lock_reservation(p_res bigint)
returns public.reservations language plpgsql security definer set search_path = public
as $$
declare r public.reservations;
begin
  select * into r from public.reservations where id = p_res for update;
  if not found then raise exception 'VP_RESERVATION_NOT_FOUND'; end if;
  return r;
end;
$$;

create or replace function public.vp_reservation_venue(p_res public.reservations)
returns public.venues language sql stable security definer set search_path = public
as $$ select v.* from public.venues v join public.courts c on c.venue_id = v.id where c.id = p_res.court_id $$;

-- Resposta: só o dono, só pedido pendente com início no futuro.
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
  update public.reservations
     set status = case when p_accept then 'confirmed' else 'rejected' end,
         status_reason = v_reason, answered_by = me.id, answered_at = now()
   where id = r.id;
  perform public.vp_notify_staff(r.team_id, case when p_accept then 'reservation_accepted' else 'reservation_rejected' end,
    public.vp_reservation_payload(r.id) || jsonb_build_object('reason', v_reason), null);
  perform public.vp_reservation_audit(case when p_accept then 'reservation_accept' else 'reservation_reject' end, r.id, null);
end;
$$;

-- Cancelamento: o time até 24 h antes (pedido pendente até o início); o dono antes do fim, com motivo.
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

-- Convidados: até 10, com conta, fora do elenco ativo.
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
  if r.status not in ('pending', 'confirmed') or r.ends_at <= now() then raise exception 'VP_RESERVATION_CLOSED'; end if;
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
  if r.status not in ('pending', 'confirmed') or r.ends_at <= now() then raise exception 'VP_RESERVATION_CLOSED'; end if;
  delete from public.reservation_guests where reservation_id = r.id and profile_id = p_profile;
  if not found then raise exception 'VP_GUEST_NOT_FOUND'; end if;
  select username into v_username from public.profiles where id = p_profile;
  perform public.vp_reservation_audit('reservation_guest_remove', r.id, jsonb_build_object('player', v_username));
end;
$$;

-- Lista da reserva: o elenco ativo do time agora mais os convidados.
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
     order by 7 desc, 3;
end;
$$;

-- Histórico do time (últimos 180 dias): para o próprio time e para o dono ou operadores de um local onde o time já pediu reserva.
create or replace function public.team_reservation_stats(p_team bigint)
returns table (completed int, no_show int)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if auth.uid() is null or public.current_user_banned() or not (
       exists (select 1 from public.team_members m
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

-- Próximas reservas do meu time e as em que sou convidado.
create or replace function public.my_upcoming_reservations()
returns table (id bigint, starts_at timestamptz, ends_at timestamptz, minutes smallint, status text,
               court_name text, venue_name text, venue_slug text, team_name text, origin text)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if auth.uid() is null or public.current_user_banned() then raise exception 'VP_FORBIDDEN'; end if;
  return query
    select r.id, r.starts_at, r.ends_at, r.minutes, r.status, c.name, v.name, v.slug, t.name,
           case when m.profile_id is not null then 'team' else 'guest' end
      from public.reservations r
      join public.courts c on c.id = r.court_id
      join public.venues v on v.id = c.venue_id
      join public.teams t on t.id = r.team_id
      left join public.team_members m on m.team_id = r.team_id and m.profile_id = auth.uid() and m.status = 'active'
      left join public.reservation_guests g on g.reservation_id = r.id and g.profile_id = auth.uid()
     where (m.profile_id is not null or g.profile_id is not null)
       and r.status in ('pending', 'confirmed') and r.ends_at > now()
     order by r.starts_at
     limit 10;
end;
$$;

-- Intervalos ocupados (bloqueios e reservas ativas), sem identificar quem ocupa.
create or replace function public.court_busy(p_court bigint, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.can_see_court(p_court) then raise exception 'VP_VENUE_NOT_FOUND'; end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '62 days' then
    raise exception 'VP_HOURS_INVALID';
  end if;
  return query
    select x.starts_at, x.ends_at from (
      select b.starts_at, b.ends_at from public.court_blocks b
       where b.court_id = p_court and b.starts_at < p_to and p_from < b.ends_at
      union all
      select r.starts_at, r.ends_at from public.reservations r
       where r.court_id = p_court and r.status in ('pending', 'confirmed') and r.starts_at < p_to and p_from < r.ends_at
    ) x
    order by x.starts_at;
end;
$$;

-- Encerramento (pg_cron a cada 15 minutos): sem resposta no início vira recusado; confirmada passada vira concluída.
-- Antes da 3C não há check-in, então toda confirmada passada conta como concluída.
create or replace function public.close_reservations()
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  r record;
  v_expired int := 0;
  v_completed int;
begin
  for r in update public.reservations
              set status = 'rejected', status_reason = 'sem resposta', answered_at = now()
            where status = 'pending' and starts_at <= now()
           returning id, team_id loop
    perform public.vp_notify_staff(r.team_id, 'reservation_expired', public.vp_reservation_payload(r.id), null);
    v_expired := v_expired + 1;
  end loop;
  update public.reservations set status = 'completed' where status = 'confirmed' and ends_at <= now();
  get diagnostics v_completed = row_count;
  return jsonb_build_object('expired', v_expired, 'completed', v_completed);
end;
$$;

revoke execute on function public.close_reservations() from public, anon, authenticated;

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

select cron.schedule('vp-close-reservations', '*/15 * * * *', 'select public.close_reservations()');
