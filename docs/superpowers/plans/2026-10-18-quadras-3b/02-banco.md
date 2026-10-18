# Fase 3B · Parte 2: banco, API e avisos (Tarefas 2 e 3)

Leia antes `00-overview.md`. A Tarefa 1 já está na `main`.

---

### Task 2: Migração `0008_reservations.sql` e teste SQL `008` (ponto de parada)

**Files:**
- Create: `supabase/migrations/0008_reservations.sql`, `supabase/tests/008_reservations_test.sql`

**Interfaces:**
- Consumes (já no banco, das migrações 0002 a 0007b):
  - Funções: `vp_require_player()`, `vp_membership(uuid)`, `vp_lock_team(bigint)`, `vp_notify_staff(team, type, payload, except)`, `vp_notify(profile, type, payload)`, `can_moderate_region(bigint)`, `is_venue_staff(bigint)`, `current_user_banned()`, `vp_require_moderator(bigint)` e `vp_venue_payload(venues)`.
  - Tabelas: `venues`, `courts`, `court_hours`, `court_peaks`, `court_extra_windows`, `court_blocks`, `court_prices`, `teams`, `team_members`, `notifications` e `audit_log`.
- Produces (Tarefa 3):
  - Tabelas `public.reservations` e `public.reservation_guests`, com as colunas da spec (seção 3.2).
  - Pedido e resposta:
    - `request_reservation(p_court bigint, p_starts timestamptz, p_minutes int, p_payment_mode text)` devolve `bigint`.
    - `answer_reservation(p_res bigint, p_accept boolean, p_reason text)`.
    - `cancel_reservation(p_res bigint, p_reason text)`.
  - Convidados:
    - `add_reservation_guest(p_res bigint, p_username text)`.
    - `remove_reservation_guest(p_res bigint, p_profile uuid)`.
  - Leitura:
    - `reservation_roster(p_res bigint)` devolve `table (profile_id uuid, username text, nickname text, avatar_url text, shirt_number smallint, position text, origin text, role text)`.
    - `team_reservation_stats(p_team bigint)` devolve `table (completed int, no_show int)`.
    - `my_upcoming_reservations()` devolve `table (id bigint, starts_at timestamptz, ends_at timestamptz, minutes smallint, status text, court_name text, venue_name text, venue_slug text, team_name text, origin text)`.
    - `court_busy(p_court, p_from, p_to)`: mesma assinatura da 3A, agora incluindo as reservas.
  - Encerramento: `close_reservations()` devolve `jsonb`, agendado no `pg_cron` como `vp-close-reservations`.
  - Tipos de aviso novos: `reservation_requested`, `reservation_accepted`, `reservation_rejected`, `reservation_expired`, `reservation_cancelled`, `reservation_guest_added` e `venue_reactivated`.

- [ ] **Step 1: Escrever a migração**

`supabase/migrations/0008_reservations.sql`:

```sql
-- VarzeaPro · 0008 · Reservas (Fase 3B): pedido, resposta, cancelamento, convidados e encerramento.

-- Se esta linha falhar, ative btree_gist em Database → Extensions e rode o arquivo de novo.
create extension if not exists btree_gist;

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

-- Histórico do time (últimos 180 dias), mostrado ao dono em pedidos futuros.
create or replace function public.team_reservation_stats(p_team bigint)
returns table (completed int, no_show int)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if auth.uid() is null or public.current_user_banned() then raise exception 'VP_FORBIDDEN'; end if;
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
```

Notas para o implementador:
- `"position"` vai entre aspas no `returns table` porque `position` é palavra reservada nesse contexto. A coluna de `profiles` já se chama `position`.
- `vp_require_player()` trava a linha do perfil (`for update`). Por isso ele deve ser a primeira declaração das funções de escrita, como nas fases anteriores.

- [ ] **Step 2: Escrever o teste SQL**

`supabase/tests/008_reservations_test.sql`:

```sql
-- VarzeaPro · Testes de reservas (0008). Rode no SQL Editor depois de 0008.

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

create function vp_test.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_label; end if;
end $$;

create function vp_test.uid(p_n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-a000-0000000008' || lpad(p_n::text, 2, '0'))::uuid
$$;

-- Instante no fuso de São Paulo: hoje + p_days, na hora p_time.
create function vp_test.at(p_days int, p_time text) returns timestamptz language sql stable as $$
  select (((now() at time zone 'America/Sao_Paulo')::date + p_days) + p_time::time) at time zone 'America/Sao_Paulo'
$$;

-- Início em hora cheia entre 2 e 4 horas à frente (menos de 24 h, mais que a antecedência mínima).
create function vp_test.soon() returns timestamptz language sql stable as $$
  select date_trunc('hour', now()) + interval '3 hours'
$$;

create function vp_test.court_id() returns bigint language sql stable security definer as $$
  select c.id from public.courts c join public.venues v on v.id = c.venue_id where v.name = 'VPT Arena Reservas'
$$;

create function vp_test.venue_id() returns bigint language sql stable security definer as $$
  select id from public.venues where name = 'VPT Arena Reservas'
$$;

create function vp_test.team(p_name text) returns bigint language sql stable security definer as $$
  select id from public.teams where name = p_name
$$;

-- Última reserva do time.
create function vp_test.res(p_team text) returns bigint language sql stable security definer as $$
  select r.id from public.reservations r join public.teams t on t.id = r.team_id where t.name = p_team order by r.id desc limit 1
$$;

create function vp_test.notifs(p_n int, p_type text) returns int language sql stable security definer as $$
  select count(*)::int from public.notifications where profile_id = vp_test.uid(p_n) and type = p_type
$$;

grant usage on schema vp_test to authenticated;
grant execute on all functions in schema vp_test to authenticated;

-- 1 = dono, 2 = operador, 3 = capitão Alfa, 4 = vice Alfa, 5 = jogador Alfa, 6 = capitão Beta,
-- 7 = estranho, 8 = moderador de Guarulhos, 20 a 30 = convidados.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', vp_test.uid(i), 'authenticated', 'authenticated',
       'r' || i || '@teste.varzeapro', jsonb_build_object('full_name', 'Reserva ' || i, 'accepted_terms', 'true'),
       '{}', now(), now(), now()
  from (select generate_series(1, 8) as i union all select generate_series(20, 30)) s;

update public.profiles
   set username = 'vpt_r' || right(id::text, 2), nickname = 'R' || right(id::text, 2), birth_date = '1990-01-01',
       position = 'MEI', foot = 'D', avatar_url = 'https://exemplo/x.webp', onboarding_done = true
 where id::text like '00000000-0000-4000-a000-0000000008%';

insert into public.platform_roles (profile_id, role, region_id)
select vp_test.uid(8), 'moderator', id from public.regions where slug = 'guarulhos-sp';

insert into public.teams (slug, name, tag, modality, region_id, color_primary, color_secondary)
select s, n, tg, 'society', (select id from public.regions where slug = 'guarulhos-sp'), '#00E5FF', '#05060C'
  from (values ('vpt-alfa', 'VPT Alfa', 'ALF'), ('vpt-beta', 'VPT Beta', 'BET')) x (s, n, tg);

insert into public.team_members (team_id, profile_id, role, joined_via)
values (vp_test.team('VPT Alfa'), vp_test.uid(3), 'captain', 'founder'),
       (vp_test.team('VPT Alfa'), vp_test.uid(4), 'vice', 'invite_link'),
       (vp_test.team('VPT Alfa'), vp_test.uid(5), 'player', 'invite_link'),
       (vp_test.team('VPT Beta'), vp_test.uid(6), 'captain', 'founder');

insert into public.venues (slug, name, owner_id, region_id, status)
select 'vpt-arena-reservas', 'VPT Arena Reservas', vp_test.uid(1), id, 'approved' from public.regions where slug = 'guarulhos-sp';
insert into public.venue_operators (venue_id, profile_id) values (vp_test.venue_id(), vp_test.uid(2));
insert into public.courts (venue_id, name, modality) values (vp_test.venue_id(), 'Campo 1', 'society');
insert into public.court_hours (court_id, weekday, opens, closes)
select vp_test.court_id(), d, '00:00', '24:00' from generate_series(0, 6) d;
insert into public.court_peaks (court_id, weekday, starts, ends)
select vp_test.court_id(), d, '19:00', '22:00' from generate_series(0, 6) d;
insert into public.court_prices (court_id, minutes, price_cents, peak_price_cents)
values (vp_test.court_id(), 60, 1000, 1500), (vp_test.court_id(), 120, 2000, 2500);
insert into public.court_blocks (court_id, starts_at, ends_at, reason)
values (vp_test.court_id(), vp_test.at(2, '03:00'), vp_test.at(2, '05:00'), 'Manutenção');

-- Pedido
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:00'), 60, 'each')$q$,
  'VP_NOT_TEAM_STAFF', 'R1 jogador comum não pede');

select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:15'), 60, 'each')$q$,
  'VP_SLOT_OUTSIDE_HOURS', 'R2 fora de 30 em 30');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '03:00'), 60, 'each')$q$,
  'VP_SLOT_OUTSIDE_HOURS', 'R3 toca bloqueio');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '23:30'), 60, 'each')$q$,
  'VP_SLOT_OUTSIDE_HOURS', 'R4 passa da meia-noite');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), date_trunc('hour', now()) + interval '30 minutes', 60, 'each')$q$,
  'VP_SLOT_TOO_SOON', 'R5 menos de 1 hora');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(61, '19:00'), 60, 'each')$q$,
  'VP_SLOT_TOO_SOON', 'R6 mais de 60 dias');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:00'), 90, 'each')$q$,
  'VP_DURATION_UNAVAILABLE', 'R7 duração sem preço');
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:00'), 60, 'pix')$q$,
  'VP_INVALID_RESERVATION', 'R8 modo de pagamento inválido');
select vp_test.expect_rows($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:00'), 60, 'each')$q$,
  1, 'R9 capitão pede');

select vp_test.as_admin();
select vp_test.check((select price_cents = 1500 and is_peak and status = 'pending' and team_id = vp_test.team('VPT Alfa')
                        from public.reservations where id = vp_test.res('VPT Alfa')), 'R10 preço de pico congelado');
select vp_test.check(vp_test.notifs(1, 'reservation_requested') = 1 and vp_test.notifs(2, 'reservation_requested') = 1,
  'R11 dono e operador avisados');
select vp_test.check((select email_status = 'pending' from public.notifications
                       where profile_id = vp_test.uid(1) and type = 'reservation_requested'), 'R12 pedido vai por e-mail');

select vp_test.as_user(vp_test.uid(6));
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(2, '19:30'), 60, 'each')$q$,
  'VP_SLOT_UNAVAILABLE', 'R13 sobreposição');

-- Leitura
select vp_test.as_user(vp_test.uid(7));
select vp_test.expect_rows($q$select * from public.court_busy(vp_test.court_id(), vp_test.at(2, '00:00'), vp_test.at(3, '00:00'))$q$,
  2, 'R14 ocupado mostra bloqueio e reserva');
select vp_test.expect_rows($q$select 1 from public.reservations$q$, 0, 'R15 estranho não lê');
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_rows($q$select 1 from public.reservations$q$, 1, 'R16 elenco lê');
select vp_test.as_user(vp_test.uid(2));
select vp_test.expect_rows($q$select 1 from public.reservations$q$, 1, 'R17 operador lê');

-- Resposta
select vp_test.expect_error($q$select public.answer_reservation(vp_test.res('VPT Alfa'), true, null)$q$,
  'VP_NOT_VENUE_OWNER', 'R18 operador não responde');
select vp_test.as_user(vp_test.uid(1));
select public.answer_reservation(vp_test.res('VPT Alfa'), true, null);
select vp_test.expect_error($q$select public.answer_reservation(vp_test.res('VPT Alfa'), false, null)$q$,
  'VP_RESERVATION_CLOSED', 'R19 responder de novo');
select vp_test.as_admin();
select vp_test.check((select status = 'confirmed' from public.reservations where id = vp_test.res('VPT Alfa')), 'R20 confirmada');
select vp_test.check(vp_test.notifs(3, 'reservation_accepted') = 1 and vp_test.notifs(4, 'reservation_accepted') = 1,
  'R21 capitão e vice avisados');

-- Convidados
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error($q$select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'vpt_r20')$q$,
  'VP_NOT_TEAM_STAFF', 'R22 jogador comum não convida');
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'vpt_r05')$q$,
  'VP_GUEST_IN_TEAM', 'R23 elenco não vira convidado');
select vp_test.expect_error($q$select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'ninguem_aqui')$q$,
  'VP_PLAYER_NOT_FOUND', 'R24 username inexistente');
select public.add_reservation_guest(vp_test.res('VPT Alfa'), '@VPT_R20');
select vp_test.expect_error($q$select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'vpt_r20')$q$,
  'VP_GUEST_ALREADY', 'R25 convidado repetido');
select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'vpt_r' || i) from generate_series(21, 29) i;
select vp_test.expect_error($q$select public.add_reservation_guest(vp_test.res('VPT Alfa'), 'vpt_r30')$q$,
  'VP_GUEST_LIMIT', 'R26 décimo primeiro convidado');
select vp_test.expect_rows($q$select * from public.reservation_roster(vp_test.res('VPT Alfa'))$q$, 13, 'R27 lista 3 + 10');
select vp_test.check((select count(*) = 3 from public.reservation_roster(vp_test.res('VPT Alfa')) where origin = 'team'),
  'R28 três do elenco');
select public.remove_reservation_guest(vp_test.res('VPT Alfa'), vp_test.uid(29));
select vp_test.expect_error(format($q$select public.remove_reservation_guest(vp_test.res('VPT Alfa'), %L)$q$, vp_test.uid(29)),
  'VP_GUEST_NOT_FOUND', 'R29 remover de novo');

select vp_test.as_user(vp_test.uid(20));
select vp_test.expect_rows($q$select 1 from public.reservations$q$, 1, 'R30 convidado lê');
select vp_test.check((select origin = 'guest' from public.my_upcoming_reservations() limit 1), 'R31 minhas reservas do convidado');
select vp_test.as_admin();
select vp_test.check(vp_test.notifs(20, 'reservation_guest_added') = 1, 'R32 convidado avisado');

-- Cancelamento
select vp_test.as_user(vp_test.uid(3));
select public.cancel_reservation(vp_test.res('VPT Alfa'), null);
select vp_test.as_admin();
select vp_test.check((select status = 'cancelled_team' from public.reservations where id = vp_test.res('VPT Alfa')),
  'R33 time cancela com mais de 24 h');
select vp_test.check(vp_test.notifs(1, 'reservation_cancelled') = 1, 'R34 dono avisado do cancelamento');

select vp_test.as_user(vp_test.uid(4));
select public.request_reservation(vp_test.court_id(), vp_test.soon(), 60, 'captain');
select vp_test.as_user(vp_test.uid(1));
select public.answer_reservation(vp_test.res('VPT Alfa'), true, null);
select vp_test.as_user(vp_test.uid(4));
select vp_test.expect_error($q$select public.cancel_reservation(vp_test.res('VPT Alfa'), null)$q$,
  'VP_CANCEL_TOO_LATE', 'R35 time não cancela com menos de 24 h');
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error($q$select public.cancel_reservation(vp_test.res('VPT Alfa'), '  ')$q$,
  'VP_NOTE_REQUIRED', 'R36 dono cancela só com motivo');
select public.cancel_reservation(vp_test.res('VPT Alfa'), 'Chuva forte');
select vp_test.as_admin();
select vp_test.check((select status = 'cancelled_owner' and status_reason = 'Chuva forte' from public.reservations
                       where id = vp_test.res('VPT Alfa')), 'R37 dono cancelou');

select vp_test.as_user(vp_test.uid(6));
select public.request_reservation(vp_test.court_id(), vp_test.at(3, '20:00'), 60, 'each');
select public.cancel_reservation(vp_test.res('VPT Beta'), 'Mudamos o dia');
select public.request_reservation(vp_test.court_id(), vp_test.at(4, '20:00'), 60, 'each');
select vp_test.as_user(vp_test.uid(7));
select vp_test.expect_error($q$select public.cancel_reservation(vp_test.res('VPT Beta'), 'x')$q$,
  'VP_FORBIDDEN', 'R38 estranho não cancela');

-- Encerramento
select vp_test.as_admin();
insert into public.reservations (court_id, team_id, starts_at, ends_at, minutes, price_cents, is_peak, payment_mode, status)
values (vp_test.court_id(), vp_test.team('VPT Beta'), date_trunc('hour', now()) - interval '3 hours',
        date_trunc('hour', now()) - interval '2 hours', 60, 1000, false, 'each', 'pending'),
       (vp_test.court_id(), vp_test.team('VPT Beta'), date_trunc('hour', now()) - interval '6 hours',
        date_trunc('hour', now()) - interval '5 hours', 60, 1000, false, 'each', 'confirmed');
select public.close_reservations();
select vp_test.check((select count(*) = 1 from public.reservations
                       where team_id = vp_test.team('VPT Beta') and status = 'rejected' and status_reason = 'sem resposta'),
  'R39 pedido sem resposta expira');
select vp_test.check((select count(*) = 1 from public.reservations
                       where team_id = vp_test.team('VPT Beta') and status = 'completed'), 'R40 confirmada passada conclui');
select vp_test.check(vp_test.notifs(6, 'reservation_expired') = 1, 'R41 capitão avisado da expiração');
select vp_test.check((select count(*) = 1 from public.reservations
                       where team_id = vp_test.team('VPT Beta') and status = 'pending' and starts_at > now()),
  'R42 pedido futuro continua pendente');

select vp_test.as_user(vp_test.uid(1));
select vp_test.check((select completed = 1 and no_show = 0 from public.team_reservation_stats(vp_test.team('VPT Beta'))),
  'R43 histórico do time');

-- Local suspenso e reativado
select vp_test.as_admin();
update public.venues set status = 'suspended' where id = vp_test.venue_id();
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.request_reservation(vp_test.court_id(), vp_test.at(5, '19:00'), 60, 'each')$q$,
  'VP_VENUE_NOT_APPROVED', 'R44 local suspenso não recebe pedido');
select vp_test.as_user(vp_test.uid(8));
select public.set_venue_status(vp_test.venue_id(), 'approved', null);
select vp_test.as_admin();
select vp_test.check(vp_test.notifs(1, 'venue_reactivated') = 1 and vp_test.notifs(1, 'venue_approved') = 0,
  'R45 reativação avisa só no sino');
select vp_test.check((select email_status is null from public.notifications
                       where profile_id = vp_test.uid(1) and type = 'venue_reactivated'), 'R46 reativação sem e-mail');

-- Limpeza
select vp_test.as_admin();
delete from public.teams where name like 'VPT %';
delete from public.venues where name like 'VPT %';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-0000000008%';
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000008%';
drop schema vp_test cascade;

select 'OK: 008_reservations_test passou' as resultado;
```

