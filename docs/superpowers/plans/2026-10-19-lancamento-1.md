# Lançamento 1: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O VP ganha a página "Sobre o VP" (com o criador), o contato com o criador por e-mail, o pop-up e a página de novidades, e o passo a passo para os e-mails de autenticação chegarem (SMTP Gmail).

**Architecture:**
- **Banco:** a migração `0011` cria duas tabelas, `app_releases` (só leitura) e `contact_messages` (só o master lê), e a coluna `profiles.last_seen_release`.
- **RPCs `security definer`:**
  - `ack_release`: marca a versão como vista e só então cria o aviso no sino;
  - `send_contact_message`: limite diário e aviso por e-mail para o master, com `reply_to`;
  - `founder_card`: público, devolve só avatar, apelido e username do master.
- **Front:**
  - regras puras em `lib/releases.js` e `lib/contact.js`;
  - pop-up montado pelo app shell;
  - páginas novas `/app/novidades.html`, `/app/contato.html` e `/sobre.html` (pública).
- **E-mail:** o Apps Script ganha o caso `contact_message`, com Reply-To. Os modelos de e-mail do Supabase ficam em `docs/email-templates/`.

**Tech Stack:** HTML5, CSS3, JavaScript ES2022 sem build, `@supabase/supabase-js@2.45.4`, Supabase Postgres, Google Apps Script, Node 24 (`node --test`).

**Spec:** `docs/superpowers/specs/2026-10-19-lancamento-1-design.md`

## Global Constraints

- **Idioma:** UI, mensagens, comentários e documentação em português do Brasil. Commits em inglês (Conventional Commits), terminando com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Build e dependências:** sem etapa de build, sem dependências npm de runtime, nenhuma biblioteca nova.
- **DOM:** nenhum `innerHTML`; elementos com `h()` de `components/dom.js`, ícones com `icon()` de `components/icons.js`; estilo dinâmico só via classe ou `el.style.setProperty`; nada de atributo `style` em HTML publicado (CSP `style-src 'self'`). Exceção: os modelos de e-mail em `docs/email-templates/` (não são servidos pelo app).
- **Banco:** páginas nunca chamam o Supabase direto, só `core/api.js`. Erros de negócio com prefixo `VP_`, traduzidos em `core/errors.js`.
- **Migrações já aplicadas não mudam:** `0001` a `0010` estão em produção. Tudo vai em `supabase/migrations/0011_lancamento.sql`. `0009` fica reservada para a 3C.
- **Funções redefinidas:** cada `create or replace` copia o corpo atual (a última migração que a definiu) e muda só o indicado.
- **PL/pgSQL:** dentro de `if`/`elsif`/`while`, um `case ... end` vai sempre entre parênteses (o `then` do `case` encerra a condição do `if`). Confira o balanceamento de `$$` em cada função.
- **Toque e movimento:** alvos de 44×44 px, foco ciano, `prefers-reduced-motion`, 375 px sem rolagem horizontal.
- **Limites:** assunto 1–80 caracteres, mensagem 1–1000, 3 mensagens de contato por 24 h; título de versão até 80; cada item de novidade até 200.
- **Textos fixos (copiar exatamente):** os da seção 4.1 da spec (frase do topo, "por que existe", três cards, bio do criador).
- **Entrega:** branch `lancamento-1`. Nada vai para a `main` antes de o usuário aplicar `0011` e rodar `011` (Tarefa 1, ponto de parada). O push é feito pelo usuário com `! git -C C:/Users/Nicolas/Desktop/Codigos/varzeapro push origin <sha>:main`.

### Desvios aprovados da spec

- A página "Sobre o VP" fica em `/sobre.html` (raiz), ao lado de `termos.html`, porque é pública; páginas em `/app/` exigem login.
- No lugar do RPC `latest_release()`, o front lê `app_releases` direto (a RLS já libera a leitura), ordenando por `published_at`. Menos uma função, mesmo resultado.

---

### Task 1: Migração `0011_lancamento.sql` e teste SQL `011` (ponto de parada)

**Files:**
- Create: `supabase/migrations/0011_lancamento.sql`, `supabase/tests/011_lancamento_test.sql`

**Interfaces:**
- Produces (SQL):
  - tabela `public.app_releases (version text pk, title text, items jsonb, published_at timestamptz)`, leitura para `authenticated`;
  - tabela `public.contact_messages (id bigint, profile_id uuid, subject text, body text, created_at timestamptz)`, leitura só do master;
  - coluna `public.profiles.last_seen_release text`;
  - `public.ack_release(p_version text) returns void`;
  - `public.send_contact_message(p_subject text, p_body text) returns bigint`;
  - `public.founder_card() returns table (username text, nickname text, avatar_url text)`, executável por `anon` e `authenticated`;
  - `public.search_players(p_query text, p_limit int default 6) returns table (id uuid, username text, nickname text, avatar_url text)`, só `authenticated`: prefixo do username (ignora `@` e maiúsculas) ou do apelido, mínimo 2 letras, só contas com carta e não banidas, `%` e `_` literais, até 10;
  - tipos de aviso `release_news` (só sino) e `contact_message` (sino e e-mail);
  - códigos `VP_RELEASE_NOT_FOUND`, `VP_INVALID_CONTACT`, `VP_CONTACT_LIMIT`.

- [ ] **Step 1: Escrever `supabase/migrations/0011_lancamento.sql`**

```sql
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
```

Antes de seguir, confira no código atual:
1. `vp_notify` mais recente: `grep -n "function public.vp_notify(" supabase/migrations/*.sql`. O corpo acima é o da `0008`; se `0010` ou outra a redefiniu depois, parta dessa versão e só acrescente `'contact_message'`.
2. `platform_roles.granted_at` existe (`0001_foundation_schema.sql`).
3. `vp_require_player` (redefinida em `0010`) exige onboarding e conta não banida.

- [ ] **Step 2: Escrever `supabase/tests/011_lancamento_test.sql`**

