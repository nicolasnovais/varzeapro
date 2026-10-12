-- VarzeaPro · 0007 · Locais e quadras (Fase 3A): tabelas, RLS, storage de fotos e funções.

-- Funções puras usadas pelas restrições
create or replace function public.is_half_hour(p time)
returns boolean language sql immutable
as $$ select extract(epoch from p)::int % 1800 = 0 $$;

-- Mesmas regras de normalizePixKey em assets/js/lib/venue.js (formato; o dígito verificador fica no cliente).
create or replace function public.valid_pix_key(p_type text, p_key text)
returns boolean language sql immutable
as $$
  select case p_type
    when 'cpf' then coalesce(p_key, '') ~ '^[0-9]{11}$'
    when 'cnpj' then coalesce(p_key, '') ~ '^[0-9]{14}$'
    when 'email' then coalesce(p_key, '') ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
                      and p_key = lower(p_key) and char_length(p_key) <= 77
    when 'phone' then coalesce(p_key, '') ~ '^\+55[1-9][1-9]([2-5][0-9]{7}|9[0-9]{8})$'
    when 'random' then coalesce(p_key, '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    else false
  end
$$;

create table public.venues (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 50),
  name text not null check (char_length(btrim(name)) between 3 and 60),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  region_id bigint not null references public.regions (id),
  cep text check (cep ~ '^[0-9]{8}$'),
  street text check (char_length(street) <= 120),
  number text check (char_length(number) between 1 and 10),
  complement text check (char_length(complement) <= 60),
  neighborhood text check (char_length(neighborhood) <= 60),
  city text check (char_length(city) <= 60),
  state char(2) check (state ~ '^[A-Z]{2}$'),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  phone text check (phone ~ '^[1-9][1-9]([2-5][0-9]{7}|9[0-9]{8})$'),
  pix_key text,
  pix_key_type text check (pix_key_type in ('cpf', 'cnpj', 'email', 'phone', 'random')),
  description text check (char_length(description) <= 500),
  status text not null default 'draft' check (status in ('draft', 'pending', 'approved', 'rejected', 'suspended')),
  review_note text check (char_length(review_note) <= 500),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (pix_key is null or public.valid_pix_key(pix_key_type, pix_key))
);

create unique index venues_address_active on public.venues (cep, number) where status in ('pending', 'approved');
create index venues_region_status on public.venues (region_id, status);
create index venues_owner on public.venues (owner_id);

