# Fase 2.5 · Parte 3: banco, API e validação (Tarefa 7)

Leia antes `00-overview.md` (Global Constraints e Esclarecimentos).

---

### Task 7: Número da camisa e ajustes do avatar no banco

**Files:**
- Create: `supabase/migrations/0006_profile_avatar.sql`
- Create: `supabase/tests/006_profile_avatar_test.sql`
- Modify: `assets/js/core/errors.js` (duas mensagens)
- Modify: `assets/js/core/api.js` (`PUBLIC_COLUMNS` e `EDITABLE_FIELDS`)
- Modify: `assets/js/lib/validate.js` (`validateShirtNumber` e o uso dentro de `validateBasics`)
- Test: `tests/errors.test.js`, `tests/validate.test.js`

**Interfaces:**
- Produces:
  - Colunas `profiles.shirt_number smallint null` e `profiles.avatar_config jsonb null`.
  - Erros `VP_SHIRT_NUMBER` e `VP_AVATAR_CONFIG`, levantados pelo gatilho `profiles_check_avatar`.
  - `validateShirtNumber(n: number | null | undefined): string | null`. `validateBasics` passa a devolver `errors.shirt_number` quando `values.shirt_number` vier inválido.
  - `EDITABLE_FIELDS` inclui `shirt_number` e `avatar_config`; `PUBLIC_COLUMNS` inclui `shirt_number`.

**Ordem importa:** `PUBLIC_COLUMNS` entra em todo `select` de perfil público. Se a mudança da API chegar à Vercel antes de a coluna existir, perfis e elencos quebram. Por isso esta tarefa tem um ponto de parada (Step 4): o usuário roda a migração e o teste SQL, e só depois a API muda.

- [ ] **Step 1: Escrever a migração**

`supabase/migrations/0006_profile_avatar.sql`:

```sql
-- VarzeaPro · 0006 · Número da camisa e ajustes do avatar gerado (Fase 2.5).

alter table public.profiles
  add column if not exists shirt_number smallint,
  add column if not exists avatar_config jsonb;

-- Gatilho próprio para não reescrever profiles_before_write (Fase 1).
create or replace function public.profiles_check_avatar()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.shirt_number is not null and (new.shirt_number < 1 or new.shirt_number > 99) then
    raise exception 'VP_SHIRT_NUMBER';
  end if;
  if new.avatar_config is not null
     and (jsonb_typeof(new.avatar_config) <> 'object' or octet_length(new.avatar_config::text) > 2048) then
    raise exception 'VP_AVATAR_CONFIG';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_check_avatar on public.profiles;
create trigger profiles_check_avatar
  before insert or update of shirt_number, avatar_config on public.profiles
  for each row execute function public.profiles_check_avatar();
```

- [ ] **Step 2: Escrever o teste SQL**

`supabase/tests/006_profile_avatar_test.sql`:

```sql
-- VarzeaPro · Testes do número da camisa e do avatar gerado (0006). Rode no SQL Editor depois de 0006.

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

grant usage on schema vp_test to authenticated;
grant execute on all functions in schema vp_test to authenticated;

-- A edita o próprio perfil; B é outro jogador.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000601', 'authenticated', 'authenticated', 'a6@teste.varzeapro', '{"full_name":"Avatar A","accepted_terms":"true"}', '{}', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000602', 'authenticated', 'authenticated', 'b6@teste.varzeapro', '{"full_name":"Avatar B","accepted_terms":"true"}', '{}', now(), now(), now());

select vp_test.as_user('00000000-0000-4000-a000-000000000601');
select vp_test.expect_error($q$update public.profiles set shirt_number = 0 where id = auth.uid()$q$, 'VP_SHIRT_NUMBER', 'S1 número 0');
select vp_test.expect_error($q$update public.profiles set shirt_number = 100 where id = auth.uid()$q$, 'VP_SHIRT_NUMBER', 'S2 número 100');
select vp_test.expect_rows($q$update public.profiles set shirt_number = 7 where id = auth.uid()$q$, 1, 'S3 número 7');
select vp_test.expect_rows($q$update public.profiles set shirt_number = null where id = auth.uid()$q$, 1, 'S4 número nulo');
select vp_test.expect_error($q$update public.profiles set avatar_config = '[1]'::jsonb where id = auth.uid()$q$, 'VP_AVATAR_CONFIG', 'S5 config que não é objeto');
select vp_test.expect_error($q$update public.profiles set avatar_config = jsonb_build_object('x', repeat('a', 2100)) where id = auth.uid()$q$, 'VP_AVATAR_CONFIG', 'S6 config maior que 2048 bytes');
select vp_test.expect_rows($q$update public.profiles set avatar_config = '{"skin":"#D29A6E","hair":"curto","number":10}'::jsonb, shirt_number = 10 where id = auth.uid()$q$, 1, 'S7 config pequeno e número');
select vp_test.expect_rows($q$update public.profiles set shirt_number = 9 where id = '00000000-0000-4000-a000-000000000602'$q$, 0, 'S8 A não altera o número de B');

select vp_test.as_admin();
do $$ begin
  if (select shirt_number from public.profiles where id = '00000000-0000-4000-a000-000000000602') is not null then
    raise exception 'FAIL S9 número de B mudou';
  end if;
  if (select avatar_config->>'hair' from public.profiles where id = '00000000-0000-4000-a000-000000000601') <> 'curto'
     or (select shirt_number from public.profiles where id = '00000000-0000-4000-a000-000000000601') <> 10 then
    raise exception 'FAIL S10 config e número de A não salvaram';
  end if;
end $$;

-- Limpeza
delete from auth.users where id::text like '00000000-0000-4000-a000-0000000006%';
drop schema vp_test cascade;

select 'OK: 006_profile_avatar_test passou' as resultado;
```