```sql
-- VarzeaPro · Testes do Lançamento 1 (0011). Rode no SQL Editor depois de 0011.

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

create function vp_test.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_label; end if;
end $$;

create function vp_test.uid(p_n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-a000-0000000e11' || lpad(p_n::text, 2, '0'))::uuid
$$;

create function vp_test.notifs(p_n int, p_type text) returns int language sql stable security definer as $$
  select count(*)::int from public.notifications where profile_id = vp_test.uid(p_n) and type = p_type
$$;

create function vp_test.seen(p_n int) returns text language sql stable security definer as $$
  select last_seen_release from public.profiles where id = vp_test.uid(p_n)
$$;

grant usage on schema vp_test to authenticated;
grant execute on all functions in schema vp_test to authenticated;

-- 1 = jogador, 2 = sem onboarding, 3 = banido, 4 = master de teste.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', vp_test.uid(i), 'authenticated', 'authenticated',
       'e' || i || '@teste.varzeapro', jsonb_build_object('full_name', 'Lanc ' || i, 'accepted_terms', 'true'),
       '{}', now(), now(), now()
  from generate_series(1, 4) i;

update public.profiles
   set username = 'vpt_e' || right(id::text, 2), nickname = 'E' || right(id::text, 2), birth_date = '1990-01-01',
       position = 'MEI', foot = 'D', avatar_url = 'https://exemplo/x.webp', onboarding_done = true
 where id::text like '00000000-0000-4000-a000-0000000e11%';
update public.profiles set onboarding_done = false where id = vp_test.uid(2);
update public.profiles set banned = true where id = vp_test.uid(3);
insert into public.platform_roles (profile_id, role) values (vp_test.uid(4), 'master');

insert into public.app_releases (version, title, items) values ('2099.01.01', 'Versão de teste', '["Item de teste"]');

-- Novidades
select vp_test.as_user(vp_test.uid(1));
select vp_test.check((select count(*) from public.app_releases where version = '2099.01.01') = 1, 'L1 jogador lê novidades');
select public.ack_release('2099.01.01');
select vp_test.check(vp_test.seen(1) = '2099.01.01', 'L2 ack grava a versão');
select vp_test.check(vp_test.notifs(1, 'release_news') = 1, 'L3 ack cria um aviso no sino');
select public.ack_release('2099.01.01');
select vp_test.check(vp_test.notifs(1, 'release_news') = 1, 'L4 segundo ack não duplica');
select vp_test.expect_error($q$select public.ack_release('1999.01.01')$q$, 'VP_RELEASE_NOT_FOUND', 'L5 versão inexistente');
select vp_test.check((select email_status from public.notifications
                       where profile_id = vp_test.uid(1) and type = 'release_news' limit 1) is null,
  'L6 aviso de novidades não vai por e-mail');

-- Contato
select vp_test.as_user(vp_test.uid(2));
select vp_test.expect_error($q$select public.send_contact_message('Oi', 'Teste')$q$, 'VP_ONBOARDING_INCOMPLETE', 'L7 sem carta não envia');
select vp_test.as_user(vp_test.uid(3));
select vp_test.expect_error($q$select public.send_contact_message('Oi', 'Teste')$q$, 'VP_FORBIDDEN', 'L8 banido não envia');
select vp_test.as_user(vp_test.uid(1));
select vp_test.expect_error($q$select public.send_contact_message('   ', 'Teste')$q$, 'VP_INVALID_CONTACT', 'L9 assunto vazio');
select vp_test.expect_error(format($q$select public.send_contact_message('Oi', %L)$q$, repeat('x', 1001)),
  'VP_INVALID_CONTACT', 'L10 mensagem longa demais');
select public.send_contact_message('Oi 1', 'Mensagem 1');
select public.send_contact_message('Oi 2', 'Mensagem 2');
select public.send_contact_message('Oi 3', 'Mensagem 3');
select vp_test.expect_error($q$select public.send_contact_message('Oi 4', 'Mensagem 4')$q$, 'VP_CONTACT_LIMIT', 'L11 quarta mensagem do dia');
select vp_test.check(vp_test.notifs(4, 'contact_message') = 3, 'L12 master recebe um aviso por mensagem');
select vp_test.check((select bool_and(email_status = 'pending' and payload ->> 'reply_to' = 'e1@teste.varzeapro'
                                      and payload ->> 'username' = 'vpt_e01')
                        from public.notifications where profile_id = vp_test.uid(4) and type = 'contact_message'),
  'L13 aviso do master vai por e-mail com reply_to');

-- Leitura
select vp_test.check((select count(*) from public.contact_messages) = 0, 'L14 jogador não lê mensagens de contato');
select vp_test.as_user(vp_test.uid(4));
select vp_test.check((select count(*) from public.contact_messages where profile_id = vp_test.uid(1)) = 3, 'L15 master lê mensagens');

-- Busca de jogadores
select vp_test.as_user(vp_test.uid(4));
select vp_test.check((select count(*) from public.search_players('vpt_e')) = 2, 'L17 busca acha só contas com carta e não banidas');
select vp_test.check((select count(*) from public.search_players('@VPT_E0')) = 2, 'L18 busca ignora @ e maiúsculas');
select vp_test.check((select count(*) from public.search_players('v')) = 0, 'L19 busca exige 2 letras');
select vp_test.check((select count(*) from public.search_players('vpt%')) = 0, 'L20 curinga % é literal');

-- Card do fundador
select vp_test.as_admin();
set role anon;
select vp_test.check((select count(*) from public.founder_card()) = 1, 'L16 visitante vê o card do fundador');
reset role;

-- Limpeza (avisos de teste enviados aos masters reais também saem antes de o Apps Script ler)
select vp_test.as_admin();
delete from public.notifications where type = 'contact_message' and payload ->> 'username' like 'vpt\_e%';
delete from public.app_releases where version = '2099.01.01';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-0000000e11%';
delete from public.platform_roles where profile_id::text like '00000000-0000-4000-a000-0000000e11%';
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000e11%';
drop schema vp_test cascade;

select 'OK: 011_lancamento_test passou' as resultado;
```

Confira antes de commitar:
1. `set role anon` em L16: `vp_test` só tem grant para `authenticated`; L16 chama `public.founder_card()` direto, sem helper `vp_test`, então funciona. Se `vp_test.check` falhar por falta de permissão para `anon`, acrescente `grant usage on schema vp_test to anon; grant execute on all functions in schema vp_test to anon;`.
2. L7: `vp_require_player` levanta `VP_ONBOARDING_INCOMPLETE` para onboarding não concluído e `VP_FORBIDDEN` para banido (confira em `0010`).
3. Balanceamento de `$$` e `$q$` nos dois arquivos (`grep -o '\$\$' arquivo | wc -l` par; idem `\$q\$`).

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/0011_lancamento.sql supabase/tests/011_lancamento_test.sql
git commit -m "feat(db): add releases, contact messages and founder card"
```

- [ ] **Step 4: PONTO DE PARADA**

Pare. O controlador entrega ao usuário `0011` e depois `011` para rodar no SQL Editor. Esperado: "Success. No rows returned" e `OK: 011_lancamento_test passou`.

---

### Task 2: Regras puras, API, erros e textos do sino

**Files:**
- Create: `assets/js/lib/releases.js`, `assets/js/lib/contact.js`, `tests/releases.test.js`, `tests/contact.test.js`
- Modify: `assets/js/core/api.js`, `assets/js/core/errors.js`, `assets/js/lib/notifications.js`, `tests/notifications.test.js`, `tests/errors.test.js`

**Interfaces:**
- Produces:
  - `lib/releases.js`: `pendingRelease(latest, lastSeen) → release | null`; `formatReleaseDate(iso) → 'dd/mm/aaaa'` (fuso de São Paulo).
  - `lib/contact.js`: `CONTACT_LIMITS = { subject: 80, body: 1000, perDay: 3 }`; `validateContact({ subject, body }) → { subject?: string, body?: string }` (mensagens de erro por campo; objeto vazio = válido).
  - `core/api.js`: `getLatestRelease() → Promise<release|null>`; `listReleases() → Promise<release[]>`; `ackRelease(version) → Promise<void>`; `sendContactMessage({ subject, body }) → Promise<number>`; `getFounderCard() → Promise<{ username, nickname, avatar_url } | null>`; `listContactMessages(limit = 20) → Promise<Array<{ id, subject, body, created_at, profile: { username, nickname } }>>`.
  - `describeNotification` com `release_news` (href `/app/novidades.html`) e `contact_message` (href `/app/master.html#contato`).

- [ ] **Step 1: Testes que falham**

