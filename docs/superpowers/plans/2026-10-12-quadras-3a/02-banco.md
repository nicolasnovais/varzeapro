# Fase 3A · Parte 2: banco e API (Tarefas 3 e 4)

Leia antes `00-overview.md` (Global Constraints e Esclarecimentos).

---

### Task 3: Migração `0007_venues.sql` e teste SQL `007`

**Files:**
- Create: `supabase/migrations/0007_venues.sql`
- Create: `supabase/tests/007_venues_test.sql`
- Modify: `supabase/tests/cleanup.sql` (duas linhas antes do `delete from auth.users`)

**Interfaces:**
- Consumes (já no banco):
  - de `0002`: `has_role(role, region)`, `is_master()`, `current_user_banned()`, `regions`, `audit_log`, `platform_roles`;
  - de `0003`: `slugify(text)`, `vp_require_player()`, `notifications`, `vp_notify` (redefinida aqui).
- Produces (RPC chamadas pela Tarefa 4; parâmetros exatamente com estes nomes):
  - `create_venue(p_name text, p_region_id bigint)` devolve `table (id bigint, slug text)`.
  - `update_venue(p_venue bigint, p_name text, p_region_id bigint, p_cep text, p_street text, p_number text, p_complement text, p_neighborhood text, p_city text, p_state text, p_lat double precision, p_lng double precision, p_phone text, p_description text)`.
  - `set_venue_pix(p_venue bigint, p_type text, p_key text)` e `venue_private(p_venue bigint)`, que devolve `table (pix_key text, pix_key_type text)`.
  - `add_venue_photo(p_venue bigint, p_url text, p_kind text)` devolve `bigint`. `remove_venue_photo(p_photo bigint)`.
  - `submit_venue(p_venue bigint)`.
  - `venues_near(p_lat double precision, p_lng double precision, p_meters int default 100, p_exclude bigint default null)` devolve `table (id bigint, name text, street text, number text, neighborhood text, status text, meters int)`.
  - `review_venue(p_venue bigint, p_approve boolean, p_note text)` e `set_venue_status(p_venue bigint, p_status text, p_note text)`.
  - `add_venue_operator(p_venue bigint, p_username text)` e `remove_venue_operator(p_venue bigint, p_profile uuid)`.
  - `save_court(p_venue bigint, p_court bigint, p_name text, p_modality text, p_active boolean)` devolve `bigint`.
  - `set_court_hours(p_court bigint, p_hours jsonb)`, com itens `{weekday, opens, closes}`.
  - `set_court_peaks(p_court bigint, p_peaks jsonb)`, com itens `{weekday, starts, ends}`.
  - `set_court_prices(p_court bigint, p_prices jsonb)`, com itens `{minutes, price_cents, peak_price_cents}`.
  - `add_court_extra_window(p_court bigint, p_day date, p_starts time, p_ends time)` devolve `bigint`. `remove_court_extra_window(p_id bigint)`.
  - `add_court_block(p_court bigint, p_starts timestamptz, p_ends timestamptz, p_reason text)` devolve `bigint`. `remove_court_block(p_id bigint)`.
  - `court_busy(p_court bigint, p_from timestamptz, p_to timestamptz)` devolve `table (starts_at timestamptz, ends_at timestamptz)`.
- Erros novos:
  - de local: `VP_INVALID_VENUE`, `VP_VENUE_NOT_FOUND`, `VP_NOT_VENUE_OWNER`, `VP_VENUE_LOCKED`, `VP_VENUE_STATE`, `VP_VENUE_INCOMPLETE`, `VP_VENUE_DUPLICATE`, `VP_PHOTO_LIMIT`, `VP_PIX_INVALID`, `VP_NOTE_REQUIRED`;
  - de operador: `VP_OPERATOR_LIMIT`, `VP_OPERATOR_INVALID`;
  - de agenda e preço: `VP_HOURS_INVALID`, `VP_PRICE_INVALID`.
  - Também reaproveita `VP_FORBIDDEN`, `VP_PLAYER_NOT_FOUND` e `VP_ONBOARDING_INCOMPLETE`.
- Tipos de aviso:
  - `venue_approved` e `venue_rejected`, que geram e-mail;
  - `venue_suspended` e `venue_operator_added`, só no sino.
- Ações de auditoria (`target_type = 'venue'`, `payload.venue_name`): `venue_create`, `venue_submit`, `venue_approve`, `venue_reject`, `venue_suspend`, `venue_reactivate`, `venue_operator_add`, `venue_operator_remove` e `court_update`.

- [ ] **Step 1: Escrever a migração**

`supabase/migrations/0007_venues.sql`:

```sql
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
as $$ select public.has_role('master') or public.has_role('moderator', p_region) $$;

create or replace function public.is_venue_owner(p_venue bigint)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.venues where id = p_venue and owner_id = auth.uid()) $$;

create or replace function public.is_venue_staff(p_venue bigint)
returns boolean language sql stable security definer set search_path = public
as $$
  select public.is_venue_owner(p_venue)
      or exists (select 1 from public.venue_operators where venue_id = p_venue and profile_id = auth.uid())
$$;

create or replace function public.can_see_venue(p_venue bigint)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.venues v
     where v.id = p_venue
       and (v.status = 'approved' or v.owner_id = auth.uid() or public.can_moderate_region(v.region_id)
            or exists (select 1 from public.venue_operators o where o.venue_id = v.id and o.profile_id = auth.uid())))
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
  if p_kind not in ('facade', 'other') or char_length(coalesce(p_url, '')) > 500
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
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  perform public.vp_require_player();
  if p_lat is null or p_lng is null then raise exception 'VP_INVALID_VENUE'; end if;
  return query
    select d.id, d.name, d.street, d.number, d.neighborhood, d.status, round(d.meters)::int
      from (
        select v.id, v.name, v.street, v.number, v.neighborhood, v.status,
               2 * 6371000 * asin(sqrt(
                 power(sin(radians(v.lat - p_lat) / 2), 2)
                 + cos(radians(p_lat)) * cos(radians(v.lat)) * power(sin(radians(v.lng - p_lng) / 2), 2))) as meters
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
  if not ((v.status = 'approved' and p_status = 'suspended') or (v.status = 'suspended' and p_status = 'approved')) then
    raise exception 'VP_VENUE_STATE';
  end if;
  if p_status = 'suspended' and v_note is null then raise exception 'VP_NOTE_REQUIRED'; end if;
  if char_length(coalesce(v_note, '')) > 500 then raise exception 'VP_INVALID_VENUE'; end if;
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
  if char_length(coalesce(v_name, '')) not between 2 and 30 or p_modality not in ('campo', 'society', 'futsal') then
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
```