`supabase/tests/cleanup.sql` não muda. Ele já apaga times e locais `VPT %`, e as reservas e convidados saem em cascata, junto com usuários e auditoria do prefixo de teste.

- [ ] **Step 3: Revisar a migração contra o teste**

Antes de commitar, confira à mão, sem banco:
- Cada código `VP_` que o teste espera é levantado pela migração.
- Os nomes `vp_test.*` usados existem no arquivo de teste.
- O teste cria todos os usuários antes de usá-los.

Run: `grep -o "VP_[A-Z_]*" supabase/tests/008_reservations_test.sql | sort -u` e confira cada um em `supabase/migrations/0008_reservations.sql` (ou nas migrações anteriores, como `VP_PLAYER_NOT_FOUND`, `VP_NOT_VENUE_OWNER`, `VP_NOTE_REQUIRED` e `VP_FORBIDDEN`).

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0008_reservations.sql supabase/tests/008_reservations_test.sql
git commit -m "feat: add reservations schema, RPCs and closing job

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Faça a rotina de entrega. A migração ainda não está aplicada, mas o arquivo não muda o app.

- [ ] **Step 5: PONTO DE PARADA: o usuário aplica a migração**

Copie para a área de transferência e peça ao usuário para colar e rodar no SQL Editor do Supabase (projeto `aizyaoygqafvdyzdmobo`), um de cada vez, confirmando depois de cada um.