- [ ] **Step 3: Commit da migração e do teste**

```bash
git add supabase/migrations/0006_profile_avatar.sql supabase/tests/006_profile_avatar_test.sql
git commit -m "feat: add shirt number and avatar config columns to profiles

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Pode ir para a `main` (é só SQL; a Vercel não executa nada disso).

- [ ] **Step 4: PONTO DE PARADA: o usuário aplica a migração**

Copie para a área de transferência e peça ao usuário para colar e rodar no SQL Editor do Supabase (projeto `aizyaoygqafvdyzdmobo`), um de cada vez:

```powershell
Get-Content -Raw -Encoding UTF8 supabase/migrations/0006_profile_avatar.sql | Set-Clipboard
```

Expected: "Success. No rows returned".

```powershell
Get-Content -Raw -Encoding UTF8 supabase/tests/006_profile_avatar_test.sql | Set-Clipboard
```

Expected: uma linha `OK: 006_profile_avatar_test passou`. Se aparecer `FAIL ...`, pare e investigue antes de seguir. Se o teste falhar no meio, rode `supabase/tests/cleanup.sql` antes de tentar de novo.

Confira também, sem login, que a coluna existe: um `GET` em `https://aizyaoygqafvdyzdmobo.supabase.co/rest/v1/profiles?select=shirt_number&limit=1` com a anon key de `assets/js/core/config.js` (headers `apikey` e `Authorization: Bearer`) devolve 200 (lista vazia, porque o anônimo não lê perfis) ou `42501`. Já `42703` ("column does not exist") significa que a migração não rodou.

Só continue depois de o usuário confirmar que os dois rodaram.

- [ ] **Step 5: Testes que falham (erros e validação)**

Em `tests/errors.test.js`, acrescente no fim:

```js
test('erros do avatar e do número da camisa', () => {
  assert.equal(translateError({ message: 'VP_SHIRT_NUMBER' }), 'O número da camisa vai de 1 a 99.');
  assert.equal(translateError({ code: 'P0001', message: 'VP_AVATAR_CONFIG' }), 'Não deu para salvar o avatar. Tente de novo.');
});
```

Em `tests/validate.test.js`, acrescente `validateShirtNumber` ao import de `../assets/js/lib/validate.js` e, no fim:

```js
test('validateShirtNumber aceita vazio e inteiros de 1 a 99', () => {
  assert.equal(validateShirtNumber(null), null);
  assert.equal(validateShirtNumber(undefined), null);
  assert.equal(validateShirtNumber(1), null);
  assert.equal(validateShirtNumber(99), null);
  for (const bad of [0, 100, 7.5, -3]) assert.match(validateShirtNumber(bad), /1 a 99/, String(bad));
});

test('validateBasics aponta número da camisa inválido', () => {
  assert.ok(isEmpty(validateBasics({ ...validBasics, shirt_number: 10 }, TODAY)));
  assert.ok(isEmpty(validateBasics({ ...validBasics, shirt_number: null }, TODAY)));
  assert.match(validateBasics({ ...validBasics, shirt_number: 100 }, TODAY).shirt_number, /1 a 99/);
});
```

Run: `node --test tests/errors.test.js tests/validate.test.js`
Expected: FAIL (mensagens e `validateShirtNumber` não existem).

- [ ] **Step 6: Implementar**

`assets/js/core/errors.js`, dentro de `MESSAGES`, depois de `VP_TEAM_DISSOLVED`:

```js
  VP_SHIRT_NUMBER: 'O número da camisa vai de 1 a 99.',
  VP_AVATAR_CONFIG: 'Não deu para salvar o avatar. Tente de novo.',
```

`assets/js/lib/validate.js`, logo antes de `export function validateBasics`:

```js
export function validateShirtNumber(n) {
  if (n == null) return null;
  return Number.isInteger(n) && n >= 1 && n <= 99 ? null : 'O número da camisa vai de 1 a 99.';
}
```

e, dentro de `validateBasics`, logo antes de `return errors;`:

```js
  const shirtError = validateShirtNumber(values.shirt_number);
  if (shirtError) errors.shirt_number = shirtError;
```

`assets/js/core/api.js`:

```js
const PUBLIC_COLUMNS = [
  'id', 'username', 'full_name', 'nickname', 'region_id', 'neighborhood', 'position', 'foot', 'height_cm',
  'bio', 'avatar_url', 'attr_pac', 'attr_sho', 'attr_pas', 'attr_dri', 'attr_def', 'attr_phy',
  'overall', 'xp', 'level', 'shirt_number', 'created_at',
].join(',');

export const EDITABLE_FIELDS = [
  'username', 'full_name', 'nickname', 'birth_date', 'region_id', 'neighborhood', 'position', 'foot',
  'height_cm', 'bio', 'avatar_url', 'attr_pac', 'attr_sho', 'attr_pas', 'attr_dri', 'attr_def', 'attr_phy',
  'email_notifications', 'shirt_number', 'avatar_config',
];
```

- [ ] **Step 7: Rodar e ver passar**

Run: `npm test`
Expected: PASS em tudo.

- [ ] **Step 8: Commit e entrega**

```bash
git add assets/js/core/errors.js assets/js/core/api.js assets/js/lib/validate.js tests/errors.test.js tests/validate.test.js
git commit -m "feat: expose shirt number in profile API and validate it

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md` (a migração já rodou no Step 4). Em produção, abra `/jogador/{username}` de algum jogador e um `/time/{slug}`: devem carregar normalmente, sem erro no console.