- [ ] **Step 2: Escrever o teste SQL**

`supabase/tests/007_venues_test.sql`:

```sql
-- VarzeaPro · Testes de locais e quadras (0007). Rode no SQL Editor depois de 0007.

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

create function vp_test.uid(p_n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-a000-0000000007' || lpad(p_n::text, 2, '0'))::uuid
$$;

-- Lê ids como admin, ignorando RLS.
create function vp_test.venue(p_name text) returns bigint language sql stable security definer as $$
  select id from public.venues where name = p_name
$$;

create function vp_test.court(p_venue text) returns bigint language sql stable security definer as $$
  select c.id from public.courts c join public.venues v on v.id = c.venue_id where v.name = p_venue order by c.id limit 1
$$;

create function vp_test.region(p_slug text) returns bigint language sql stable security definer as $$
  select id from public.regions where slug = p_slug
$$;

create function vp_test.photo_url(p_venue text, p_file text) returns text language sql stable security definer as $$
  select 'https://exemplo.supabase.co/storage/v1/object/public/venues/' || vp_test.venue(p_venue) || '/' || p_file
$$;

grant usage on schema vp_test to authenticated;
grant execute on all functions in schema vp_test to authenticated;

-- 1 = dono A, 2 = moderador de Guarulhos, 3 = jogador B, 4 = moderador de outra região,
-- 5 = sem onboarding, 6 = jogador C
insert into public.regions (name, state, slug) values ('VPT Outra', 'SP', 'vpt-outra-sp');

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', vp_test.uid(i), 'authenticated', 'authenticated',
       'v' || i || '@teste.varzeapro', jsonb_build_object('full_name', 'Local ' || i, 'accepted_terms', 'true'),
       '{}', now(), now(), now()
  from generate_series(1, 6) i;

update public.profiles
   set username = 'vpt_v' || right(id::text, 1), nickname = 'V' || right(id::text, 1), birth_date = '1990-01-01',
       position = 'MEI', foot = 'D', avatar_url = 'https://exemplo/x.webp', onboarding_done = true
 where id::text like '00000000-0000-4000-a000-0000000007%' and id <> vp_test.uid(5);

insert into public.platform_roles (profile_id, role, region_id)
values (vp_test.uid(2), 'moderator', vp_test.region('guarulhos-sp')),
       (vp_test.uid(4), 'moderator', vp_test.region('vpt-outra-sp'));

-- Criação
select vp_test.as_user(vp_test.uid(5));
select vp_test.expect_error($q$select * from public.create_venue('VPT Sem Carta', vp_test.region('guarulhos-sp'))$q$,
  'VP_ONBOARDING_INCOMPLETE', 'L1 sem onboarding não cria');

select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error($q$select * from public.create_venue('ab', vp_test.region('guarulhos-sp'))$q$,
  'VP_INVALID_VENUE', 'L2 nome curto');
select vp_test.expect_rows($q$select * from public.create_venue('VPT Arena Teste', vp_test.region('guarulhos-sp'))$q$,
  1, 'L3 cria rascunho');

-- Dados, Pix e fotos
select vp_test.expect_error(format($q$select public.update_venue(p_venue => %s, p_name => 'VPT Arena Teste',
  p_region_id => vp_test.region('guarulhos-sp'), p_cep => '07090010', p_street => 'Rua Teste', p_number => '100',
  p_complement => null, p_neighborhood => 'Centro', p_city => 'Guarulhos', p_state => 'SP', p_lat => -23.4543,
  p_lng => -46.5333, p_phone => '123', p_description => null)$q$, vp_test.venue('VPT Arena Teste')),
  'VP_INVALID_VENUE', 'L4 telefone inválido');
select public.update_venue(p_venue => vp_test.venue('VPT Arena Teste'), p_name => 'VPT Arena Teste',
  p_region_id => vp_test.region('guarulhos-sp'), p_cep => '07090010', p_street => 'Rua Teste', p_number => '100',
  p_complement => null, p_neighborhood => 'Centro', p_city => 'Guarulhos', p_state => 'SP', p_lat => -23.4543,
  p_lng => -46.5333, p_phone => '11912345678', p_description => 'Society coberto');
select vp_test.expect_error(format($q$select public.set_venue_pix(%s, 'cpf', '123')$q$, vp_test.venue('VPT Arena Teste')),
  'VP_PIX_INVALID', 'L5 Pix inválido');
select public.set_venue_pix(vp_test.venue('VPT Arena Teste'), 'cpf', '52998224725');
select vp_test.expect_error($q$select public.submit_venue(vp_test.venue('VPT Arena Teste'))$q$,
  'VP_VENUE_INCOMPLETE', 'L6 envio sem fotos e quadra');
select vp_test.expect_error(format($q$select public.add_venue_photo(%s, 'https://outro.site/x.webp', 'facade')$q$,
  vp_test.venue('VPT Arena Teste')), 'VP_INVALID_VENUE', 'L7 foto fora do bucket');
select public.add_venue_photo(vp_test.venue('VPT Arena Teste'), vp_test.photo_url('VPT Arena Teste', 'f.webp'), 'facade');
select public.add_venue_photo(vp_test.venue('VPT Arena Teste'), vp_test.photo_url('VPT Arena Teste', 'p' || i || '.webp'), 'other')
  from generate_series(1, 7) i;
select vp_test.expect_error($q$select public.add_venue_photo(vp_test.venue('VPT Arena Teste'),
  vp_test.photo_url('VPT Arena Teste', 'x.webp'), 'other')$q$, 'VP_PHOTO_LIMIT', 'L8 nona foto');

-- Quadra, horários e preços
select public.save_court(vp_test.venue('VPT Arena Teste'), null, 'Campo 1', 'society', true);
select vp_test.expect_error($q$select public.set_court_hours(vp_test.court('VPT Arena Teste'),
  '[{"weekday":3,"opens":"18:00","closes":"22:00"},{"weekday":3,"opens":"21:00","closes":"23:00"}]')$q$,
  'VP_HOURS_INVALID', 'L9 faixas sobrepostas');
select vp_test.expect_error($q$select public.set_court_hours(vp_test.court('VPT Arena Teste'),
  '[{"weekday":3,"opens":"18:15","closes":"22:00"}]')$q$, 'VP_HOURS_INVALID', 'L10 fora de 30 em 30');
select vp_test.expect_error($q$select public.set_court_hours(vp_test.court('VPT Arena Teste'),
  '[{"weekday":7,"opens":"18:00","closes":"22:00"}]')$q$, 'VP_HOURS_INVALID', 'L11 dia da semana inválido');
select vp_test.expect_error($q$select public.set_court_hours(vp_test.court('VPT Arena Teste'),
  '[{"weekday":3,"opens":"xx","closes":"22:00"}]')$q$, 'VP_HOURS_INVALID', 'L12 horário ilegível');
select public.set_court_hours(vp_test.court('VPT Arena Teste'),
  '[{"weekday":3,"opens":"18:00","closes":"22:00"},{"weekday":6,"opens":"08:00","closes":"24:00"}]');
select public.set_court_peaks(vp_test.court('VPT Arena Teste'), '[{"weekday":3,"starts":"19:00","ends":"22:00"}]');
select vp_test.expect_error($q$select public.set_court_prices(vp_test.court('VPT Arena Teste'),
  '[{"minutes":60,"price_cents":1250,"peak_price_cents":1500}]')$q$, 'VP_PRICE_INVALID', 'L13 preço fora da lista');
select vp_test.expect_error($q$select public.set_court_prices(vp_test.court('VPT Arena Teste'),
  '[{"minutes":45,"price_cents":1000,"peak_price_cents":1500}]')$q$, 'VP_PRICE_INVALID', 'L14 duração fora da lista');
select vp_test.expect_error($q$select public.set_court_prices(vp_test.court('VPT Arena Teste'), '[]')$q$,
  'VP_PRICE_INVALID', 'L15 sem preço');
select vp_test.expect_error($q$select public.set_court_prices(vp_test.court('VPT Arena Teste'),
  '[{"minutes":60,"price_cents":5500,"peak_price_cents":1500}]')$q$, 'VP_PRICE_INVALID', 'L16 acima de R$ 50');
select public.set_court_prices(vp_test.court('VPT Arena Teste'),
  '[{"minutes":60,"price_cents":1000,"peak_price_cents":1500},{"minutes":120,"price_cents":2000,"peak_price_cents":2500}]');

-- Outro jogador não mexe nem vê o rascunho
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.save_court(vp_test.venue('VPT Arena Teste'), null, 'Campo X', 'society', true)$q$,
  'VP_NOT_VENUE_OWNER', 'L17 estranho não cria quadra');
select vp_test.expect_rows($q$select 1 from public.venues where name = 'VPT Arena Teste'$q$, 0, 'L18 rascunho invisível');
select vp_test.expect_error($q$select * from public.venue_private(vp_test.venue('VPT Arena Teste'))$q$,
  'VP_FORBIDDEN', 'L19 estranho não vê o Pix');

-- Envio e duplicidade
select vp_test.as_user(vp_test.uid(1));
select public.submit_venue(vp_test.venue('VPT Arena Teste'));
select vp_test.expect_error($q$select public.submit_venue(vp_test.venue('VPT Arena Teste'))$q$,
  'VP_VENUE_STATE', 'L20 reenviar pendente');
select vp_test.expect_error($q$select public.update_venue(p_venue => vp_test.venue('VPT Arena Teste'),
  p_name => 'VPT Arena Teste', p_region_id => vp_test.region('guarulhos-sp'), p_cep => '07090010',
  p_street => 'Rua Teste', p_number => '200', p_complement => null, p_neighborhood => 'Centro', p_city => 'Guarulhos',
  p_state => 'SP', p_lat => -23.4543, p_lng => -46.5333, p_phone => '11912345678', p_description => null)$q$,
  'VP_VENUE_LOCKED', 'L21 endereço travado após envio');
select vp_test.expect_rows($q$select public.update_venue(p_venue => vp_test.venue('VPT Arena Teste'),
  p_name => 'VPT Arena Teste Nova', p_region_id => vp_test.region('guarulhos-sp'), p_cep => '07090010',
  p_street => 'Rua Teste', p_number => '100', p_complement => null, p_neighborhood => 'Centro', p_city => 'Guarulhos',
  p_state => 'SP', p_lat => -23.4543, p_lng => -46.5333, p_phone => '11912345678', p_description => null)$q$,
  1, 'L22 nome continua editável');
select public.update_venue(p_venue => vp_test.venue('VPT Arena Teste Nova'), p_name => 'VPT Arena Teste',
  p_region_id => vp_test.region('guarulhos-sp'), p_cep => '07090010', p_street => 'Rua Teste', p_number => '100',
  p_complement => null, p_neighborhood => 'Centro', p_city => 'Guarulhos', p_state => 'SP', p_lat => -23.4543,
  p_lng => -46.5333, p_phone => '11912345678', p_description => 'Society coberto');

select vp_test.as_user(vp_test.uid(3));
select * from public.create_venue('VPT Copia', vp_test.region('guarulhos-sp'));
select public.update_venue(p_venue => vp_test.venue('VPT Copia'), p_name => 'VPT Copia',
  p_region_id => vp_test.region('guarulhos-sp'), p_cep => '07090010', p_street => 'Rua Teste', p_number => '100',
  p_complement => null, p_neighborhood => 'Centro', p_city => 'Guarulhos', p_state => 'SP', p_lat => -23.4544,
  p_lng => -46.5333, p_phone => '11912345678', p_description => null);
select vp_test.expect_error($q$select public.submit_venue(vp_test.venue('VPT Copia'))$q$,
  'VP_VENUE_DUPLICATE', 'L23 mesmo CEP e número');
select vp_test.expect_rows($q$select * from public.venues_near(-23.4535, -46.5333)$q$, 1, 'L24 pendente a ~90 m aparece');
select vp_test.expect_rows($q$select * from public.venues_near(-23.4513, -46.5333)$q$, 0, 'L25 a ~330 m não aparece');
select vp_test.expect_rows($q$select * from public.venues_near(-23.4543, -46.5333, 100, vp_test.venue('VPT Arena Teste'))$q$,
  0, 'L26 exclui o próprio local');

-- Moderação
select vp_test.expect_error($q$select public.review_venue(vp_test.venue('VPT Arena Teste'), true, null)$q$,
  'VP_FORBIDDEN', 'L27 jogador não modera');
select vp_test.as_user(vp_test.uid(4));
select vp_test.expect_error($q$select public.review_venue(vp_test.venue('VPT Arena Teste'), true, null)$q$,
  'VP_FORBIDDEN', 'L28 moderador de outra região');
select vp_test.as_user(vp_test.uid(2));
select vp_test.expect_rows($q$select 1 from public.venues where status = 'pending' and name = 'VPT Arena Teste'$q$,
  1, 'L29 moderador da região vê pendente');
select vp_test.expect_error($q$select public.review_venue(vp_test.venue('VPT Arena Teste'), false, '  ')$q$,
  'VP_NOTE_REQUIRED', 'L30 recusa sem motivo');
select public.review_venue(vp_test.venue('VPT Arena Teste'), true, null);
select vp_test.expect_error($q$select public.review_venue(vp_test.venue('VPT Arena Teste'), true, null)$q$,
  'VP_VENUE_STATE', 'L31 revisar de novo');

select vp_test.as_admin();
do $$ begin
  if (select status from public.venues where name = 'VPT Arena Teste') <> 'approved' then raise exception 'FAIL L32 aprovado'; end if;
  if (select email_status from public.notifications where profile_id = vp_test.uid(1) and type = 'venue_approved') <> 'pending' then
    raise exception 'FAIL L33 aviso de aprovação com e-mail';
  end if;
  if not exists (select 1 from public.audit_log where action = 'venue_approve' and target_id = vp_test.venue('VPT Arena Teste')::text) then
    raise exception 'FAIL L34 auditoria da aprovação';
  end if;
end $$;

-- Aprovado: todos veem local e quadra, mas não a chave Pix
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_rows($q$select 1 from public.venues where name = 'VPT Arena Teste'$q$, 1, 'L35 aprovado visível');
select vp_test.expect_rows($q$select 1 from public.court_prices where court_id = vp_test.court('VPT Arena Teste')$q$, 2, 'L36 preços visíveis');
select vp_test.expect_error($q$select pix_key from public.venues where name = 'VPT Arena Teste'$q$,
  'permission denied', 'L37 coluna Pix fechada');

-- Operadores
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error($q$select public.add_venue_operator(vp_test.venue('VPT Arena Teste'), 'vpt_v1')$q$,
  'VP_OPERATOR_INVALID', 'L38 dono não vira operador');
select vp_test.expect_error($q$select public.add_venue_operator(vp_test.venue('VPT Arena Teste'), 'vpt_v5')$q$,
  'VP_PLAYER_NOT_FOUND', 'L39 sem onboarding não é operador');
select public.add_venue_operator(vp_test.venue('VPT Arena Teste'), u) from unnest(array['vpt_v3', 'vpt_v2', 'vpt_v4']) u;
select vp_test.expect_error($q$select public.add_venue_operator(vp_test.venue('VPT Arena Teste'), 'vpt_v6')$q$,
  'VP_OPERATOR_LIMIT', 'L40 quarto operador');
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_rows($q$select * from public.venue_private(vp_test.venue('VPT Arena Teste'))$q$, 1, 'L41 operador vê o Pix');
select public.remove_venue_operator(vp_test.venue('VPT Arena Teste'), vp_test.uid(3));
select vp_test.expect_error($q$select * from public.venue_private(vp_test.venue('VPT Arena Teste'))$q$,
  'VP_FORBIDDEN', 'L42 ex-operador perde o Pix');

-- Bloqueio e intervalos ocupados
select vp_test.as_user(vp_test.uid(1));
select public.add_court_block(vp_test.court('VPT Arena Teste'), now() + interval '1 day', now() + interval '1 day 2 hours', 'Manutenção');
select vp_test.expect_error($q$select public.add_court_block(vp_test.court('VPT Arena Teste'), now() - interval '2 hours',
  now() - interval '1 hour', null)$q$, 'VP_HOURS_INVALID', 'L43 bloqueio no passado');
select vp_test.as_user(vp_test.uid(6));
select vp_test.expect_rows($q$select * from public.court_busy(vp_test.court('VPT Arena Teste'), now(), now() + interval '7 days')$q$,
  1, 'L44 ocupado visível sem dono');
do $$ begin
  if public.can_manage_venue_photos(vp_test.venue('VPT Arena Teste')::text) then raise exception 'FAIL L45 estranho sobe foto'; end if;
end $$;
select vp_test.as_user(vp_test.uid(1));
do $$ begin
  if not public.can_manage_venue_photos(vp_test.venue('VPT Arena Teste')::text) then raise exception 'FAIL L46 dono sobe foto'; end if;
end $$;
select vp_test.expect_error($q$select public.remove_venue_photo((select id from public.venue_photos
  where venue_id = vp_test.venue('VPT Arena Teste') and kind = 'facade'))$q$, 'VP_VENUE_LOCKED', 'L47 fachada travada');

-- Suspensão
select vp_test.as_user(vp_test.uid(2));
select vp_test.expect_error($q$select public.set_venue_status(vp_test.venue('VPT Arena Teste'), 'suspended', null)$q$,
  'VP_NOTE_REQUIRED', 'L48 suspender sem motivo');
select public.set_venue_status(vp_test.venue('VPT Arena Teste'), 'suspended', 'Denúncia em análise');
select vp_test.as_user(vp_test.uid(6));
select vp_test.expect_rows($q$select 1 from public.venues where name = 'VPT Arena Teste'$q$, 0, 'L49 suspenso some da busca');

-- Limpeza
select vp_test.as_admin();
delete from public.venues where name like 'VPT %';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-0000000007%';
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000007%';
delete from public.regions where slug = 'vpt-outra-sp';
drop schema vp_test cascade;

select 'OK: 007_venues_test passou' as resultado;
```