1. A migração:

   ```powershell
   Get-Content -Raw -Encoding UTF8 supabase/migrations/0008_reservations.sql | Set-Clipboard
   ```

   Expected: a última linha mostra o id do job do `cron.schedule`, um número. Se falhar em `btree_gist`, o usuário ativa a extensão em Database → Extensions e roda de novo.

2. O teste:

   ```powershell
   Get-Content -Raw -Encoding UTF8 supabase/tests/008_reservations_test.sql | Set-Clipboard
   ```

   Expected: `OK: 008_reservations_test passou`.

Se aparecer `FAIL ...` ou outro erro:
1. Rode `supabase/tests/cleanup.sql`.
2. Corrija a causa com um novo commit.
3. Repita.

Se a correção for na migração já aplicada, escreva o ajuste como `create or replace`, num bloco que o usuário roda por cima, sem recriar tabelas.

Confira também, sem login, com a anon key de `assets/js/core/config.js`: `GET https://aizyaoygqafvdyzdmobo.supabase.co/rest/v1/reservations?select=id&limit=1` responde 200 com `[]`, ou `42501`. Já `PGRST205` significa que a tabela não existe.

Só siga para a Tarefa 3 depois de o usuário confirmar os dois.

---

### Task 3: API, mensagens de erro e avisos do sino