`tests/releases.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pendingRelease, formatReleaseDate } from '../assets/js/lib/releases.js';

const rel = { version: '2026.10.19', title: 'Bem-vindo ao VP', items: ['a'], published_at: '2026-10-19T15:00:00Z' };

test('pendingRelease: mostra quando a versão é nova', () => {
  assert.equal(pendingRelease(rel, null), rel);
  assert.equal(pendingRelease(rel, '2026.10.18'), rel);
  assert.equal(pendingRelease(rel, '2026.10.19'), null);
  assert.equal(pendingRelease(null, null), null);
});

test('formatReleaseDate: data em São Paulo', () => {
  assert.equal(formatReleaseDate('2026-10-19T15:00:00Z'), '19/10/2026');
  assert.equal(formatReleaseDate('2026-10-20T02:00:00Z'), '19/10/2026');
});
```

`tests/contact.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateContact, CONTACT_LIMITS } from '../assets/js/lib/contact.js';

test('validateContact: aceita assunto e mensagem dentro dos limites', () => {
  assert.deepEqual(validateContact({ subject: 'Ideia', body: 'Bora pôr placar ao vivo.' }), {});
});

test('validateContact: recusa vazio e longo demais', () => {
  assert.ok(validateContact({ subject: '   ', body: 'x' }).subject);
  assert.ok(validateContact({ subject: 'x', body: '' }).body);
  assert.ok(validateContact({ subject: 'x'.repeat(CONTACT_LIMITS.subject + 1), body: 'x' }).subject);
  assert.ok(validateContact({ subject: 'x', body: 'x'.repeat(CONTACT_LIMITS.body + 1) }).body);
});
```

Em `tests/notifications.test.js`, no estilo dos casos existentes:

```js
test('describeNotification: novidades e contato', () => {
  const news = describeNotification({ type: 'release_news', payload: { version: '2026.10.19', title: 'Bem-vindo ao VP' } });
  assert.equal(news.text, 'Novidades da versão 2026.10.19: Bem-vindo ao VP');
  assert.equal(news.href, '/app/novidades.html');
  const msg = describeNotification({ type: 'contact_message', payload: { username: 'joao', subject: 'Ideia' } });
  assert.equal(msg.text, '@joao mandou uma mensagem: Ideia');
  assert.equal(msg.href, '/app/master.html#contato');
});
```

Em `tests/errors.test.js`, um caso para `VP_CONTACT_LIMIT` no estilo dos existentes, esperando `'Você já mandou 3 mensagens hoje. Tente amanhã.'`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL nos casos novos (módulos e tipos inexistentes).

- [ ] **Step 3: Implementar**

`assets/js/lib/releases.js`:

```js
// Novidades por versão. O pop-up abre quando a última versão não é a que a pessoa marcou como "Ciente".
const SP_OFFSET_MS = -3 * 3600000;
const pad = (n) => String(n).padStart(2, '0');

export function pendingRelease(latest, lastSeen) {
  return latest && latest.version !== lastSeen ? latest : null;
}

export function formatReleaseDate(iso) {
  const d = new Date(Date.parse(iso) + SP_OFFSET_MS);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
```

`assets/js/lib/contact.js`:

```js
// Regras do contato com o criador. O banco aplica as mesmas em public.send_contact_message (0011).
export const CONTACT_LIMITS = { subject: 80, body: 1000, perDay: 3 };

export function validateContact({ subject = '', body = '' } = {}) {
  const errors = {};
  const s = subject.trim();
  const b = body.trim();
  if (!s) errors.subject = 'Escreva um assunto.';
  else if (s.length > CONTACT_LIMITS.subject) errors.subject = `O assunto vai até ${CONTACT_LIMITS.subject} caracteres.`;
  if (!b) errors.body = 'Escreva a mensagem.';
  else if (b.length > CONTACT_LIMITS.body) errors.body = `A mensagem vai até ${CONTACT_LIMITS.body} caracteres.`;
  return errors;
}
```

`assets/js/core/api.js` (no fim do arquivo):

```js
export async function getLatestRelease() {
  return unwrap(await supabase.from('app_releases').select('*').order('published_at', { ascending: false }).limit(1).maybeSingle());
}

export async function listReleases() {
  return unwrap(await supabase.from('app_releases').select('*').order('published_at', { ascending: false }));
}

export async function ackRelease(version) {
  unwrap(await supabase.rpc('ack_release', { p_version: version }));
}

export async function sendContactMessage({ subject, body }) {
  return unwrap(await supabase.rpc('send_contact_message', { p_subject: subject, p_body: body }));
}

export async function getFounderCard() {
  const rows = unwrap(await supabase.rpc('founder_card'));
  return rows?.[0] ?? null;
}

export async function listContactMessages(limit = 20) {
  return unwrap(await supabase.from('contact_messages')
    .select('id,subject,body,created_at,profile:profiles(username,nickname)')
    .order('created_at', { ascending: false }).limit(limit));
}
```

`assets/js/core/errors.js`, em `MESSAGES`:

```js
  VP_RELEASE_NOT_FOUND: 'Essa versão de novidades não existe mais. Recarregue a página.',
  VP_INVALID_CONTACT: 'Confira o assunto (até 80 caracteres) e a mensagem (até 1000).',
  VP_CONTACT_LIMIT: 'Você já mandou 3 mensagens hoje. Tente amanhã.',
```

`assets/js/lib/notifications.js`, no `switch`, antes do `default`:

```js
    case 'release_news':
      return result(`Novidades da versão ${p.version}: ${p.title}`, { href: '/app/novidades.html' });
    case 'contact_message':
      return result(`@${p.username} mandou uma mensagem: ${p.subject}`, { href: '/app/master.html#contato' });
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add assets/js/lib/releases.js assets/js/lib/contact.js tests/releases.test.js tests/contact.test.js assets/js/core/api.js assets/js/core/errors.js assets/js/lib/notifications.js tests/notifications.test.js tests/errors.test.js
git commit -m "feat: add release and contact rules, API and bell texts"
```

---

### Task 3: Pop-up de novidades, página "Novidades" e itens de menu

**Files:**
- Create: `assets/js/components/release-popup.js`, `app/novidades.html`, `assets/js/pages/novidades.js`
- Modify: `assets/js/components/app-shell.js`, `assets/js/components/notification-bell.js`, `assets/css/components.css`

**Interfaces:**
- Consumes: `getLatestRelease`, `listReleases`, `ackRelease` (Tarefa 2); `pendingRelease`, `formatReleaseDate` (Tarefa 2).
- Produces: `maybeShowRelease(profile) → Promise<void>`; evento global `window` `'vp:notifications-changed'`, que o sino escuta para recontar os não lidos.

- [ ] **Step 1: `release-popup.js`**