Notas sobre o teste:
- **L22:** `expect_rows` conta 1 linha porque um `select` de uma função `void` devolve uma linha.
- **L24 e L25:** `venues_near` só acha a 'VPT Arena Teste', porque a 'VPT Copia' continua `draft`.

- [ ] **Step 3: Atualizar a limpeza**

Em `supabase/tests/cleanup.sql`, logo depois de `delete from public.teams where name like 'VPT %';`:

```sql
delete from public.venues where name like 'VPT %';
delete from public.regions where slug like 'vpt-%';
```

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0007_venues.sql supabase/tests/007_venues_test.sql supabase/tests/cleanup.sql
git commit -m "feat: add venues, courts, schedule and moderation schema

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Pode ir para a `main` (é só SQL).

- [ ] **Step 5: PONTO DE PARADA: o usuário aplica a migração**

Copie para a área de transferência e peça ao usuário para colar e rodar no SQL Editor do Supabase (projeto `aizyaoygqafvdyzdmobo`), um de cada vez, confirmando depois de cada um:

```powershell
Get-Content -Raw -Encoding UTF8 supabase/migrations/0007_venues.sql | Set-Clipboard
```

Expected: "Success. No rows returned".

```powershell
Get-Content -Raw -Encoding UTF8 supabase/tests/007_venues_test.sql | Set-Clipboard
```