**Files:**
- Modify: `assets/js/core/api.js` (seção "Reservas" no fim)
- Modify: `assets/js/core/errors.js` e `tests/errors.test.js`
- Modify: `assets/js/lib/notifications.js` e `tests/notifications.test.js`

**Interfaces:**
- Consumes: as RPCs da Tarefa 2; `formatSlot` de `lib/reservation.js` e `reservationHref` de `lib/url.js` (Tarefa 1).
- Produces (Tarefas 4 a 7), todas assíncronas:
  - Pedido e resposta:
    - `requestReservation({ courtId, startsAt, minutes, paymentMode })` devolve `number` (o id).
    - `answerReservation(id, accept, reason)`.
    - `cancelReservation(id, reason)`.
  - Convidados: `addReservationGuest(id, username)` e `removeReservationGuest(id, profileId)`.
  - Leitura:
    - `getReservation(id)` devolve a reserva com `court: { id, name, modality, venue: { id, name, slug, owner_id, street, number, neighborhood, city, state, phone } }` e `team: { id, name, slug, tag, crest_url, color_primary, color_secondary }`, ou `null`.
    - `getReservationRoster(id)` devolve `Array<{ profile_id, username, nickname, avatar_url, shirt_number, position, origin, role }>`.
    - `getTeamReservationStats(teamId)` devolve `{ completed, no_show }`.
    - `getMyUpcomingReservations()` devolve a lista de `my_upcoming_reservations`.
    - `getVenueReservations(venueId, fromIso, toIso)` devolve `Array<{ id, starts_at, ends_at, minutes, status, payment_mode, price_cents, court: { id, name }, team: { name, tag, slug } }>`.

