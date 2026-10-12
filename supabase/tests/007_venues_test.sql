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