Expected: a última linha mostra `OK: 007_venues_test passou`. Se aparecer `FAIL ...` ou outro erro, rode `supabase/tests/cleanup.sql`, corrija a causa (migração ou teste, com novo commit) e repita. Se a correção for na migração já aplicada, escreva o ajuste como `create or replace` num bloco que o usuário roda por cima, sem recriar tabelas.

Confira também, sem login, com a anon key de `assets/js/core/config.js` (headers `apikey` e `Authorization: Bearer`): `GET https://aizyaoygqafvdyzdmobo.supabase.co/rest/v1/venues?select=id&limit=1` responde 200 com `[]` ou `42501`. Já `PGRST205` significa que a tabela não existe.

Só siga para a Tarefa 4 depois de o usuário confirmar os dois.

---

### Task 4: API, mensagens de erro, avisos e ViaCEP

**Files:**
- Modify: `assets/js/core/api.js` (acrescentar a seção "Locais e quadras" no fim)
- Modify: `assets/js/core/errors.js` (mensagens e um índice único)
- Modify: `assets/js/lib/notifications.js` (quatro tipos de aviso)
- Create: `assets/js/lib/viacep.js`
- Test: `tests/errors.test.js`, `tests/notifications.test.js`, `tests/viacep.test.js` (novo)