- [ ] **Step 1: Write the failing tests**

No fim de `tests/errors.test.js`:

```js
test('erros de reserva da Fase 3B', () => {
  for (const key of [
    'VP_VENUE_NOT_APPROVED', 'VP_SLOT_OUTSIDE_HOURS', 'VP_SLOT_UNAVAILABLE', 'VP_SLOT_TOO_SOON', 'VP_RESERVATION_CLOSED',
    'VP_CANCEL_TOO_LATE', 'VP_GUEST_LIMIT', 'VP_GUEST_IN_TEAM', 'VP_DURATION_UNAVAILABLE', 'VP_INVALID_RESERVATION',
    'VP_RESERVATION_NOT_FOUND', 'VP_GUEST_ALREADY', 'VP_GUEST_NOT_FOUND',
  ]) {
    assert.ok(MESSAGES[key], `falta mensagem para ${key}`);
    assert.equal(translateError({ message: key }), MESSAGES[key]);
  }
  const overlap = { code: '23P01', message: 'conflicting key value violates exclusion constraint "reservations_no_overlap"' };
  assert.equal(translateError(overlap), MESSAGES.VP_SLOT_UNAVAILABLE);
});
```

No fim de `tests/notifications.test.js`:

```js
test('avisos de reserva', () => {
  const p = {
    reservation_id: 9, starts_at: '2026-10-21T22:00:00Z', minutes: 60, court_name: 'Campo 1',
    venue_id: 3, venue_name: 'Arena Teste', venue_slug: 'arena-teste', team_name: 'Unidos FC', team_slug: 'unidos-fc',
    actor: 'ze',
  };
  const slot = 'qua, 21/10 · 19h00–20h00';
  const cases = {
    reservation_requested: [p, `@ze (Unidos FC) pediu o Campo 1 do Arena Teste: ${slot}.`],
    reservation_accepted: [p, `O Arena Teste confirmou a reserva do Unidos FC: ${slot}.`],
    reservation_rejected: [{ ...p, reason: 'Gramado em obra' }, `O Arena Teste recusou a reserva do Unidos FC (${slot}): Gramado em obra`],
    reservation_expired: [p, `O pedido do Unidos FC no Arena Teste (${slot}) expirou sem resposta.`],
    reservation_guest_added: [p, `@ze colocou você na lista do Unidos FC no Arena Teste: ${slot}.`],
  };
  for (const [type, [payload, text]] of Object.entries(cases)) {
    const d = describeNotification({ type, payload });
    assert.equal(d.text, text, type);
    assert.equal(d.href, '/app/reserva.html?id=9', type);
  }
  assert.equal(describeNotification({ type: 'reservation_rejected', payload: p }).text,
    `O Arena Teste recusou a reserva do Unidos FC (${slot}).`);
  assert.equal(describeNotification({ type: 'reservation_cancelled', payload: { ...p, by: 'team' } }).text,
    `O Unidos FC cancelou a reserva de ${slot} no Arena Teste.`);
  assert.equal(describeNotification({ type: 'reservation_cancelled', payload: { ...p, by: 'owner', reason: 'Chuva' } }).text,
    `O Arena Teste cancelou a reserva do Unidos FC (${slot}): Chuva`);
});

test('reativação do local', () => {
  const d = describeNotification({ type: 'venue_reactivated', payload: { venue_id: 3, venue_name: 'Arena Teste' } });
  assert.equal(d.text, 'Seu local Arena Teste foi reativado e voltou para a busca.');
  assert.equal(d.href, '/app/local.html?id=3');
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/errors.test.js tests/notifications.test.js`