create table public.venue_photos (
  id bigint generated always as identity primary key,
  venue_id bigint not null references public.venues (id) on delete cascade,
  url text not null check (char_length(url) <= 500),
  kind text not null check (kind in ('facade', 'other')),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index venue_photos_venue on public.venue_photos (venue_id, position);

create table public.venue_operators (
  venue_id bigint not null references public.venues (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (venue_id, profile_id)
);
create index venue_operators_profile on public.venue_operators (profile_id);

create table public.courts (
  id bigint generated always as identity primary key,
  venue_id bigint not null references public.venues (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 30),
  modality text not null check (modality in ('campo', 'society', 'futsal')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index courts_venue on public.courts (venue_id);

create table public.court_hours (
  id bigint generated always as identity primary key,
  court_id bigint not null references public.courts (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens time not null,
  closes time not null,
  check (opens < closes and public.is_half_hour(opens) and public.is_half_hour(closes))
);
create index court_hours_court on public.court_hours (court_id, weekday);

create table public.court_peaks (
  id bigint generated always as identity primary key,
  court_id bigint not null references public.courts (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  starts time not null,
  ends time not null,
  check (starts < ends and public.is_half_hour(starts) and public.is_half_hour(ends))
);
create index court_peaks_court on public.court_peaks (court_id, weekday);

create table public.court_extra_windows (
  id bigint generated always as identity primary key,
  court_id bigint not null references public.courts (id) on delete cascade,
  day date not null,
  starts time not null,
  ends time not null,
  check (starts < ends and public.is_half_hour(starts) and public.is_half_hour(ends))
);
create index court_extra_windows_court on public.court_extra_windows (court_id, day);

create table public.court_blocks (
  id bigint generated always as identity primary key,
  court_id bigint not null references public.courts (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text check (char_length(reason) <= 120),
  created_at timestamptz not null default now(),
  check (starts_at < ends_at)
);
create index court_blocks_court on public.court_blocks (court_id, starts_at);

create table public.court_prices (
  court_id bigint not null references public.courts (id) on delete cascade,
  minutes smallint not null check (minutes in (60, 90, 120)),
  price_cents int not null check (price_cents between 500 and 5000 and price_cents % 500 = 0),
  peak_price_cents int not null check (peak_price_cents between 500 and 5000 and peak_price_cents % 500 = 0),
  primary key (court_id, minutes)
);

-- Helpers de leitura usados pelas políticas
create or replace function public.can_moderate_region(p_region bigint)
returns boolean language sql stable security definer set search_path = public
as $$ select public.has_role('master') or (p_region is not null and public.has_role('moderator', p_region)) $$;

create or replace function public.is_venue_owner(p_venue bigint)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.venues where id = p_venue and owner_id = auth.uid()) $$;

create or replace function public.is_venue_staff(p_venue bigint)
returns boolean language sql stable security definer set search_path = public
as $$
  select not public.current_user_banned() and (
         public.is_venue_owner(p_venue)
      or exists (select 1 from public.venue_operators where venue_id = p_venue and profile_id = auth.uid()))
$$;

create or replace function public.can_see_venue(p_venue bigint)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.venues v
     where v.id = p_venue
       and (v.status = 'approved' or (not public.current_user_banned() and (v.owner_id = auth.uid()
            or public.can_moderate_region(v.region_id)
            or exists (select 1 from public.venue_operators o where o.venue_id = v.id and o.profile_id = auth.uid())))))
$$;

create or replace function public.can_see_court(p_court bigint)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.courts c where c.id = p_court and public.can_see_venue(c.venue_id)) $$;

create or replace function public.can_manage_venue_photos(p_folder text)
returns boolean language plpgsql stable security definer set search_path = public
as $$
begin
  if p_folder is null or p_folder !~ '^[0-9]{1,18}$' then return false; end if;
  return public.is_venue_owner(p_folder::bigint) and not public.current_user_banned();
end;
$$;

-- RLS: só leitura. Toda escrita passa pelas funções abaixo.
alter table public.venues enable row level security;
alter table public.venue_photos enable row level security;
alter table public.venue_operators enable row level security;
alter table public.courts enable row level security;
alter table public.court_hours enable row level security;
alter table public.court_peaks enable row level security;
alter table public.court_extra_windows enable row level security;
alter table public.court_blocks enable row level security;
alter table public.court_prices enable row level security;

create policy venues_read on public.venues for select to authenticated using (public.can_see_venue(id));
create policy venue_photos_read on public.venue_photos for select to authenticated using (public.can_see_venue(venue_id));
create policy venue_operators_read on public.venue_operators for select to authenticated
  using (profile_id = auth.uid() or public.is_venue_owner(venue_id)
         or public.can_moderate_region((select v.region_id from public.venues v where v.id = venue_id)));
create policy courts_read on public.courts for select to authenticated using (public.can_see_venue(venue_id));
create policy court_hours_read on public.court_hours for select to authenticated using (public.can_see_court(court_id));
create policy court_peaks_read on public.court_peaks for select to authenticated using (public.can_see_court(court_id));
create policy court_extra_windows_read on public.court_extra_windows for select to authenticated using (public.can_see_court(court_id));
create policy court_blocks_read on public.court_blocks for select to authenticated using (public.can_see_court(court_id));
create policy court_prices_read on public.court_prices for select to authenticated using (public.can_see_court(court_id));

-- A chave Pix não sai pelo select: só por venue_private().
revoke all on public.venues, public.venue_photos, public.venue_operators, public.courts, public.court_hours,
  public.court_peaks, public.court_extra_windows, public.court_blocks, public.court_prices from anon, authenticated;
grant select (id, slug, name, owner_id, region_id, cep, street, number, complement, neighborhood, city, state,
  lat, lng, phone, description, status, review_note, reviewed_at, submitted_at, created_at, updated_at)
  on public.venues to authenticated;
grant select on public.venue_photos, public.venue_operators, public.courts, public.court_hours, public.court_peaks,
  public.court_extra_windows, public.court_blocks, public.court_prices to authenticated;

-- Storage de fotos: leitura pública, escrita pelo dono em {venue_id}/
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('venues', 'venues', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy venues_select_owner on storage.objects
  for select to authenticated
  using (bucket_id = 'venues' and public.can_manage_venue_photos((storage.foldername(name))[1]));
create policy venues_insert_owner on storage.objects
  for insert to authenticated
  with check (bucket_id = 'venues' and public.can_manage_venue_photos((storage.foldername(name))[1]));
create policy venues_update_owner on storage.objects
  for update to authenticated
  using (bucket_id = 'venues' and public.can_manage_venue_photos((storage.foldername(name))[1]))
  with check (bucket_id = 'venues' and public.can_manage_venue_photos((storage.foldername(name))[1]));
create policy venues_delete_owner on storage.objects
  for delete to authenticated
  using (bucket_id = 'venues' and public.can_manage_venue_photos((storage.foldername(name))[1]));

-- Avisos: os resultados da moderação também vão por e-mail.
create or replace function public.vp_notify(p_profile uuid, p_type text, p_payload jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.notifications (profile_id, type, payload, email_status)
  select p.id, p_type, p_payload,
         case
           when p_type not in ('team_inclusion', 'team_join_request', 'team_captaincy_received',
                               'venue_approved', 'venue_rejected') then null
           when p.email_notifications and not p.banned then 'pending'
           else 'skipped'
         end
    from public.profiles p
   where p.id = p_profile;
end;
$$;

-- Helpers internos (prefixo vp_). execute revogado no fim do arquivo.
create or replace function public.vp_lock_venue(p_venue bigint)
returns public.venues language plpgsql security definer set search_path = public
as $$
declare v public.venues;
begin
  select * into v from public.venues where id = p_venue for update;
  if not found then raise exception 'VP_VENUE_NOT_FOUND'; end if;
  return v;
end;
$$;

create or replace function public.vp_require_venue_owner(p_venue bigint)
returns public.venues language plpgsql security definer set search_path = public
as $$
declare v public.venues;
begin
  perform public.vp_require_player();
  v := public.vp_lock_venue(p_venue);
  if v.owner_id <> auth.uid() then raise exception 'VP_NOT_VENUE_OWNER'; end if;
  return v;
end;
$$;

create or replace function public.vp_require_court_owner(p_court bigint)
returns public.courts language plpgsql security definer set search_path = public
as $$
declare c public.courts;
begin
  select * into c from public.courts where id = p_court;
  if not found then raise exception 'VP_VENUE_NOT_FOUND'; end if;
  perform public.vp_require_venue_owner(c.venue_id);
  return c;
end;
$$;

create or replace function public.vp_require_moderator(p_venue bigint)
returns public.venues language plpgsql security definer set search_path = public
as $$
declare v public.venues;
begin
  perform public.vp_require_player();
  v := public.vp_lock_venue(p_venue);
  if not public.can_moderate_region(v.region_id) then raise exception 'VP_FORBIDDEN'; end if;
  return v;
end;
$$;

create or replace function public.vp_venue_payload(v public.venues)
returns jsonb language sql immutable
as $$ select jsonb_build_object('venue_id', v.id, 'venue_name', v.name, 'venue_slug', v.slug) $$;

create or replace function public.vp_venue_audit(p_action text, v public.venues, p_extra jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.audit_log (actor_id, action, target_type, target_id, payload)
  values (auth.uid(), p_action, 'venue', v.id::text,
          jsonb_build_object('venue_name', v.name) || coalesce(p_extra, '{}'::jsonb));
end;
$$;

-- Faixas {grupo, início, fim} sem sobreposição no mesmo grupo e em múltiplos de 30 minutos.
create or replace function public.vp_check_ranges(p_list jsonb, p_group text, p_start text, p_end text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if jsonb_typeof(coalesce(p_list, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_list, '[]'::jsonb)) > 50 then
    raise exception 'VP_HOURS_INVALID';
  end if;
  begin
    if exists (
      with r as (
        select t.i, t.x ->> p_group as g, (t.x ->> p_start)::time as s, (t.x ->> p_end)::time as e
          from jsonb_array_elements(coalesce(p_list, '[]'::jsonb)) with ordinality as t (x, i)
      )
      select 1 from r
       where g is null or s is null or e is null or s >= e
          or not public.is_half_hour(s) or not public.is_half_hour(e)
          or (p_group = 'weekday' and g !~ '^[0-6]$')
      union all
      select 1 from r a join r b on a.g = b.g and a.i < b.i and a.s < b.e and b.s < a.e
    ) then
      raise exception 'VP_HOURS_INVALID';
    end if;
  exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
    raise exception 'VP_HOURS_INVALID';
  end;
end;
$$;

-- Locais
create or replace function public.create_venue(p_name text, p_region_id bigint)
returns table (id bigint, slug text)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  v_me public.profiles := public.vp_require_player();
  v_name text := btrim(p_name);
  v_base text;
  v_slug text;
  v_n int := 1;
  v public.venues;
begin
  if char_length(coalesce(v_name, '')) not between 3 and 60
     or not exists (select 1 from public.regions r where r.id = p_region_id and r.active) then
    raise exception 'VP_INVALID_VENUE';
  end if;
  v_base := public.slugify(v_name);
  if v_base = '' then v_base := 'local'; end if;
  v_slug := v_base;
  while exists (select 1 from public.venues x where x.slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := rtrim(left(v_base, 36), '-') || '-' || v_n;
  end loop;
  insert into public.venues (slug, name, owner_id, region_id) values (v_slug, v_name, v_me.id, p_region_id)
  returning * into v;
  perform public.vp_venue_audit('venue_create', v, null);
  return query select v.id, v.slug;
end;
$$;

create or replace function public.update_venue(
  p_venue bigint, p_name text, p_region_id bigint, p_cep text, p_street text, p_number text, p_complement text,
  p_neighborhood text, p_city text, p_state text, p_lat double precision, p_lng double precision,
  p_phone text, p_description text
) returns void language plpgsql security definer set search_path = public
as $$
declare
  v public.venues := public.vp_require_venue_owner(p_venue);
  v_name text := btrim(p_name);
begin
  if char_length(coalesce(v_name, '')) not between 3 and 60
     or not exists (select 1 from public.regions r where r.id = p_region_id and r.active)
     or (p_cep is not null and p_cep !~ '^[0-9]{8}$')
     or char_length(coalesce(p_street, '')) > 120
     or (p_number is not null and char_length(btrim(p_number)) not between 1 and 10)
     or char_length(coalesce(p_complement, '')) > 60
     or char_length(coalesce(p_neighborhood, '')) > 60
     or char_length(coalesce(p_city, '')) > 60
     or (p_state is not null and p_state !~ '^[A-Z]{2}$')
     or ((p_lat is null) <> (p_lng is null))
     or (p_lat is not null and (p_lat not between -90 and 90 or p_lng not between -180 and 180))
     or (p_phone is not null and p_phone !~ '^[1-9][1-9]([2-5][0-9]{7}|9[0-9]{8})$')
     or char_length(coalesce(p_description, '')) > 500 then
    raise exception 'VP_INVALID_VENUE';
  end if;
  if v.status in ('pending', 'approved', 'suspended')
     and (v.region_id, v.cep, v.street, v.number, v.neighborhood, v.city, v.state, v.lat, v.lng)
         is distinct from (p_region_id, p_cep, nullif(btrim(p_street), ''), nullif(btrim(p_number), ''),
                           nullif(btrim(p_neighborhood), ''), nullif(btrim(p_city), ''), p_state, p_lat, p_lng) then
    raise exception 'VP_VENUE_LOCKED';
  end if;
  update public.venues
     set name = v_name, region_id = p_region_id, cep = p_cep, street = nullif(btrim(p_street), ''),
         number = nullif(btrim(p_number), ''), complement = nullif(btrim(p_complement), ''),
         neighborhood = nullif(btrim(p_neighborhood), ''), city = nullif(btrim(p_city), ''), state = p_state,
         lat = p_lat, lng = p_lng, phone = p_phone, description = nullif(btrim(p_description), ''), updated_at = now()
   where id = v.id;
end;
$$;

create or replace function public.set_venue_pix(p_venue bigint, p_type text, p_key text)
returns void language plpgsql security definer set search_path = public
as $$
declare v public.venues := public.vp_require_venue_owner(p_venue);
begin
  if not public.valid_pix_key(p_type, p_key) then raise exception 'VP_PIX_INVALID'; end if;
  update public.venues set pix_key = p_key, pix_key_type = p_type, updated_at = now() where id = v.id;
end;
$$;

create or replace function public.venue_private(p_venue bigint)
returns table (pix_key text, pix_key_type text)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.venues v
                  where v.id = p_venue and (public.is_venue_staff(v.id) or public.can_moderate_region(v.region_id))) then
    raise exception 'VP_FORBIDDEN';
  end if;
  return query select v.pix_key, v.pix_key_type from public.venues v where v.id = p_venue;
end;
$$;

create or replace function public.add_venue_photo(p_venue bigint, p_url text, p_kind text)
returns bigint language plpgsql security definer set search_path = public
as $$
declare
  v public.venues := public.vp_require_venue_owner(p_venue);
  v_id bigint;
begin
  if p_kind is null or p_kind not in ('facade', 'other') or char_length(coalesce(p_url, '')) > 500
     or coalesce(p_url, '') !~ ('/storage/v1/object/public/venues/' || v.id || '/[^/?]+(\?v=[0-9]+)?$') then
    raise exception 'VP_INVALID_VENUE';
  end if;
  if v.status in ('pending', 'approved', 'suspended') and p_kind = 'facade' then raise exception 'VP_VENUE_LOCKED'; end if;
  if (select count(*) from public.venue_photos where venue_id = v.id) >= 8 then raise exception 'VP_PHOTO_LIMIT'; end if;
  insert into public.venue_photos (venue_id, url, kind, position)
  values (v.id, p_url, p_kind, coalesce((select max(position) + 1 from public.venue_photos where venue_id = v.id), 0))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.remove_venue_photo(p_photo bigint)
returns void language plpgsql security definer set search_path = public
as $$
declare
  ph public.venue_photos;
  v public.venues;
begin
  select * into ph from public.venue_photos where id = p_photo;
  if not found then raise exception 'VP_VENUE_NOT_FOUND'; end if;
  v := public.vp_require_venue_owner(ph.venue_id);
  if v.status in ('pending', 'approved', 'suspended') then
    if ph.kind = 'facade' then raise exception 'VP_VENUE_LOCKED'; end if;
    if (select count(*) from public.venue_photos where venue_id = v.id) <= 2 then raise exception 'VP_VENUE_INCOMPLETE'; end if;
  end if;
  delete from public.venue_photos where id = ph.id;
end;
$$;

-- Mesmos requisitos de venueMissing em assets/js/lib/venue.js. Mantenha os dois iguais.
create or replace function public.submit_venue(p_venue bigint)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v public.venues := public.vp_require_venue_owner(p_venue);
  v_photos int;
begin
  if v.status not in ('draft', 'rejected') then raise exception 'VP_VENUE_STATE'; end if;
  if v.cep is not null and v.number is not null and exists (
       select 1 from public.venues x
        where x.id <> v.id and x.cep = v.cep and x.number = v.number and x.status in ('pending', 'approved')) then
    raise exception 'VP_VENUE_DUPLICATE';
  end if;
  select count(*) into v_photos from public.venue_photos where venue_id = v.id;
  if v.cep is null or v.street is null or v.number is null or v.neighborhood is null or v.city is null
     or v.state is null or v.lat is null or v.lng is null or v.phone is null or v.pix_key is null
     or v_photos not between 2 and 8
     or not exists (select 1 from public.venue_photos where venue_id = v.id and kind = 'facade')
     or not exists (
       select 1 from public.courts c
        where c.venue_id = v.id and c.active
          and exists (select 1 from public.court_hours h where h.court_id = c.id)
          and exists (select 1 from public.court_prices pr where pr.court_id = c.id)) then
    raise exception 'VP_VENUE_INCOMPLETE';
  end if;
  update public.venues
     set status = 'pending', submitted_at = now(), review_note = null, reviewed_by = null, reviewed_at = null,
         updated_at = now()
   where id = v.id;
  perform public.vp_venue_audit('venue_submit', v, null);
end;
$$;

-- Mesma fórmula de haversineMeters em assets/js/lib/venue.js. Mantenha as duas iguais.
create or replace function public.venues_near(
  p_lat double precision, p_lng double precision, p_meters int default 100, p_exclude bigint default null
) returns table (id bigint, name text, street text, number text, neighborhood text, status text, meters int)
language plpgsql volatile security definer set search_path = public
as $$
#variable_conflict use_column
begin
  perform public.vp_require_player();
  if p_lat is null or p_lng is null then raise exception 'VP_INVALID_VENUE'; end if;
  return query
    select d.id, d.name, d.street, d.number, d.neighborhood, d.status, round(d.meters)::int
      from (
        select v.id, v.name, v.street, v.number, v.neighborhood, v.status,
               2 * 6371000 * asin(least(1, sqrt(
                 power(sin(radians(v.lat - p_lat) / 2), 2)
                 + cos(radians(p_lat)) * cos(radians(v.lat)) * power(sin(radians(v.lng - p_lng) / 2), 2)))) as meters
          from public.venues v
         where v.status in ('pending', 'approved') and v.lat is not null and v.id is distinct from p_exclude
      ) d
     where d.meters <= least(greatest(coalesce(p_meters, 100), 1), 1000)
     order by d.meters
     limit 10;
end;
$$;

create or replace function public.review_venue(p_venue bigint, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v public.venues := public.vp_require_moderator(p_venue);
  v_note text := nullif(btrim(p_note), '');
begin
  if p_approve is null then raise exception 'VP_INVALID_VENUE'; end if;
  if v.status <> 'pending' then raise exception 'VP_VENUE_STATE'; end if;
  if not p_approve and v_note is null then raise exception 'VP_NOTE_REQUIRED'; end if;
  if char_length(coalesce(v_note, '')) > 500 then raise exception 'VP_INVALID_VENUE'; end if;
  update public.venues
     set status = case when p_approve then 'approved' else 'rejected' end,
         review_note = v_note, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
   where id = v.id;
  perform public.vp_notify(v.owner_id, case when p_approve then 'venue_approved' else 'venue_rejected' end,
                           public.vp_venue_payload(v) || jsonb_build_object('note', v_note));
  perform public.vp_venue_audit(case when p_approve then 'venue_approve' else 'venue_reject' end, v, null);
end;
$$;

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
  perform public.vp_notify(v.owner_id, case when p_status = 'suspended' then 'venue_suspended' else 'venue_approved' end,
                           public.vp_venue_payload(v) || jsonb_build_object('note', v_note));
  perform public.vp_venue_audit(case when p_status = 'suspended' then 'venue_suspend' else 'venue_reactivate' end, v, null);
end;
$$;

-- Operadores
create or replace function public.add_venue_operator(p_venue bigint, p_username text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v public.venues := public.vp_require_venue_owner(p_venue);
  p public.profiles;
begin
  select * into p from public.profiles
   where username = lower(btrim(p_username)) and onboarding_done and not banned;
  if not found then raise exception 'VP_PLAYER_NOT_FOUND'; end if;
  if p.id = v.owner_id or exists (select 1 from public.venue_operators where venue_id = v.id and profile_id = p.id) then
    raise exception 'VP_OPERATOR_INVALID';
  end if;
  if (select count(*) from public.venue_operators where venue_id = v.id) >= 3 then raise exception 'VP_OPERATOR_LIMIT'; end if;
  insert into public.venue_operators (venue_id, profile_id, added_by) values (v.id, p.id, auth.uid());
  perform public.vp_notify(p.id, 'venue_operator_added', public.vp_venue_payload(v));
  perform public.vp_venue_audit('venue_operator_add', v, jsonb_build_object('player', p.username));
end;
$$;

create or replace function public.remove_venue_operator(p_venue bigint, p_profile uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare v public.venues;
begin
  perform public.vp_require_player();
  v := public.vp_lock_venue(p_venue);
  if v.owner_id <> auth.uid() and p_profile is distinct from auth.uid() then raise exception 'VP_NOT_VENUE_OWNER'; end if;
  delete from public.venue_operators where venue_id = v.id and profile_id = p_profile;
  perform public.vp_venue_audit('venue_operator_remove', v,
    jsonb_build_object('player', (select username from public.profiles where id = p_profile)));
end;
$$;

-- Quadras, agenda e preços
create or replace function public.save_court(p_venue bigint, p_court bigint, p_name text, p_modality text, p_active boolean)
returns bigint language plpgsql security definer set search_path = public
as $$
declare
  v public.venues := public.vp_require_venue_owner(p_venue);
  v_name text := btrim(p_name);
  v_id bigint;
begin
  if char_length(coalesce(v_name, '')) not between 2 and 30 or p_modality is null or p_modality not in ('campo', 'society', 'futsal') then
    raise exception 'VP_INVALID_VENUE';
  end if;
  if p_court is null then
    insert into public.courts (venue_id, name, modality, active) values (v.id, v_name, p_modality, coalesce(p_active, true))
    returning id into v_id;
  else
    update public.courts set name = v_name, modality = p_modality, active = coalesce(p_active, true)
     where id = p_court and venue_id = v.id
    returning id into v_id;
    if v_id is null then raise exception 'VP_VENUE_NOT_FOUND'; end if;
  end if;
  perform public.vp_venue_audit('court_update', v, jsonb_build_object('court_name', v_name, 'part', 'court'));
  return v_id;
end;
$$;

create or replace function public.set_court_hours(p_court bigint, p_hours jsonb)
returns void language plpgsql security definer set search_path = public
as $$
declare c public.courts := public.vp_require_court_owner(p_court);
begin
  perform public.vp_check_ranges(p_hours, 'weekday', 'opens', 'closes');
  delete from public.court_hours where court_id = c.id;
  insert into public.court_hours (court_id, weekday, opens, closes)
  select c.id, (x ->> 'weekday')::smallint, (x ->> 'opens')::time, (x ->> 'closes')::time
    from jsonb_array_elements(coalesce(p_hours, '[]'::jsonb)) x;
  perform public.vp_venue_audit('court_update', (select v from public.venues v where v.id = c.venue_id),
                                jsonb_build_object('court_name', c.name, 'part', 'hours'));
end;
$$;

create or replace function public.set_court_peaks(p_court bigint, p_peaks jsonb)
returns void language plpgsql security definer set search_path = public
as $$
declare c public.courts := public.vp_require_court_owner(p_court);
begin
  perform public.vp_check_ranges(p_peaks, 'weekday', 'starts', 'ends');
  delete from public.court_peaks where court_id = c.id;
  insert into public.court_peaks (court_id, weekday, starts, ends)
  select c.id, (x ->> 'weekday')::smallint, (x ->> 'starts')::time, (x ->> 'ends')::time
    from jsonb_array_elements(coalesce(p_peaks, '[]'::jsonb)) x;
  perform public.vp_venue_audit('court_update', (select v from public.venues v where v.id = c.venue_id),
                                jsonb_build_object('court_name', c.name, 'part', 'peaks'));
end;
$$;

create or replace function public.set_court_prices(p_court bigint, p_prices jsonb)
returns void language plpgsql security definer set search_path = public
as $$
declare c public.courts := public.vp_require_court_owner(p_court);
begin
  if jsonb_typeof(coalesce(p_prices, 'null'::jsonb)) <> 'array' or jsonb_array_length(p_prices) not between 1 and 3 then
    raise exception 'VP_PRICE_INVALID';
  end if;
  begin
    if exists (
      select 1 from jsonb_array_elements(p_prices) x
       where (x ->> 'minutes')::int not in (60, 90, 120)
          or (x ->> 'price_cents')::int not between 500 and 5000 or (x ->> 'price_cents')::int % 500 <> 0
          or (x ->> 'peak_price_cents')::int not between 500 and 5000 or (x ->> 'peak_price_cents')::int % 500 <> 0
          or x ->> 'minutes' is null or x ->> 'price_cents' is null or x ->> 'peak_price_cents' is null)
       or (select count(distinct x ->> 'minutes') from jsonb_array_elements(p_prices) x) <> jsonb_array_length(p_prices) then
      raise exception 'VP_PRICE_INVALID';
    end if;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'VP_PRICE_INVALID';
  end;
  delete from public.court_prices where court_id = c.id;
  insert into public.court_prices (court_id, minutes, price_cents, peak_price_cents)
  select c.id, (x ->> 'minutes')::smallint, (x ->> 'price_cents')::int, (x ->> 'peak_price_cents')::int
    from jsonb_array_elements(p_prices) x;
  perform public.vp_venue_audit('court_update', (select v from public.venues v where v.id = c.venue_id),
                                jsonb_build_object('court_name', c.name, 'part', 'prices'));
end;
$$;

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
  return v_id;
end;
$$;

create or replace function public.remove_court_extra_window(p_id bigint)
returns void language plpgsql security definer set search_path = public
as $$
declare v_court bigint;
begin
  select court_id into v_court from public.court_extra_windows where id = p_id;
  if v_court is null then raise exception 'VP_VENUE_NOT_FOUND'; end if;
  perform public.vp_require_court_owner(v_court);
  delete from public.court_extra_windows where id = p_id;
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
  return v_id;
end;
$$;

create or replace function public.remove_court_block(p_id bigint)
returns void language plpgsql security definer set search_path = public
as $$
declare v_court bigint;
begin
  select court_id into v_court from public.court_blocks where id = p_id;
  if v_court is null then raise exception 'VP_VENUE_NOT_FOUND'; end if;
  perform public.vp_require_court_owner(v_court);
  delete from public.court_blocks where id = p_id;
end;
$$;

-- Intervalos ocupados sem identificar quem ocupa. A Fase 3B acrescenta as reservas.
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
    select b.starts_at, b.ends_at from public.court_blocks b
     where b.court_id = p_court and b.starts_at < p_to and p_from < b.ends_at
     order by b.starts_at;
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