**Interfaces:**
- Consumes: RPCs da Tarefa 3; `venueHref`, `venueManageHref` (Tarefa 1); `processAvatar` de `lib/image.js`.
- Produces (`core/api.js`):
  - Leitura de locais:
    - `listVenues({ regionId, modality, search, limit = 30, offset = 0 })` devolve os locais aprovados com `courts(id,name,modality,active)` e a primeira foto;
    - `getVenueBySlug(slug)` e `getVenueById(id)` devolvem `venue` com `photos`, `courts` (cada uma com `hours`, `peaks`, `prices`, `extras`) e `operators`;
    - `getMyVenues()`;
    - `getVenuePrivate(id)` devolve `{ pix_key, pix_key_type }` ou `null`;
    - `getPendingVenues()` traz os locais `pending` visíveis à moderação, com `photos`.
  - Escrita de local:
    - `createVenue(name, regionId)` devolve `{ id, slug }`;
    - `updateVenue(id, values)` e `setVenuePix(id, type, key)`;
    - `uploadVenuePhoto(id, blob, kind)` devolve `{ id, url }`, e `removeVenuePhoto(photo)` recebe `{ id, url }`;
    - `submitVenue(id)` e `venuesNear(lat, lng, excludeId)`.
  - Moderação: `reviewVenue(id, approve, note)` e `setVenueStatus(id, status, note)`.
  - Operadores: `addVenueOperator(id, username)` e `removeVenueOperator(id, profileId)`.
  - Quadras e agenda: `saveCourt(venueId, court)` devolve o `id`; `setCourtHours(courtId, list)`, `setCourtPeaks(courtId, list)` e `setCourtPrices(courtId, list)`.
  - Exceções e bloqueios: `addCourtExtra(courtId, { day, starts, ends })`, `removeCourtExtra(id)`, `addCourtBlock(courtId, { startsAt, endsAt, reason })`, `removeCourtBlock(id)`.
  - Ocupação: `getCourtBusy(courtId, fromIso, toIso)`.
  - `updateVenue(id, values)` recebe `values` com as chaves `name`, `region_id`, `cep`, `street`, `number`, `complement`, `neighborhood`, `city`, `state`, `lat`, `lng`, `phone` e `description`.