Expected: FAIL. Faltam as mensagens, e os tipos novos caem no texto genérico.

- [ ] **Step 3: Mensagens de erro (`assets/js/core/errors.js`)**

No fim do objeto `MESSAGES`, depois de `VP_PRICE_INVALID`, acrescente:

```js
  VP_VENUE_NOT_APPROVED: 'Esse local não está recebendo reservas agora.',
  VP_SLOT_OUTSIDE_HOURS: 'A quadra não abre nesse horário.',
  VP_SLOT_UNAVAILABLE: 'Esse horário acabou de ser reservado. Escolha outro.',
  VP_SLOT_TOO_SOON: 'Peça com pelo menos 1 hora de antecedência e até 60 dias à frente.',
  VP_RESERVATION_CLOSED: 'Essa reserva já foi respondida, cancelada ou encerrada.',
  VP_CANCEL_TOO_LATE: 'Faltam menos de 24 horas. Para cancelar, fale com o dono da quadra.',
  VP_GUEST_LIMIT: 'A reserva já tem 10 convidados.',
  VP_GUEST_IN_TEAM: 'Esse jogador já está no elenco.',
  VP_DURATION_UNAVAILABLE: 'Essa quadra não oferece essa duração.',
  VP_INVALID_RESERVATION: 'Confira os dados da reserva.',
  VP_RESERVATION_NOT_FOUND: 'Reserva não encontrada.',
  VP_GUEST_ALREADY: 'Esse jogador já está na lista.',
  VP_GUEST_NOT_FOUND: 'Esse jogador não está na lista.',
```

Em `translateError`, logo depois do bloco `if (err.code === '23505') { ... }`, acrescente:

```js
  if (err.code === '23P01') return MESSAGES.VP_SLOT_UNAVAILABLE;
```

- [ ] **Step 4: Avisos (`assets/js/lib/notifications.js`)**

Troque a linha do import de `./url.js` por:

```js
import { teamHref, venueManageHref, venueHref, reservationHref } from './url.js';
import { formatSlot } from './reservation.js';
```

Dentro do `switch`, antes de `default:`, acrescente:

```js
    case 'venue_reactivated':
      return result(`Seu local ${p.venue_name} foi reativado e voltou para a busca.`, { href: venueManageHref(p.venue_id) });
    case 'reservation_requested':
      return result(`@${p.actor} (${team}) pediu o ${p.court_name} do ${p.venue_name}: ${formatSlot(p.starts_at, p.minutes)}.`,
        { href: reservationHref(p.reservation_id) });
    case 'reservation_accepted':
      return result(`O ${p.venue_name} confirmou a reserva do ${team}: ${formatSlot(p.starts_at, p.minutes)}.`,
        { href: reservationHref(p.reservation_id) });
    case 'reservation_rejected':
      return result(`O ${p.venue_name} recusou a reserva do ${team} (${formatSlot(p.starts_at, p.minutes)})${p.reason ? `: ${p.reason}` : '.'}`,
        { href: reservationHref(p.reservation_id) });
    case 'reservation_expired':
      return result(`O pedido do ${team} no ${p.venue_name} (${formatSlot(p.starts_at, p.minutes)}) expirou sem resposta.`,
        { href: reservationHref(p.reservation_id) });
    case 'reservation_cancelled':
      return result(p.by === 'owner'
        ? `O ${p.venue_name} cancelou a reserva do ${team} (${formatSlot(p.starts_at, p.minutes)}): ${p.reason}`
        : `O ${team} cancelou a reserva de ${formatSlot(p.starts_at, p.minutes)} no ${p.venue_name}.`,
      { href: reservationHref(p.reservation_id) });
    case 'reservation_guest_added':
      return result(`@${p.actor} colocou você na lista do ${team} no ${p.venue_name}: ${formatSlot(p.starts_at, p.minutes)}.`,
        { href: reservationHref(p.reservation_id) });
```

- [ ] **Step 5: API (`assets/js/core/api.js`)**

No fim do arquivo, acrescente:

```js
// Reservas (Fase 3B)
const RESERVATION_FULL = 'id,team_id,starts_at,ends_at,minutes,price_cents,is_peak,payment_mode,status,status_reason,'
  + 'answered_at,cancelled_at,created_at,'
  + 'court:courts(id,name,modality,venue:venues(id,name,slug,owner_id,street,number,neighborhood,city,state,phone)),'
  + 'team:teams(id,name,slug,tag,crest_url,color_primary,color_secondary)';

export async function requestReservation({ courtId, startsAt, minutes, paymentMode }) {
  return unwrap(await supabase.rpc('request_reservation', {
    p_court: courtId, p_starts: startsAt, p_minutes: minutes, p_payment_mode: paymentMode,
  }));
}

export async function answerReservation(id, accept, reason) {
  unwrap(await supabase.rpc('answer_reservation', { p_res: id, p_accept: accept, p_reason: reason ?? null }));
}

export async function cancelReservation(id, reason) {
  unwrap(await supabase.rpc('cancel_reservation', { p_res: id, p_reason: reason ?? null }));
}

export async function addReservationGuest(id, username) {
  unwrap(await supabase.rpc('add_reservation_guest', { p_res: id, p_username: username }));
}

export async function removeReservationGuest(id, profileId) {
  unwrap(await supabase.rpc('remove_reservation_guest', { p_res: id, p_profile: profileId }));
}

export async function getReservation(id) {
  return unwrap(await supabase.from('reservations').select(RESERVATION_FULL).eq('id', id).maybeSingle());
}

export async function getReservationRoster(id) {
  return unwrap(await supabase.rpc('reservation_roster', { p_res: id }));
}

export async function getTeamReservationStats(teamId) {
  const rows = unwrap(await supabase.rpc('team_reservation_stats', { p_team: teamId }));
  return rows?.[0] ?? { completed: 0, no_show: 0 };
}

export async function getMyUpcomingReservations() {
  return unwrap(await supabase.rpc('my_upcoming_reservations'));
}

export async function getVenueReservations(venueId, fromIso, toIso) {
  return unwrap(await supabase.from('reservations')
    .select('id,starts_at,ends_at,minutes,status,payment_mode,price_cents,court:courts!inner(id,name,venue_id),team:teams(name,tag,slug)')
    .eq('court.venue_id', venueId)
    .gte('starts_at', fromIso).lt('starts_at', toIso)
    .order('starts_at'));
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `node --test tests/errors.test.js tests/notifications.test.js && npm test`

Expected: PASS. O total fica em 152, com 2 novos em `notifications` e 1 novo em `errors`. Ajuste a conta se a Tarefa 1 tiver mudado o total.

- [ ] **Step 7: Commit e entrega**

```bash
git add assets/js/core/api.js assets/js/core/errors.js assets/js/lib/notifications.js tests/errors.test.js tests/notifications.test.js
git commit -m "feat: add reservations API, error messages and notifications

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Faça a rotina de entrega **só se** o usuário já confirmou a migração `0008` e o teste `008` (Tarefa 2, Step 5).