```js
import { h } from './dom.js';
import { getLatestRelease, ackRelease } from '../core/api.js';
import { translateError } from '../core/errors.js';
import { pendingRelease, formatReleaseDate } from '../lib/releases.js';

// Pop-up de novidades: abre quando há versão não vista; só "Ciente" fecha.
// Depois do Ciente o banco cria o aviso no sino, e o sino recarrega a contagem.
export async function maybeShowRelease(profile) {
  let release;
  try {
    release = pendingRelease(await getLatestRelease(), profile.last_seen_release ?? null);
  } catch (err) {
    console.error('[VarzeaPro:release]', err);
    return;
  }
  if (!release) return;

  const error = h('p', { class: 'field-error', role: 'alert' });
  const ok = h('button', { class: 'btn btn--primary btn--block', type: 'button' }, 'Ciente');
  const dialog = h('dialog', { class: 'dialog release-dialog', 'aria-labelledby': 'release-title' },
    h('div', { class: 'stack' },
      h('p', { class: 'mono release-dialog__kicker' }, `NOVIDADES · ${formatReleaseDate(release.published_at)}`),
      h('h2', { class: 'dialog__title', id: 'release-title' }, release.title),
      h('ul', { class: 'release-dialog__list' }, (release.items ?? []).map((item) => h('li', {}, item))),
      error,
      ok));
  // Esc não fecha: a pessoa precisa marcar "Ciente".
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  ok.addEventListener('click', async () => {
    ok.disabled = true;
    error.textContent = '';
    try {
      await ackRelease(release.version);
      profile.last_seen_release = release.version;
      dialog.close();
      dialog.remove();
      window.dispatchEvent(new CustomEvent('vp:notifications-changed'));
    } catch (err) {
      console.error('[VarzeaPro:release-ack]', err);
      error.textContent = translateError(err);
      ok.disabled = false;
    }
  });
  document.body.append(dialog);
  dialog.showModal();
  ok.focus();
}
```

- [ ] **Step 2: Shell (`app-shell.js`)**

- Em `setUser`, logo depois do bloco que monta o sino (dentro do `if (profile.onboarding_done ...)` ou num `if (profile.onboarding_done)` próprio, rodando uma vez só por página):

```js
      if (profile.onboarding_done && !releaseChecked) {
        releaseChecked = true;
        import('./release-popup.js')
          .then(({ maybeShowRelease }) => maybeShowRelease(profile))
          .catch((err) => console.error('[VarzeaPro:release]', err));
      }
```

  declarando `let releaseChecked = false;` junto de `let bellMounted = false;`.
- Em `buildMenu()`, depois de "Minha carta", acrescente:

```js
      menuItem('/app/novidades.html', 'Novidades', 'bell'),
      menuItem('/sobre.html', 'Sobre o VP', 'info'),
      menuItem('/app/contato.html', 'Fale com o criador', 'mail'),
```

  Confira os nomes de ícones disponíveis em `components/icons.js` (`grep -n "^  [a-z]*:" assets/js/components/icons.js` ou equivalente). Se `bell`, `info` ou `mail` não existirem, acrescente os três ícones em `icons.js` no mesmo formato dos outros (traço SVG simples, 24×24), ou use ícones existentes parecidos.

- [ ] **Step 3: Sino escuta o evento (`notification-bell.js`)**

Dentro de `mountNotificationBell`, acrescente um ouvinte que recarrega a contagem de não lidos do mesmo jeito que a montagem inicial faz (procure no arquivo onde `setCount` recebe o valor inicial e reaproveite essa chamada):

```js
  window.addEventListener('vp:notifications-changed', () => {
    refreshCount().catch((err) => console.error('[VarzeaPro:bell]', err));
  });
```

Se a contagem inicial não estiver numa função, extraia-a para `async function refreshCount()` sem mudar o comportamento atual.

- [ ] **Step 4: CSS (`components.css`, no fim)**

```css
/* Pop-up de novidades */
.release-dialog { max-width: 420px; }
.release-dialog__kicker { margin: 0; color: var(--cyan, #00E5FF); font-size: .75rem; letter-spacing: .14em; }
.release-dialog__list { margin: 0; padding-left: 1.1rem; display: grid; gap: 6px; }
```

Use os tokens existentes (`grep -n "\-\-cyan\|--accent" assets/css/tokens.css`); troque o fallback se o nome do ciano for outro.

- [ ] **Step 5: Página "Novidades"**

`app/novidades.html`: copie `app/reserva.html`, trocando `<title>Reserva · VarzeaPro</title>` por `<title>Novidades · VarzeaPro</title>` e o script `reserva.js` por `novidades.js`.

`assets/js/pages/novidades.js`, seguindo a estrutura de `pages/reserva.js` (boot, shell, `requireAuth`, `requireOnboarding`, `getMyRoles`, `shell.setUser`, skeleton e `errorState` com nova tentativa):

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { mountAppShell } from '../components/app-shell.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, listReleases } from '../core/api.js';
import { skeleton, emptyState, errorState } from '../components/states.js';
import { formatReleaseDate } from '../lib/releases.js';

boot();
const shell = mountAppShell();
const root = document.querySelector('#content');
root.setAttribute('aria-busy', 'true');
root.replaceChildren(skeleton('list'));

const { profile } = await requireAuth();
await requireOnboarding(profile);
shell.setUser({ profile, roles: await getMyRoles() });

async function render() {
  root.setAttribute('aria-busy', 'true');
  try {
    const releases = await listReleases();
    root.replaceChildren(
      h('h1', {}, 'Novidades'),
      ...(releases.length
        ? releases.map((r) => h('section', { class: 'panel stack' },
          h('p', { class: 'mono release-dialog__kicker' }, `VERSÃO ${r.version} · ${formatReleaseDate(r.published_at)}`),
          h('h2', {}, r.title),
          h('ul', { class: 'release-dialog__list' }, (r.items ?? []).map((item) => h('li', {}, item)))))
        : [emptyState({ title: 'Nada por aqui', text: 'As novidades de cada versão aparecem aqui.' })]));
  } catch (err) {
    console.error('[VarzeaPro:novidades]', err);
    root.replaceChildren(errorState({ onRetry: render }));
  } finally {
    root.removeAttribute('aria-busy');
  }
}
render();
```

Confira as assinaturas de `skeleton`, `emptyState` e `errorState` em `components/states.js` e ajuste as chamadas ao formato real.

- [ ] **Step 6: Conferir**

Run: `npm test` e `node --check` nos arquivos JS novos e alterados.
Expected: PASS e sem saída.

Abra uma página temporária local (não commitada) ou use o Chrome headless para ver o pop-up com uma versão falsa: título, data, itens, botão "Ciente" de 44 px, e Esc não fecha. Pare qualquer servidor que iniciar.

- [ ] **Step 7: Commit**

```bash
git add assets/js/components/release-popup.js app/novidades.html assets/js/pages/novidades.js assets/js/components/app-shell.js assets/js/components/notification-bell.js assets/css/components.css assets/js/components/icons.js
git commit -m "feat: show release news pop-up and history page"
```

---

### Task 4: Página "Sobre o VP" e contato

**Files:**
- Create: `sobre.html`, `assets/js/pages/sobre.js`, `app/contato.html`, `assets/js/pages/contato.js`
- Modify: `index.html` (rodapé), `assets/css/components.css`

**Interfaces:**
- Consumes: `getFounderCard`, `sendContactMessage` (Tarefa 2); `validateContact`, `CONTACT_LIMITS` (Tarefa 2); `getSession` (`core/auth.js`).

- [ ] **Step 1: `sobre.html` (pública)**

Copie o `<head>` de `termos.html` trocando o título por `Sobre o VP · VarzeaPro` e acrescente `<script type="module" src="/assets/js/pages/sobre.js"></script>`. Corpo:

```html
<body>
  <header class="shell-top">
    <a class="shell-brand" href="/"><span class="shell-brand__mark" aria-hidden="true">VP</span><span class="shell-brand__name">VarzeaPro</span></a>
    <div class="shell-top__actions" id="about-actions"></div>
  </header>
  <main id="content" class="container container--text page stack about" aria-live="polite">
    <section class="about-hero stack">
      <h1>A várzea merece um app à altura dela.</h1>
    </section>
    <section class="panel stack">
      <h2>Por que o VP existe</h2>
      <p>A várzea é uma das maiores comunidades do futebol brasileiro, mas em qualquer canto do país ela ainda se organiza do jeito antigo: grupo de WhatsApp, caderninho e boca a boca. O VP junta tudo num lugar só (jogador, time, quadra e reserva) e dá uma cara nova para a galera interagir.</p>
    </section>
    <section class="stack">
      <h2>Para quem</h2>
      <div class="about-cards">
        <article class="panel stack"><h3>Jogador</h3><p>Sua carta de craque, com overall, atributos e divisão. Um perfil pra mostrar quem você é em campo e um jeito fácil de achar time.</p></article>
        <article class="panel stack"><h3>Capitão</h3><p>Elenco organizado, convite por link, vices pra dividir a gestão e reserva de quadra sem ligação nem fila no WhatsApp.</p></article>
        <article class="panel stack"><h3>Dono de quadra</h3><p>Agenda online, pedidos de reserva chegando organizados e Pix direto pra você, sem intermediário.</p></article>
      </div>
    </section>
    <section class="panel stack">
      <h2>O que já funciona</h2>
      <ul class="about-list">
        <li>Carta de jogador estilo game</li>
        <li>Times com capitão, vices e convite por link</li>
        <li>Quadras com agenda online</li>
        <li>Reserva de quadra com lista de convidados</li>
        <li>Avisos no sino e por e-mail</li>
        <li>App instalável no celular</li>
      </ul>
    </section>
    <section class="panel stack about-founder" id="founder">
      <h2>O criador</h2>
      <div class="about-founder__row">
        <img class="about-founder__photo" id="founder-photo" src="/assets/img/avatar-placeholder.svg" alt="Foto de Nicolas F. Máximo" referrerpolicy="no-referrer">
        <div class="stack">
          <p class="about-founder__name">Nicolas F. Máximo, fundador</p>
          <p>21 anos, analista de dados e desenvolvedor full-stack, estudante de Análise e Desenvolvimento de Sistemas. Sonhador e empreendedor, apaixonado por futebol, do profissional à várzea.</p>
        </div>
      </div>
      <a class="btn btn--primary btn--block" id="contact-cta" href="/app/contato.html">Falar com o criador</a>
    </section>
  </main>
  <footer class="site-footer">
    <div class="container">
      <nav aria-label="Rodapé"><a href="/termos.html">Termos de Uso</a><a href="/privacidade.html">Privacidade</a></nav>
    </div>
  </footer>
