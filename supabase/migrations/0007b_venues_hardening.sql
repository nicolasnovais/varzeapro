-- VarzeaPro · 0007b · Ajustes de locais após a revisão final (Fase 3A).

-- Moderador não revisa o próprio local.
create or replace function public.vp_require_moderator(p_venue bigint)
returns public.venues language plpgsql security definer set search_path = public
as $$
declare v public.venues;
begin
  perform public.vp_require_player();
  v := public.vp_lock_venue(p_venue);
  if v.owner_id = auth.uid() then raise exception 'VP_FORBIDDEN'; end if;
  if not public.can_moderate_region(v.region_id) then raise exception 'VP_FORBIDDEN'; end if;
  return v;
end;
$$;

-- Moderador banido não lê a chave Pix.
create or replace function public.venue_private(p_venue bigint)
returns table (pix_key text, pix_key_type text)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if public.current_user_banned() or not exists (select 1 from public.venues v
                  where v.id = p_venue and (public.is_venue_staff(v.id) or public.can_moderate_region(v.region_id))) then
    raise exception 'VP_FORBIDDEN';
  end if;
  return query select v.pix_key, v.pix_key_type from public.venues v where v.id = p_venue;
end;
$$;

-- Horários extras e bloqueios passam a ser auditados.
create or replace function public.add_court_extra_window(p_court bigint, p_day date, p_starts time, p_ends time)
returns bigint language plpgsql security definer set search_path = public
as $$
declare
  c public.courts := public.vp_require_court_owner(p_court);
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_id bigint;
begin
  if p_day is null or p_day < v_today or p_day > v_today + 60 or p_starts is null or p_ends is null
     or p_starts >= p_ends or not public.is_half_hour(p_starts) or not public.is_half_hour(p_ends)
     or exists (select 1 from public.court_extra_windows w
                 where w.court_id = c.id and w.day = p_day and w.starts < p_ends and p_starts < w.ends) then
    raise exception 'VP_HOURS_INVALID';
  end if;
  insert into public.court_extra_windows (court_id, day, starts, ends) values (c.id, p_day, p_starts, p_ends)
  returning id into v_id;
  perform public.vp_venue_audit('court_update', (select v from public.venues v where v.id = c.venue_id),
                                jsonb_build_object('court_name', c.name, 'part', 'extra'));
  return v_id;
end;
$$;

create or replace function public.remove_court_extra_window(p_id bigint)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_court bigint;
  c public.courts;
begin
  select court_id into v_court from public.court_extra_windows where id = p_id;
  if v_court is null then raise exception 'VP_VENUE_NOT_FOUND'; end if;
  c := public.vp_require_court_owner(v_court);
  delete from public.court_extra_windows where id = p_id;
  perform public.vp_venue_audit('court_update', (select v from public.venues v where v.id = c.venue_id),
                                jsonb_build_object('court_name', c.name, 'part', 'extra'));
end;
$$;

create or replace function public.add_court_block(p_court bigint, p_starts timestamptz, p_ends timestamptz, p_reason text)
returns bigint language plpgsql security definer set search_path = public
as $$
declare
  c public.courts := public.vp_require_court_owner(p_court);
  v_id bigint;
begin
  if p_starts is null or p_ends is null or p_starts >= p_ends or p_ends <= now()
     or p_ends - p_starts > interval '62 days' or char_length(coalesce(p_reason, '')) > 120 then
    raise exception 'VP_HOURS_INVALID';
  end if;
  insert into public.court_blocks (court_id, starts_at, ends_at, reason)
  values (c.id, p_starts, p_ends, nullif(btrim(p_reason), ''))
  returning id into v_id;
  perform public.vp_venue_audit('court_update', (select v from public.venues v where v.id = c.venue_id),
                                jsonb_build_object('court_name', c.name, 'part', 'block'));
  return v_id;
end;
$$;

create or replace function public.remove_court_block(p_id bigint)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_court bigint;
  c public.courts;
begin
  select court_id into v_court from public.court_blocks where id = p_id;
  if v_court is null then raise exception 'VP_VENUE_NOT_FOUND'; end if;
  c := public.vp_require_court_owner(v_court);
  delete from public.court_blocks where id = p_id;
  perform public.vp_venue_audit('court_update', (select v from public.venues v where v.id = c.venue_id),
                                jsonb_build_object('court_name', c.name, 'part', 'block'));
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