- Produces (`lib/viacep.js`): `parseViaCep(json): { street, neighborhood, city, state } | null` e `lookupCep(cep, fetchFn = fetch)` com timeout de 5 s.

- [ ] **Step 1: Testes que falham**

`tests/viacep.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseViaCep, lookupCep } from '../assets/js/lib/viacep.js';

test('parseViaCep pega rua, bairro, cidade e UF', () => {
  assert.deepEqual(parseViaCep({ cep: '07090-010', logradouro: 'Rua X', bairro: 'Centro', localidade: 'Guarulhos', uf: 'SP' }),
    { street: 'Rua X', neighborhood: 'Centro', city: 'Guarulhos', state: 'SP' });
  assert.equal(parseViaCep({ erro: true }), null);
  assert.equal(parseViaCep(null), null);
});

test('lookupCep consulta o ViaCEP e devolve null para CEP inválido ou falha', async () => {
  const calls = [];
  const ok = async (url) => {
    calls.push(url);
    return { ok: true, json: async () => ({ logradouro: 'Rua X', bairro: 'Centro', localidade: 'Guarulhos', uf: 'SP' }) };
  };
  assert.deepEqual(await lookupCep('07090-010', ok), { street: 'Rua X', neighborhood: 'Centro', city: 'Guarulhos', state: 'SP' });
  assert.equal(calls[0], 'https://viacep.com.br/ws/07090010/json/');
  assert.equal(await lookupCep('123', ok), null);
  assert.equal(await lookupCep('07090010', async () => { throw new TypeError('Failed to fetch'); }), null);
  assert.equal(await lookupCep('07090010', async () => ({ ok: false })), null);
});
```

Em `tests/errors.test.js`, acrescente no fim:

```js
test('erros de locais e quadras da Fase 3A', () => {
  for (const key of [
    'VP_INVALID_VENUE', 'VP_VENUE_NOT_FOUND', 'VP_NOT_VENUE_OWNER', 'VP_VENUE_LOCKED', 'VP_VENUE_STATE',
    'VP_VENUE_INCOMPLETE', 'VP_VENUE_DUPLICATE', 'VP_PHOTO_LIMIT', 'VP_PIX_INVALID', 'VP_NOTE_REQUIRED',
    'VP_OPERATOR_LIMIT', 'VP_OPERATOR_INVALID', 'VP_HOURS_INVALID', 'VP_PRICE_INVALID',
  ]) {
    assert.ok(MESSAGES[key], `falta mensagem para ${key}`);
    assert.equal(translateError({ message: key }), MESSAGES[key]);
  }
  const dup = { code: '23505', message: 'duplicate key value violates unique constraint "venues_address_active"' };
  assert.equal(translateError(dup), MESSAGES.VP_VENUE_DUPLICATE);
});
```

Em `tests/notifications.test.js`, acrescente no fim:

```js
test('avisos de locais levam à gestão do local', () => {
  const venue = { venue_id: 9, venue_name: 'Arena Centro', venue_slug: 'arena-centro' };
  assert.deepEqual(describeNotification({ type: 'venue_approved', payload: venue }),
    { text: 'Seu local Arena Centro foi aprovado e já aparece na busca.', href: '/app/local.html?id=9', canRespond: false });
  assert.equal(describeNotification({ type: 'venue_rejected', payload: { ...venue, note: 'Foto escura' } }).text,
    'Seu local Arena Centro precisa de ajustes: Foto escura');
  assert.equal(describeNotification({ type: 'venue_suspended', payload: { ...venue, note: 'Denúncia' } }).text,
    'Seu local Arena Centro foi suspenso: Denúncia');
  assert.equal(describeNotification({ type: 'venue_operator_added', payload: venue }).text,
    'Você agora é operador do local Arena Centro.');
});
```

Run: `node --test tests/viacep.test.js tests/errors.test.js tests/notifications.test.js`
Expected: FAIL (módulo e mensagens inexistentes).

- [ ] **Step 2: Implementar `lib/viacep.js`**