</body>
```

Copie a estrutura exata do `<footer>` de `index.html` (o trecho acima é a referência; mantenha classes e o texto de direitos que existir lá).

`assets/js/pages/sobre.js`:

```js
import { h } from '../components/dom.js';
import { getSession } from '../core/auth.js';
import { getFounderCard } from '../core/api.js';

// Página pública. Quem está logado vê "Voltar ao app"; visitante vê Entrar e Criar minha carta,
// e o botão de contato leva ao login com retorno para o contato.
const actions = document.querySelector('#about-actions');
const cta = document.querySelector('#contact-cta');

const session = await getSession().catch(() => null);
if (session) {
  actions.replaceChildren(h('a', { class: 'btn btn--secondary btn--sm', href: '/app/painel.html' }, 'Voltar ao app'));
} else {
  actions.replaceChildren(
    h('a', { class: 'btn btn--ghost btn--sm', href: '/login.html' }, 'Entrar'),
    h('a', { class: 'btn btn--primary btn--sm', href: '/cadastro.html' }, 'Criar minha carta'));
  cta.href = `/login.html?next=${encodeURIComponent('/app/contato.html')}`;
}

try {
  const founder = await getFounderCard();
  if (founder?.avatar_url) document.querySelector('#founder-photo').src = founder.avatar_url;
} catch (err) {
  console.error('[VarzeaPro:founder]', err);
}
```

Confira em `pages/landing.js` e `core/auth.js` como a landing decide entre "Entrar" e o app, e siga o mesmo padrão (nome da função de sessão e parâmetro `next` do login).

- [ ] **Step 2: CSS (`components.css`, no fim)**

```css
/* Sobre o VP */
.about-hero h1 { font-size: clamp(1.6rem, 6vw, 2.6rem); line-height: 1.1; }
.about-cards { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
.about-list { margin: 0; padding-left: 1.1rem; display: grid; gap: 6px; }
.about-founder__row { display: flex; gap: 16px; align-items: center; }
.about-founder__photo { width: 88px; height: 88px; border-radius: 50%; object-fit: cover; flex: none; border: 2px solid var(--gold); }
.about-founder__name { margin: 0; font-weight: 700; }
@media (max-width: 420px) { .about-founder__row { flex-direction: column; align-items: flex-start; } }
```

- [ ] **Step 3: Rodapé da landing (`index.html`)**

No `<nav aria-label="Rodapé">`, acrescente `<a href="/sobre.html">Sobre o VP</a>` antes de "Termos de Uso".

- [ ] **Step 4: Contato**

`app/contato.html`: copie `app/reserva.html`, título `Fale com o criador · VarzeaPro`, script `contato.js`.

`assets/js/pages/contato.js`:

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { mountAppShell } from '../components/app-shell.js';
import { requireAuth } from '../core/guard.js';
import { getMyRoles, sendContactMessage } from '../core/api.js';
import { translateError } from '../core/errors.js';
import { showToast } from '../components/toast.js';
import { validateContact, CONTACT_LIMITS } from '../lib/contact.js';

boot();
const shell = mountAppShell();
const root = document.querySelector('#content');

const { profile } = await requireAuth();
shell.setUser({ profile, roles: await getMyRoles() });

if (!profile.onboarding_done) {
  root.replaceChildren(h('section', { class: 'panel stack' },
    h('h1', {}, 'Fale com o criador'),
    h('p', { class: 'muted' }, 'Termine sua carta para falar com o criador.'),
    h('a', { class: 'btn btn--primary btn--block', href: '/app/onboarding.html' }, 'Terminar minha carta')));
} else {
  const counter = (input, max) => {
    const out = h('small', { class: 'field-hint' });
    const update = () => { out.textContent = `${input.value.length}/${max}`; };
    input.addEventListener('input', update);
    update();
    return out;
  };
  const subject = h('input', { id: 'f-subject', name: 'subject', maxlength: String(CONTACT_LIMITS.subject), autocomplete: 'off', required: true });
  const body = h('textarea', { id: 'f-body', name: 'body', rows: '6', maxlength: String(CONTACT_LIMITS.body), required: true });
  const subjectError = h('p', { class: 'field-error', role: 'alert' });
  const bodyError = h('p', { class: 'field-error', role: 'alert' });
  const submit = h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Enviar');
  const form = h('form', { class: 'stack', novalidate: true },
    h('label', { for: 'f-subject' }, 'Assunto'), subject, counter(subject, CONTACT_LIMITS.subject), subjectError,
    h('label', { for: 'f-body' }, 'Mensagem'), body, counter(body, CONTACT_LIMITS.body), bodyError,
    submit);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errors = validateContact({ subject: subject.value, body: body.value });
    subjectError.textContent = errors.subject ?? '';
    bodyError.textContent = errors.body ?? '';
    if (errors.subject || errors.body) return;
    submit.disabled = true;
    try {
      await sendContactMessage({ subject: subject.value.trim(), body: body.value.trim() });
      showToast('Mensagem enviada! O Nicolas recebe no e-mail.', 'success');
      form.reset();
      subject.dispatchEvent(new Event('input'));
      body.dispatchEvent(new Event('input'));
    } catch (err) {
      console.error('[VarzeaPro:contact]', err);
      bodyError.textContent = translateError(err);
    } finally {
      submit.disabled = false;
    }
  });
  root.replaceChildren(h('section', { class: 'panel stack' },
    h('h1', {}, 'Fale com o criador'),
    h('p', { class: 'muted' }, `Ideia, crítica ou parceria: a mensagem chega no e-mail do Nicolas. Até ${CONTACT_LIMITS.perDay} mensagens por dia.`),
    form));
}
```

Confira que `textarea` tem estilo e altura de toque em `base.css`; se não tiver, use as mesmas classes que o formulário de perfil usa para `bio`.

- [ ] **Step 5: Conferir**

Run: `npm test` e `node --check` nos JS novos.
Expected: PASS e sem saída.

Abra `sobre.html` com um servidor local temporário e o Chrome headless a 1280 px e num iframe de 375 px: textos fixos visíveis, sem rolagem horizontal. Não commite páginas temporárias; pare o servidor.

- [ ] **Step 6: Commit**

```bash
git add sobre.html assets/js/pages/sobre.js app/contato.html assets/js/pages/contato.js index.html assets/css/components.css
git commit -m "feat: add Sobre o VP page and contact with the founder"
```

---

### Task 5: Mensagens de contato no painel master

**Files:**
- Modify: `app/master.html`, `assets/js/pages/master.js`

**Interfaces:**
- Consumes: `listContactMessages(limit)` (Tarefa 2).

- [ ] **Step 1: HTML**

Em `app/master.html`, depois da seção "Últimas ações", acrescente:

```html
    <section class="panel stack" id="contato">
      <h2>Mensagens de contato</h2>
      <ul class="contact-list" id="contact-list"></ul>
    </section>
```

- [ ] **Step 2: JS**

Em `assets/js/pages/master.js`, importe `listContactMessages` e acrescente, no mesmo estilo da carga do audit log:

```js
async function loadContacts() {
  const list = document.querySelector('#contact-list');
  list.setAttribute('aria-busy', 'true');
  try {
    const rows = await listContactMessages(20);
    list.replaceChildren(...(rows.length
      ? rows.map((m) => h('li', { class: 'contact-item' },
        h('details', {},
          h('summary', {},
            h('strong', {}, m.subject), ' · ',
            m.profile ? h('a', { href: `/app/jogador.html?u=${encodeURIComponent(m.profile.username)}` }, `@${m.profile.username}`) : 'conta removida',
            ' · ', new Date(m.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })),
          h('p', { class: 'contact-item__body' }, m.body))))
      : [h('li', { class: 'muted' }, 'Nenhuma mensagem ainda.')]));
  } catch (err) {
    notifyError(err, 'contact-list');
    list.replaceChildren(h('li', { class: 'muted' }, 'Não deu para carregar as mensagens.'));
  } finally {
    list.removeAttribute('aria-busy');
  }
}
loadContacts();
```

Em `components.css`: `.contact-item__body { white-space: pre-wrap; margin: 8px 0 0; }` e `.contact-item summary { min-height: 44px; cursor: pointer; }`.

- [ ] **Step 3: Conferir e commitar**

Run: `npm test` e `node --check assets/js/pages/master.js`.

```bash
git add app/master.html assets/js/pages/master.js assets/css/components.css
git commit -m "feat: list contact messages in the master panel"
```

---

### Task 6: Apps Script, SMTP, modelos de e-mail, README e checklist

**Files:**
- Modify: `apps-script/avisos-email.gs`, `docs/setup.md`, `docs/checklist-manual.md`, `README.md`
- Create: `docs/email-templates/confirmacao.html`, `docs/email-templates/recuperacao.html`

- [ ] **Step 1: Apps Script**

Em `mensagem_`, antes de `default:`:

```js
    case 'contact_message':
      return {
        assunto: 'Contato no VP: ' + p.subject,
        texto: '@' + p.username + ' (' + p.nickname + ') mandou uma mensagem:\n\n' + p.body,
        link: APP_URL + '/app/master.html#contato',
        replyTo: p.reply_to,
      };
```

Em `enviarAvisos`, na chamada `MailApp.sendEmail({...})`, acrescente `replyTo: msg.replyTo || undefined,`. Confira o formato atual do objeto (`to`, `subject`, `name`, `body`/`htmlBody`) e só acrescente a chave.

Rode `node --check` numa cópia `.js` do arquivo, fora do repositório.

- [ ] **Step 2: Modelos de e-mail**

`docs/email-templates/confirmacao.html` e `docs/email-templates/recuperacao.html`: HTML simples para e-mail (estilos inline são permitidos aqui), fundo `#05060C`, texto claro, título em ciano `#00E5FF`, botão com fundo `#00E5FF` e texto `#05060C`, logo em texto "VP". Variáveis do Supabase:
- confirmação: título "Confirme seu e-mail", texto "Falta um passo para criar sua carta no VarzeaPro.", botão "Confirmar e-mail" com `href="{{ .ConfirmationURL }}"`;
- recuperação: título "Nova senha", texto "Alguém pediu para trocar a senha da sua conta no VarzeaPro. Se foi você, toque no botão. Se não foi, ignore este e-mail.", botão "Criar nova senha" com `href="{{ .ConfirmationURL }}"`.

Rodapé dos dois: "VarzeaPro · a várzea num só lugar".

- [ ] **Step 3: `docs/setup.md`**

Acrescente a seção "SMTP (Gmail)" com os passos da spec 5.2 (verificação em duas etapas, senha de app "VarzeaPro Supabase", Supabase → Authentication → Emails → SMTP Settings com host `smtp.gmail.com`, porta `465`, usuário e remetente com o Gmail master, nome "VarzeaPro"; Rate Limits; Email Templates com os arquivos de `docs/email-templates/`, assuntos "Confirme seu e-mail no VarzeaPro" e "Sua nova senha no VarzeaPro"). No fim da seção 8, um parágrafo "Atualização (Lançamento 1)": substituir o `avisos-email.gs` no Apps Script, que passa a mandar as mensagens de contato com Reply-To.

- [ ] **Step 4: Checklist**

Em `docs/checklist-manual.md`, antes de `## Modo Deus`:

```markdown
## Lançamento 1
- [ ] SMTP: "Esqueci minha senha" com uma conta iCloud de teste; o e-mail chega em português, com a cara do VP, e o link abre a tela de nova senha.
- [ ] Cadastro novo recebe o e-mail "Confirme seu e-mail" em português.
- [ ] Ao entrar no app, o pop-up "Bem-vindo ao VP" abre com a data e a lista de novidades; Esc e clique fora não fecham.
- [ ] "Ciente" fecha o pop-up; só depois disso o sino mostra "Novidades da versão 2026.10.19: Bem-vindo ao VP"; tocar no aviso abre a página Novidades.
- [ ] Recarregar a página e entrar em outro aparelho com a mesma conta: o pop-up não volta.
- [ ] Menu do avatar: "Novidades", "Sobre o VP" e "Fale com o criador".
- [ ] `/sobre.html` sem login: textos completos, sua foto no bloco do criador, "Entrar" e "Criar minha carta" no topo; "Falar com o criador" leva ao login e volta para o contato.
- [ ] `/sobre.html` logado: "Voltar ao app" no topo.
- [ ] Rodapé da landing tem "Sobre o VP".
- [ ] Contato: mandar uma mensagem; toast "Mensagem enviada!"; o master recebe o aviso no sino e o e-mail "Contato no VP: ..." em até 15 minutos; "Responder" no Gmail vai para o e-mail de quem mandou.
- [ ] A 4ª mensagem no mesmo dia mostra "Você já mandou 3 mensagens hoje. Tente amanhã."
- [ ] Painel master → "Mensagens de contato" lista as mensagens com @username e data; o texto abre ao tocar.
- [ ] Tudo a 375 px sem rolagem horizontal; console sem erro de CSP.
```

Na linha "Produção", acrescente `0011` e o teste `011` depois de `010`.

- [ ] **Step 5: README**

Em `README.md`:
- em "O que já funciona", acrescente: "**Sobre o VP e contato:** página pública com a proposta e o criador, contato direto por e-mail e novidades a cada versão.";
- em "Atualizações", na linha de 2026-10-19, acrescente "Lançamento 1: Sobre o VP, contato com o criador e novidades (migração `0011`)".

- [ ] **Step 6: Conferir e commitar**

Run: `npm test`
Expected: PASS.

```bash
git add apps-script/avisos-email.gs docs/email-templates/confirmacao.html docs/email-templates/recuperacao.html docs/setup.md docs/checklist-manual.md README.md
git commit -m "docs: add launch checklist, SMTP setup and email templates"
```

- [ ] **Step 7: Entrega (controlador)**

Com `0011` e `011` confirmados pelo usuário: entregar o Apps Script novo (área de transferência), guiar o SMTP e os modelos de e-mail, pedir o push do commit revisado e guiar o checklist "Lançamento 1".


---

### Task 7: Busca de jogador enquanto digita

Pedido do usuário depois da spec: todo campo de adicionar alguém por @username mostra sugestões enquanto a pessoa digita.

**Files:**
- Create: `assets/js/components/player-search.js`, `assets/js/lib/player-search.js`, `tests/player-search.test.js`
- Modify: `assets/js/core/api.js`, `assets/js/pages/local.js` (operadores), `assets/js/pages/reserva.js` (convidados), `assets/js/pages/time.js` (incluir jogador), `assets/css/components.css`

**Interfaces:**
- Consumes: RPC `search_players(p_query, p_limit)` (Tarefa 1).
- Produces:
  - `core/api.js`: `searchPlayers(query, limit = 6) → Promise<Array<{ id, username, nickname, avatar_url }>>`;
  - `lib/player-search.js`: `normalizeQuery(raw) → string` (tira espaços e `@`, minúsculas); `shouldSearch(raw) → boolean` (2+ caracteres depois de normalizar); `SEARCH_DEBOUNCE_MS = 200`;
  - `components/player-search.js`: `attachPlayerSearch(input, { onPick } = {}) → { destroy() }`. Transforma o `input` num combobox acessível: lista de sugestões abaixo dele, setas ↑/↓ movem a seleção, Enter escolhe, Esc fecha, toque escolhe. Escolher preenche o input com `@username` e chama `onPick(player)`.

- [ ] **Step 1: Testes que falham (`tests/player-search.test.js`)**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeQuery, shouldSearch } from '../assets/js/lib/player-search.js';

