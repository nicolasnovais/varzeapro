-- VarzeaPro · 0011 · Lançamento 1: novidades por versão, contato com o criador e o card do fundador.

-- Novidades
create table public.app_releases (
  version text primary key check (version ~ '^[0-9]{4}\.[0-9]{2}\.[0-9]{2}(\.[0-9]+)?$'),
  title text not null check (char_length(title) between 1 and 80),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 20),
  published_at timestamptz not null default now()
);
create index app_releases_published_at on public.app_releases (published_at desc);

alter table public.app_releases enable row level security;
create policy app_releases_read on public.app_releases for select to authenticated using (true);
revoke all on public.app_releases from anon, authenticated;
grant select on public.app_releases to authenticated;

alter table public.profiles add column if not exists last_seen_release text;

-- "Ciente": marca a versão como vista e só então avisa no sino.
create or replace function public.ack_release(p_version text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles := public.vp_require_player();
  rel public.app_releases;
begin
  select * into rel from public.app_releases where version = p_version;
  if not found then raise exception 'VP_RELEASE_NOT_FOUND'; end if;
  if me.last_seen_release is not distinct from rel.version then return; end if;
  update public.profiles set last_seen_release = rel.version where id = me.id;
  perform public.vp_notify(me.id, 'release_news', jsonb_build_object('version', rel.version, 'title', rel.title));
end;
$$;
grant execute on function public.ack_release(text) to authenticated;

-- Contato com o criador
create table public.contact_messages (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  subject text not null check (char_length(subject) between 1 and 80),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index contact_messages_profile_created on public.contact_messages (profile_id, created_at desc);

alter table public.contact_messages enable row level security;
create policy contact_messages_master_read on public.contact_messages for select to authenticated
  using (public.is_master());
revoke all on public.contact_messages from anon, authenticated;
grant select on public.contact_messages to authenticated;

-- Avisos: corpo da 0008 + contact_message na lista dos que vão por e-mail.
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
                               'reservation_cancelled', 'contact_message') then null
           when p.email_notifications and not p.banned then 'pending'
           else 'skipped'
         end
    from public.profiles p
   where p.id = p_profile;
end;
$$;

create or replace function public.send_contact_message(p_subject text, p_body text)
returns bigint language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles := public.vp_require_player();
  v_subject text := btrim(coalesce(p_subject, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_id bigint;
  v_email text;
  m record;
begin
  if char_length(v_subject) not between 1 and 80 or char_length(v_body) not between 1 and 1000 then
    raise exception 'VP_INVALID_CONTACT';
  end if;
  if (select count(*) from public.contact_messages
       where profile_id = me.id and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'VP_CONTACT_LIMIT';
  end if;
  insert into public.contact_messages (profile_id, subject, body) values (me.id, v_subject, v_body)
  returning id into v_id;
  select email into v_email from auth.users where id = me.id;
  for m in select distinct profile_id from public.platform_roles where role = 'master' loop
    perform public.vp_notify(m.profile_id, 'contact_message', jsonb_build_object(
      'message_id', v_id, 'subject', v_subject, 'body', v_body,
      'username', me.username, 'nickname', me.nickname, 'reply_to', v_email));
  end loop;
  insert into public.audit_log (actor_id, action, target_type, target_id, payload)
  values (me.id, 'contact_message', 'contact_message', v_id::text, jsonb_build_object('subject', v_subject));
  return v_id;
end;
$$;
grant execute on function public.send_contact_message(text, text) to authenticated;

-- Card público do fundador: só o que aparece na página "Sobre o VP".
create or replace function public.founder_card()
returns table (username text, nickname text, avatar_url text)
language sql stable security definer set search_path = public
as $$
  select p.username, p.nickname, p.avatar_url
    from public.platform_roles r join public.profiles p on p.id = r.profile_id
   where r.role = 'master' and not p.banned
   order by r.granted_at
   limit 1
$$;
grant execute on function public.founder_card() to anon, authenticated;

-- Busca de jogadores enquanto digita (convidados, operadores, inclusão no time). Só dados públicos.
create or replace function public.search_players(p_query text, p_limit int default 6)
returns table (id uuid, username text, nickname text, avatar_url text)
language sql stable security definer set search_path = public
as $$
  with q as (
    select replace(replace(replace(lower(ltrim(btrim(coalesce(p_query, '')), '@')), '\', '\\'), '%', '\%'), '_', '\_') as term
  )
  select p.id, p.username, p.nickname, p.avatar_url
    from public.profiles p, q
   where auth.uid() is not null
     and char_length(q.term) >= 2
     and p.onboarding_done and not p.banned
     and (p.username like q.term || '%' or lower(p.nickname) like q.term || '%')
   order by (p.username like q.term || '%') desc, p.username
   limit least(greatest(coalesce(p_limit, 6), 1), 10)
$$;
revoke execute on function public.search_players(text, int) from public, anon;
grant execute on function public.search_players(text, int) to authenticated;

-- Primeira versão de novidades.
insert into public.app_releases (version, title, items, published_at) values (
  '2026.10.19', 'Bem-vindo ao VP',
  '["Sua carta de jogador estilo game, com overall, atributos e divisão.",
    "Times com capitão e vices, convite por link e pedidos de entrada.",
    "Quadras com agenda online, preço normal e de pico.",
    "Reserva de quadra: o capitão pede, o dono aceita e o time monta a lista com convidados.",
    "Avisos no sino e por e-mail para o que importa.",
    "Visual novo e app instalável no celular.",
    "Página Sobre o VP e contato direto com o criador."]'::jsonb,
  now())
on conflict (version) do nothing;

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