```js
// Consulta de endereço pelo CEP (ViaCEP). Falha nunca trava o cadastro: devolve null e o dono digita.
import { normalizeCep } from './venue.js';

export function parseViaCep(json) {
  if (!json || json.erro) return null;
  return { street: json.logradouro ?? '', neighborhood: json.bairro ?? '', city: json.localidade ?? '', state: json.uf ?? '' };
}

export async function lookupCep(raw, fetchFn = fetch) {
  const cep = normalizeCep(raw);
  if (!cep) return null;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
  try {
    const response = await fetchFn(`https://viacep.com.br/ws/${cep}/json/`, controller ? { signal: controller.signal } : undefined);
    if (!response.ok) return null;
    return parseViaCep(await response.json());
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
```

- [ ] **Step 3: Mensagens de erro**

Em `assets/js/core/errors.js`, dentro de `MESSAGES`, depois de `VP_AVATAR_RENDER`:

```js
  VP_INVALID_VENUE: 'Confira os dados do local.',
  VP_VENUE_NOT_FOUND: 'Local ou quadra não encontrado.',
  VP_NOT_VENUE_OWNER: 'Só o dono do local pode fazer isso.',
  VP_VENUE_LOCKED: 'O endereço e a foto da fachada não mudam depois do envio. Fale com a moderação.',
  VP_VENUE_STATE: 'Esse local não permite essa ação agora.',
  VP_VENUE_INCOMPLETE: 'Complete o endereço, o pino, as fotos (com a fachada), o telefone, o Pix e ao menos uma quadra com horário e preço.',
  VP_VENUE_DUPLICATE: 'Esse local já está no app. Fale com a moderação se ele for seu.',
  VP_PHOTO_LIMIT: 'O local pode ter até 8 fotos.',
  VP_PIX_INVALID: 'Chave Pix inválida para o tipo escolhido.',
  VP_NOTE_REQUIRED: 'Escreva o motivo.',
  VP_OPERATOR_LIMIT: 'O local já tem 3 operadores.',
  VP_OPERATOR_INVALID: 'Esse jogador já gerencia o local.',
  VP_HOURS_INVALID: 'Confira os horários: de 30 em 30 minutos, o fim depois do início e sem faixas sobrepostas.',
  VP_PRICE_INVALID: 'Escolha um valor da lista (R$ 5 a R$ 50 por jogador) para cada duração.',
```

e, em `translateError`, dentro do bloco `if (err.code === '23505')`, antes de `return MESSAGES.DUPLICATE;`:

```js
    if (message.includes('venues_address_active')) return MESSAGES.VP_VENUE_DUPLICATE;
```

- [ ] **Step 4: Avisos no sino**

Em `assets/js/lib/notifications.js`, troque o import de `./url.js` por:

```js
import { teamHref, venueManageHref } from './url.js';
```

e acrescente, antes do `default:` do `switch`:

```js
    case 'venue_approved':
      return result(`Seu local ${p.venue_name} foi aprovado e já aparece na busca.`, { href: venueManageHref(p.venue_id) });
    case 'venue_rejected':
      return result(`Seu local ${p.venue_name} precisa de ajustes: ${p.note}`, { href: venueManageHref(p.venue_id) });
    case 'venue_suspended':
      return result(`Seu local ${p.venue_name} foi suspenso: ${p.note}`, { href: venueManageHref(p.venue_id) });
    case 'venue_operator_added':
      return result(`Você agora é operador do local ${p.venue_name}.`, { href: venueManageHref(p.venue_id) });
```

- [ ] **Step 5: API**

No fim de `assets/js/core/api.js`, acrescente o import de `processAvatar` no topo do arquivo, junto aos demais imports:

```js
import { processAvatar } from '../lib/image.js';
```

e a seção:

```js
// Locais e quadras (Fase 3A)
const VENUE_COLUMNS = [
  'id', 'slug', 'name', 'owner_id', 'region_id', 'cep', 'street', 'number', 'complement', 'neighborhood', 'city',
  'state', 'lat', 'lng', 'phone', 'description', 'status', 'review_note', 'reviewed_at', 'submitted_at', 'created_at',
].join(',');
const COURT_COLUMNS = 'id,name,modality,active,hours:court_hours(weekday,opens,closes),peaks:court_peaks(weekday,starts,ends),'
  + 'prices:court_prices(minutes,price_cents,peak_price_cents),extras:court_extra_windows(id,day,starts,ends),'
  + 'blocks:court_blocks(id,starts_at,ends_at,reason)';
const VENUE_FULL = `${VENUE_COLUMNS},photos:venue_photos(id,url,kind,position),courts(${COURT_COLUMNS}),`
  + `operators:venue_operators(profile:profiles(${PUBLIC_COLUMNS}))`;

function sortVenue(venue) {
  if (!venue) return venue;
  venue.photos?.sort((a, b) => a.position - b.position);
  venue.courts?.sort((a, b) => a.id - b.id);
  return venue;
}

export async function listVenues({ regionId = null, modality = null, search = '', limit = 30, offset = 0 } = {}) {
  let query = supabase.from('venues')
    .select(`${VENUE_COLUMNS},photos:venue_photos(url,kind,position),courts!inner(id,name,modality,active)`)
    .eq('status', 'approved').eq('courts.active', true)
    .order('name').range(offset, offset + limit - 1);
  if (regionId) query = query.eq('region_id', regionId);
  if (modality) query = query.eq('courts.modality', modality);
  const term = search.trim().replace(/[%,()]/g, '');
  if (term) query = query.or(`name.ilike.%${term}%,neighborhood.ilike.%${term}%`);
  return unwrap(await query).map(sortVenue);
}

export async function getVenueBySlug(slug) {
  return sortVenue(unwrap(await supabase.from('venues').select(VENUE_FULL).eq('slug', slug).maybeSingle()));
}