test('normalizeQuery: tira @, espaços e maiúsculas', () => {
  assert.equal(normalizeQuery('  @Rui '), 'rui');
  assert.equal(normalizeQuery(''), '');
});

test('shouldSearch: a partir de 2 letras', () => {
  assert.equal(shouldSearch('@r'), false);
  assert.equal(shouldSearch('ru'), true);
});
```

Run `npm test` e veja falhar.

- [ ] **Step 2: Implementar**

`assets/js/lib/player-search.js`:

```js
// Regras da busca de jogador enquanto digita. O banco aplica o mínimo de 2 letras em public.search_players (0011).
export const SEARCH_DEBOUNCE_MS = 200;

export function normalizeQuery(raw = '') {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function shouldSearch(raw) {
  return normalizeQuery(raw).length >= 2;
}
```

`assets/js/core/api.js`:

```js
export async function searchPlayers(query, limit = 6) {
  return unwrap(await supabase.rpc('search_players', { p_query: query, p_limit: limit })) ?? [];
}
```

`assets/js/components/player-search.js`, com estes requisitos (código no padrão `h()` do projeto):
- No `input`: `autocomplete="off"`, `autocapitalize="none"`, `autocorrect="off"`, `spellcheck="false"` (desliga a correção do sistema, que hoje cobre o campo), `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls` apontando para a lista.
- Lista `ul[role=listbox]` abaixo do input (envolva o input num `span.player-search` com `position: relative`); cada `li[role=option]` com avatar 32 px (`avatar_url` ou o placeholder `/assets/img/avatar-placeholder.svg`), apelido em negrito e `@username`; alvo de toque ≥ 44 px; item ativo com `aria-selected="true"` e `aria-activedescendant` no input.
- Ao digitar: se `!shouldSearch`, fecha a lista; senão, depois de `SEARCH_DEBOUNCE_MS`, chama `searchPlayers(normalizeQuery(value))`. Descarte respostas antigas (contador de sequência). Sem resultados: um item desabilitado "Nenhum jogador encontrado".
- Erro de rede: fecha a lista e registra `console.error('[VarzeaPro:player-search]', err)`; o formulário continua funcionando com o @ digitado.
- Escolher: input recebe `@${username}`, lista fecha, `onPick(player)`. Enter sem item ativo não intercepta (o envio do formulário segue normal).
- Clique fora fecha. `destroy()` remove os ouvintes.

CSS em `components.css`:

```css
/* Busca de jogador */
.player-search { position: relative; display: block; flex: 1; }
.player-search__list {
  position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 20;
  margin: 0; padding: 4px; list-style: none;
  background: var(--surface-solid); border: 1px solid rgba(0, 229, 255, .3);
  max-height: 320px; overflow-y: auto;
}
.player-search__item { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 6px 8px; cursor: pointer; }
.player-search__item[aria-selected="true"], .player-search__item:hover { background: rgba(0, 229, 255, .12); }
.player-search__item img { width: 32px; height: 32px; border-radius: 50%; object-fit: cover; flex: none; }
.player-search__item small { display: block; color: var(--muted); }
```

Confira os nomes dos tokens em `tokens.css` (`--surface-solid`, `--muted`) e ajuste.

- [ ] **Step 3: Ligar nos três formulários**

- `local.js` `operatorsSection()`: depois de montar o `form`, `attachPlayerSearch(form.elements.namedItem('username'))`.
- `reserva.js` `guestForm(res)`: `attachPlayerSearch(input)`.
- `time.js` formulário "Incluir jogador" (perto da linha 166): `attachPlayerSearch(<input do username>)`.

O envio continua igual: o valor do input vai para o RPC de sempre. Se o layout `inline-form` quebrar com o `span.player-search`, ajuste o CSS para o span ocupar o espaço do input.

- [ ] **Step 4: Conferir**

Run: `npm test` e `node --check` nos JS alterados. Expected: PASS.

Verificação visual com página temporária e Chrome headless (lista aberta com 3 itens falsos, a 375 px). Não commite páginas temporárias; pare servidores.

- [ ] **Step 5: Commit**

```bash
git add assets/js/components/player-search.js assets/js/lib/player-search.js tests/player-search.test.js assets/js/core/api.js assets/js/pages/local.js assets/js/pages/reserva.js assets/js/pages/time.js assets/css/components.css
git commit -m "feat: suggest players while typing a username"
```

---

### Task 8: Pino do mapa pelo endereço

Pedido do usuário depois da spec: ao preencher CEP, rua e número no cadastro do local, o mapa coloca o pino no endereço.

**Files:**
- Create: `assets/js/lib/geocode.js`, `tests/geocode.test.js`
- Modify: `assets/js/pages/local.js` (formulário de endereço), `vercel.json` (CSP)

**Interfaces:**
- Produces: `lib/geocode.js`: `buildGeocodeUrls({ street, number, city, state, cep }) → string[]` (até 2 URLs, da mais precisa para a menos precisa); `parseNominatim(json) → { lat, lng } | null`; `geocodeAddress(address, fetchFn = fetch) → Promise<{ lat, lng, precise } | null>`; `GEOCODE_DEBOUNCE_MS = 1200`.

- [ ] **Step 1: Testes que falham (`tests/geocode.test.js`)**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGeocodeUrls, parseNominatim, geocodeAddress } from '../assets/js/lib/geocode.js';

const addr = { street: 'Rua Eurácio Maurício', number: '380', city: 'Guarulhos', state: 'SP', cep: '07260-070' };

test('buildGeocodeUrls: endereço completo primeiro, depois só o CEP', () => {
  const [full, cepOnly] = buildGeocodeUrls(addr);
  assert.match(full, /^https:\/\/nominatim\.openstreetmap\.org\/search\?/);
  const u = new URL(full);
  assert.equal(u.searchParams.get('street'), '380 Rua Eurácio Maurício');
  assert.equal(u.searchParams.get('city'), 'Guarulhos');
  assert.equal(u.searchParams.get('state'), 'SP');
  assert.equal(u.searchParams.get('countrycodes'), 'br');
  assert.equal(u.searchParams.get('format'), 'jsonv2');
  assert.equal(new URL(cepOnly).searchParams.get('postalcode'), '07260-070');
});

test('buildGeocodeUrls: sem rua não busca endereço completo', () => {
  assert.equal(buildGeocodeUrls({ cep: '07260070' }).length, 1);
  assert.deepEqual(buildGeocodeUrls({}), []);
});

test('parseNominatim: lê o primeiro resultado', () => {
  assert.deepEqual(parseNominatim([{ lat: '-23.45', lon: '-46.53' }]), { lat: -23.45, lng: -46.53 });
  assert.equal(parseNominatim([]), null);
  assert.equal(parseNominatim(null), null);
});

test('geocodeAddress: cai para o CEP quando o endereço completo não acha', async () => {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    const body = calls.length === 1 ? [] : [{ lat: '-23.4', lon: '-46.5' }];
    return { ok: true, json: async () => body };
  };
  assert.deepEqual(await geocodeAddress(addr, fetchFn), { lat: -23.4, lng: -46.5, precise: false });
  assert.equal(calls.length, 2);
});

test('geocodeAddress: falha de rede devolve null', async () => {
  const fetchFn = async () => { throw new Error('offline'); };
  assert.equal(await geocodeAddress(addr, fetchFn), null);
});
```

Run `npm test` e veja falhar.

- [ ] **Step 2: Implementar `assets/js/lib/geocode.js`**

```js
// Endereço → coordenadas pelo Nominatim (OpenStreetMap). Uso gratuito: no máximo 1 busca por segundo.
// Falha nunca trava o cadastro: devolve null e o dono marca o pino à mão.
const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
export const GEOCODE_DEBOUNCE_MS = 1200;
const MIN_INTERVAL_MS = 1100;
let lastCall = 0;

const clean = (v) => String(v ?? '').trim();

function url(params) {
  const search = new URLSearchParams({ format: 'jsonv2', limit: '1', countrycodes: 'br', ...params });
  return `${ENDPOINT}?${search}`;
}

export function buildGeocodeUrls({ street, number, city, state, cep } = {}) {
  const urls = [];
  if (clean(street) && clean(city)) {
    urls.push(url({
      street: [clean(number), clean(street)].filter(Boolean).join(' '),
      city: clean(city), state: clean(state), ...(clean(cep) ? { postalcode: clean(cep) } : {}),
    }));
  }
  if (clean(cep)) urls.push(url({ postalcode: clean(cep) }));
  return urls;
}

export function parseNominatim(json) {
  const first = Array.isArray(json) ? json[0] : null;
  if (!first) return null;
  const lat = Number(first.lat);
  const lng = Number(first.lon);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

async function throttle() {
  const wait = lastCall + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastCall = Date.now();
}

export async function geocodeAddress(address, fetchFn = fetch) {
  const urls = buildGeocodeUrls(address);
  const precise = Boolean(clean(address?.street) && clean(address?.city));
  for (const [i, u] of urls.entries()) {
    try {
      if (fetchFn === fetch) await throttle();
      const response = await fetchFn(u, { headers: { 'Accept-Language': 'pt-BR' } });
      if (!response.ok) continue;
      const point = parseNominatim(await response.json());
      if (point) return { ...point, precise: precise && i === 0 };
    } catch {
      return null;
    }
  }
  return null;
}
```

- [ ] **Step 3: Ligar no formulário (`local.js`)**

No formulário de endereço (perto de `fillFromCep`):
- importe `geocodeAddress` e `GEOCODE_DEBOUNCE_MS`;
- crie `scheduleGeocode()`: com debounce de `GEOCODE_DEBOUNCE_MS`, lê `street`, `number`, `city`, `state` e `cep` do `form`; só busca se houver rua e cidade, ou CEP com 8 números; descarta respostas antigas (contador de sequência);
  - achou e `precise`: `pinHandle?.moveTo(point)` e `pinStatus.textContent = 'Pino colocado no endereço. Arraste se precisar ajustar.'`;
  - achou e não `precise`: `pinHandle?.moveTo(point)` e `pinStatus.textContent = 'Não achamos o número exato. Confira o pino e arraste se precisar.'`;
  - não achou: `pinStatus.textContent = 'Não achamos esse endereço no mapa. Marque o pino à mão.'`;
- chame `scheduleGeocode()` nos eventos `input` dos campos `street`, `number`, `city`, `state` e `cep`, e no fim de `fillFromCep()` quando o CEP preencher o endereço;
- não rode quando o formulário estiver travado (`locked`).

`moveTo` já chama `onChange`, então o pino entra no formulário como se o dono tivesse clicado no mapa. O pino continua arrastável e "Usar minha localização" continua funcionando; uma nova edição do endereço reposiciona o pino.

- [ ] **Step 4: CSP (`vercel.json`)**

No `connect-src` do `Content-Security-Policy`, acrescente `https://nominatim.openstreetmap.org` depois de `https://viacep.com.br`. Se algum teste em `tests/` conferir o texto da CSP, atualize-o.

- [ ] **Step 5: Conferir**

Run: `npm test` e `node --check assets/js/lib/geocode.js assets/js/pages/local.js`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add assets/js/lib/geocode.js tests/geocode.test.js assets/js/pages/local.js vercel.json
git commit -m "feat: place the venue pin from the typed address"
```