export async function getVenueById(id) {
  return sortVenue(unwrap(await supabase.from('venues').select(VENUE_FULL).eq('id', id).maybeSingle()));
}

export async function getMyVenues() {
  return unwrap(await supabase.from('venues').select(VENUE_COLUMNS).eq('owner_id', await myId()).order('created_at'));
}

export async function getVenuePrivate(id) {
  const rows = unwrap(await supabase.rpc('venue_private', { p_venue: id }));
  return rows?.[0] ?? null;
}

export async function getPendingVenues() {
  return unwrap(await supabase.from('venues')
    .select(`${VENUE_COLUMNS},photos:venue_photos(url,kind,position),owner:profiles!venues_owner_id_fkey(username)`)
    .eq('status', 'pending').order('submitted_at')).map(sortVenue);
}

export async function createVenue(name, regionId) {
  const rows = unwrap(await supabase.rpc('create_venue', { p_name: name, p_region_id: regionId }));
  return rows[0];
}

export async function updateVenue(id, v) {
  unwrap(await supabase.rpc('update_venue', {
    p_venue: id, p_name: v.name, p_region_id: v.region_id, p_cep: v.cep, p_street: v.street, p_number: v.number,
    p_complement: v.complement, p_neighborhood: v.neighborhood, p_city: v.city, p_state: v.state,
    p_lat: v.lat, p_lng: v.lng, p_phone: v.phone, p_description: v.description,
  }));
}

export async function setVenuePix(id, type, key) {
  unwrap(await supabase.rpc('set_venue_pix', { p_venue: id, p_type: type, p_key: key }));
}

export async function uploadVenuePhoto(venueId, file, kind) {
  const blob = await processAvatar(file);
  const path = `${venueId}/${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
  unwrap(await supabase.storage.from('venues').upload(path, blob, { contentType: blob.type, cacheControl: '3600' }));
  const { data } = supabase.storage.from('venues').getPublicUrl(path);
  const id = unwrap(await supabase.rpc('add_venue_photo', { p_venue: venueId, p_url: data.publicUrl, p_kind: kind }));
  return { id, url: data.publicUrl };
}

export async function removeVenuePhoto(photo) {
  unwrap(await supabase.rpc('remove_venue_photo', { p_photo: photo.id }));
  const path = photo.url.split('/storage/v1/object/public/venues/')[1];
  // O registro já saiu; se o arquivo não for apagado, ele só ocupa espaço.
  if (path) await supabase.storage.from('venues').remove([path]);
}

export async function submitVenue(id) {
  unwrap(await supabase.rpc('submit_venue', { p_venue: id }));
}

export async function venuesNear(lat, lng, excludeId = null) {
  return unwrap(await supabase.rpc('venues_near', { p_lat: lat, p_lng: lng, p_meters: 100, p_exclude: excludeId }));
}

export async function reviewVenue(id, approve, note) {
  unwrap(await supabase.rpc('review_venue', { p_venue: id, p_approve: approve, p_note: note ?? null }));
}

export async function setVenueStatus(id, status, note) {
  unwrap(await supabase.rpc('set_venue_status', { p_venue: id, p_status: status, p_note: note ?? null }));
}

export async function addVenueOperator(id, username) {
  unwrap(await supabase.rpc('add_venue_operator', { p_venue: id, p_username: username }));
}

export async function removeVenueOperator(id, profileId) {
  unwrap(await supabase.rpc('remove_venue_operator', { p_venue: id, p_profile: profileId }));
}

export async function saveCourt(venueId, court) {
  return unwrap(await supabase.rpc('save_court', {
    p_venue: venueId, p_court: court.id ?? null, p_name: court.name, p_modality: court.modality, p_active: court.active ?? true,
  }));
}

export async function setCourtHours(courtId, list) {
  unwrap(await supabase.rpc('set_court_hours', { p_court: courtId, p_hours: list }));
}

export async function setCourtPeaks(courtId, list) {
  unwrap(await supabase.rpc('set_court_peaks', { p_court: courtId, p_peaks: list }));
}

export async function setCourtPrices(courtId, list) {
  unwrap(await supabase.rpc('set_court_prices', { p_court: courtId, p_prices: list }));
}

export async function addCourtExtra(courtId, { day, starts, ends }) {
  return unwrap(await supabase.rpc('add_court_extra_window', { p_court: courtId, p_day: day, p_starts: starts, p_ends: ends }));
}

export async function removeCourtExtra(id) {
  unwrap(await supabase.rpc('remove_court_extra_window', { p_id: id }));
}

export async function addCourtBlock(courtId, { startsAt, endsAt, reason }) {
  return unwrap(await supabase.rpc('add_court_block', { p_court: courtId, p_starts: startsAt, p_ends: endsAt, p_reason: reason ?? null }));
}

export async function removeCourtBlock(id) {
  unwrap(await supabase.rpc('remove_court_block', { p_id: id }));
}

export async function getCourtBusy(courtId, fromIso, toIso) {
  return unwrap(await supabase.rpc('court_busy', { p_court: courtId, p_from: fromIso, p_to: toIso }));
}
```

- [ ] **Step 6: Rodar e ver passar**

Run: `npm test`
Expected: PASS em tudo.

Confira também a sintaxe do módulo da API (ele importa o Supabase por URL e não roda no Node): `node --check assets/js/core/api.js`. Expected: sem saída.

- [ ] **Step 7: Commit e entrega**

```bash
git add assets/js/core/api.js assets/js/core/errors.js assets/js/lib/notifications.js assets/js/lib/viacep.js tests/viacep.test.js tests/errors.test.js tests/notifications.test.js
git commit -m "feat: add venue and court API, messages and notifications

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md` (a migração `0007` já rodou na Tarefa 3).
