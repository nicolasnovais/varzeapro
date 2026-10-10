# Parte 1: Bibliotecas puras (Tarefas 1 e 2)

Funções sem DOM nem Supabase, em `assets/js/lib/`. Rodam no navegador e no `node --test`. Rode `npm test` na raiz do projeto.

---

### Task 1: Regras de time, validação e escudo gerado

**Files:**
- Create: `assets/js/lib/team.js`
- Create: `assets/js/lib/crest.js`
- Modify: `assets/js/lib/validate.js` (novo `validateTeam` no fim do arquivo)
- Test: `tests/team.test.js`, `tests/crest.test.js`, `tests/validate.test.js`

**Interfaces:**
- Produces (`lib/team.js`):
  - `MODALITIES: { campo|society|futsal: { label: string, min: number, max: number } }`
  - `ROLE_LABELS: { captain: 'Capitão', vice: 'Vice-capitão', player: 'Jogador' }`
  - `DEFAULT_COLORS: { primary: '#00FF87', secondary: '#0B0F1A' }`
  - `rosterMax(modality: string): number` (0 se desconhecida)
  - `slugify(name: string): string` (mesma regra de `public.slugify` no banco)
  - `normalizeTag(raw): string`, `normalizeColor(raw): string`
- Produces (`lib/validate.js`): `validateTeam(values, today = new Date()): { [campo]: mensagem }`. `values` tem `name, tag, modality, region_id, neighborhood, founded_year (int|null), color_primary, color_secondary`, já normalizados.
- Produces (`lib/crest.js`):
  - `DARK_INK = '#0B0F1A'`, `LIGHT_INK = '#FFFFFF'`
  - `contrastRatio(a: hex, b: hex): number`, `inkFor(background: hex): hex`
  - `crestModel(team): { primary, secondary, ink, tag }`
  - `CREST_SHIELD_PATH`, `CREST_STRIPE_PATH` (strings de path SVG num `viewBox="0 0 100 100"`)

- [ ] **Step 1: Escrever os testes que falham**

`tests/team.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODALITIES, rosterMax, slugify, normalizeTag, normalizeColor } from '../assets/js/lib/team.js';

test('MODALITIES tem limites da spec', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(MODALITIES).map(([k, v]) => [k, [v.min, v.max]])),
    { campo: [11, 30], society: [7, 20], futsal: [5, 15] });
});

test('rosterMax devolve 0 para modalidade desconhecida', () => {
  assert.equal(rosterMax('society'), 20);
  assert.equal(rosterMax('toString'), 0);
  assert.equal(rosterMax(undefined), 0);
});

// Os mesmos casos estão em supabase/tests/003_teams_schema_test.sql.
test('slugify tira acentos, símbolos e limita a 40 caracteres', () => {
  assert.equal(slugify('Unidos da Vila Galvão'), 'unidos-da-vila-galvao');
  assert.equal(slugify('  E.C. São João!! '), 'e-c-sao-joao');
  assert.equal(slugify('Açúcar & Café FC'), 'acucar-cafe-fc');
  assert.equal(slugify('---'), '');
  assert.equal(slugify('a'.repeat(39) + ' bc'), 'a'.repeat(39));
  assert.equal(slugify('x'.repeat(45)).length, 40);
});

test('normalizeTag e normalizeColor deixam em maiúsculas sem espaços', () => {
  assert.equal(normalizeTag(' cor '), 'COR');
  assert.equal(normalizeColor(' #00ff87 '), '#00FF87');
  assert.equal(normalizeTag(null), '');
});
```

`tests/crest.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, inkFor, crestModel, DARK_INK, LIGHT_INK } from '../assets/js/lib/crest.js';

test('contrastRatio entre preto e branco é 21', () => {
  assert.equal(Math.round(contrastRatio('#000000', '#FFFFFF')), 21);
  assert.equal(contrastRatio('#FFFFFF', '#FFFFFF'), 1);
});

test('inkFor escolhe a sigla com mais contraste', () => {
  assert.equal(inkFor('#00FF87'), DARK_INK);
  assert.equal(inkFor('#FFFFFF'), DARK_INK);
  assert.equal(inkFor('#0B0F1A'), LIGHT_INK);
  assert.equal(inkFor('#B00020'), LIGHT_INK);
});

test('crestModel usa as cores do time e calcula a tinta', () => {
  assert.deepEqual(crestModel({ tag: 'COR', color_primary: '#ffffff', color_secondary: '#000000' }),
    { primary: '#FFFFFF', secondary: '#000000', ink: DARK_INK, tag: 'COR' });
});

test('crestModel cai nos padrões com dados inválidos', () => {
  assert.deepEqual(crestModel({ tag: 'x1', color_primary: 'verde', color_secondary: null }),
    { primary: '#00FF87', secondary: '#0B0F1A', ink: DARK_INK, tag: 'VP' });
  assert.equal(crestModel(null).tag, 'VP');
});
```

Acrescente ao fim de `tests/validate.test.js` (e adicione `validateTeam` ao import do topo):
```js
const validTeam = {
  name: 'Unidos da Vila', tag: 'UNV', modality: 'society', region_id: 1, neighborhood: 'Vila Galvão',
  founded_year: 1998, color_primary: '#00FF87', color_secondary: '#0B0F1A',
};

test('validateTeam aceita time válido e opcionais vazios', () => {
  assert.deepEqual(validateTeam(validTeam, TODAY), {});
  assert.deepEqual(validateTeam({ ...validTeam, neighborhood: '', founded_year: null }, TODAY), {});
});

test('validateTeam aponta cada campo inválido', () => {
  const errors = validateTeam({
    name: 'AB', tag: 'Co1', modality: 'toString', region_id: null, neighborhood: 'x'.repeat(61),
    founded_year: 2027, color_primary: '#00ff8', color_secondary: 'preto',
  }, TODAY);
  assert.deepEqual(Object.keys(errors).sort(), [
    'color_primary', 'color_secondary', 'founded_year', 'modality', 'name', 'neighborhood', 'region_id', 'tag',
  ]);
  assert.match(errors.founded_year, /1900 e 2026/);
  assert.equal(validateTeam({ ...validTeam, founded_year: 1899 }, TODAY).founded_year !== undefined, true);
  assert.equal(validateTeam({ ...validTeam, name: 'x'.repeat(41) }, TODAY).name !== undefined, true);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL com `Cannot find module '.../lib/team.js'` e `validateTeam` não exportado.

- [ ] **Step 3: Implementar `assets/js/lib/team.js`**

```js
// Regras de time compartilhadas entre telas e testes. O banco repete as críticas.

export const MODALITIES = {
  campo: { label: 'Campo', min: 11, max: 30 },
  society: { label: 'Society', min: 7, max: 20 },
  futsal: { label: 'Futsal', min: 5, max: 15 },
};

export const ROLE_LABELS = { captain: 'Capitão', vice: 'Vice-capitão', player: 'Jogador' };

export const DEFAULT_COLORS = { primary: '#00FF87', secondary: '#0B0F1A' };

export function rosterMax(modality) {
  return Object.hasOwn(MODALITIES, modality ?? '') ? MODALITIES[modality].max : 0;
}

// Mesma regra de public.slugify no banco. Mantenha as duas iguais.
export function slugify(name) {
  const base = String(name ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base.slice(0, 40).replace(/-+$/, '');
}

export function normalizeTag(raw) {
  return String(raw ?? '').trim().toUpperCase();
}

export function normalizeColor(raw) {
  return String(raw ?? '').trim().toUpperCase();
}
```

- [ ] **Step 4: Implementar `validateTeam` em `assets/js/lib/validate.js`**

No topo, junto aos imports existentes:
```js
import { MODALITIES } from './team.js';
```

No fim do arquivo (o helper `lengthBetween` já existe no arquivo):
```js
const TAG_RE = /^[A-Z]{3}$/;
const COLOR_RE = /^#[0-9A-F]{6}$/;

export function validateTeam(values, today = new Date()) {
  const errors = {};
  const year = today.getFullYear();
  if (!lengthBetween(values.name, 3, 40)) errors.name = 'O nome do time precisa ter de 3 a 40 caracteres.';
  if (!TAG_RE.test(String(values.tag ?? ''))) errors.tag = 'A sigla tem 3 letras sem acento (ex.: COR).';
  if (!Object.hasOwn(MODALITIES, values.modality ?? '')) errors.modality = 'Escolha a modalidade.';
  if (!values.region_id) errors.region_id = 'Escolha a cidade.';
  if (values.neighborhood && String(values.neighborhood).trim().length > 60) errors.neighborhood = 'Use até 60 caracteres.';
  if (values.founded_year != null
      && !(Number.isInteger(values.founded_year) && values.founded_year >= 1900 && values.founded_year <= year)) {
    errors.founded_year = `Informe um ano entre 1900 e ${year}.`;
  }
  if (!COLOR_RE.test(String(values.color_primary ?? ''))) errors.color_primary = 'Escolha uma cor válida.';
  if (!COLOR_RE.test(String(values.color_secondary ?? ''))) errors.color_secondary = 'Escolha uma cor válida.';
  return errors;
}
```

- [ ] **Step 5: Implementar `assets/js/lib/crest.js`**

```js
// Escudo gerado: escudo na cor principal, faixa na secundária e sigla com o melhor contraste.
import { DEFAULT_COLORS } from './team.js';

export const DARK_INK = '#0B0F1A';
export const LIGHT_INK = '#FFFFFF';
export const CREST_SHIELD_PATH = 'M50 4 L92 16 V50 C92 75 73 91 50 98 C27 91 8 75 8 50 V16 Z';
export const CREST_STRIPE_PATH = 'M8 26 H92 V38 H8 Z';

const COLOR_RE = /^#[0-9A-F]{6}$/i;

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

export function inkFor(background) {
  return contrastRatio(background, DARK_INK) >= contrastRatio(background, LIGHT_INK) ? DARK_INK : LIGHT_INK;
}

export function crestModel(team) {
  const color = (value, fallback) => (COLOR_RE.test(value ?? '') ? value.toUpperCase() : fallback);
  const primary = color(team?.color_primary, DEFAULT_COLORS.primary);
  const secondary = color(team?.color_secondary, DEFAULT_COLORS.secondary);
  const tag = /^[A-Z]{3}$/.test(team?.tag ?? '') ? team.tag : 'VP';
  return { primary, secondary, ink: inkFor(primary), tag };
}
```

- [ ] **Step 6: Rodar e ver passar**

Run: `npm test`
Expected: PASS em todos os testes (os 27 antigos e os novos).

- [ ] **Step 7: Commit**

```bash
git add assets/js/lib/team.js assets/js/lib/crest.js assets/js/lib/validate.js tests/team.test.js tests/crest.test.js tests/validate.test.js
git commit -m "feat(lib): add team rules, team validation and crest model" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: URLs de time e convite, datas e texto dos avisos

**Files:**
- Modify: `assets/js/lib/url.js` (funções novas no fim)
- Create: `assets/js/lib/format.js`
- Create: `assets/js/lib/notifications.js`
- Test: `tests/url.test.js`, `tests/format.test.js`, `tests/notifications.test.js`

**Interfaces:**
- Produces (`lib/url.js`):
  - `teamSlugFromLocation(pathname, search): string|null` (lê `/time/{slug}` ou `?t=`)
  - `inviteCodeFromLocation(pathname, search): string|null` (lê `/convite/{codigo}` ou `?c=`)
  - `teamHref(slug): string` → `/app/time.html?t={slug}` (link interno, funciona local e na Vercel)
  - `teamShareUrl(origin, slug)` → `{origin}/time/{slug}`; `inviteUrl(origin, code)` → `{origin}/convite/{code}`
- Produces (`lib/format.js`): `formatDeadline(iso): string` (ex.: `12/10 às 18h05`), `timeAgo(iso, now = new Date()): string`, `isOpen(iso, now = new Date()): boolean`
- Produces (`lib/notifications.js`): `describeNotification(n): { text: string, href: string, canRespond: boolean }`
- Contrato do `payload` das notificações (o banco grava, a tela lê): `team_id`, `team_name`, `team_slug`, `actor` (username de quem agiu), `player` (username do jogador afetado), `new_team_name`, `refuse_until`, `reserved_until`, `approved` (bool), `is_vice` (bool), `request_id`.

- [ ] **Step 1: Escrever os testes que falham**

Acrescente a `tests/url.test.js` (e ajuste o import do topo para incluir `teamSlugFromLocation, inviteCodeFromLocation, teamHref, teamShareUrl, inviteUrl`):
```js
test('teamSlugFromLocation lê caminho bonito e query string', () => {
  assert.equal(teamSlugFromLocation('/time/unidos-fc', ''), 'unidos-fc');
  assert.equal(teamSlugFromLocation('/time/Unidos-FC/', ''), 'unidos-fc');
  assert.equal(teamSlugFromLocation('/app/time.html', '?t=vila-2'), 'vila-2');
  assert.equal(teamSlugFromLocation('/app/time.html', ''), null);
  assert.equal(teamSlugFromLocation('/time/a%2Fb', ''), null);
  assert.equal(teamSlugFromLocation('/time/%E0%A4%A', ''), null);
});

test('inviteCodeFromLocation aceita só o alfabeto do convite', () => {
  assert.equal(inviteCodeFromLocation('/convite/abcdefghjk', ''), 'ABCDEFGHJK');
  assert.equal(inviteCodeFromLocation('/app/convite.html', '?c=XYZ2345678'), 'XYZ2345678');
  assert.equal(inviteCodeFromLocation('/convite/ABCDEFGHI0', ''), null); // I e 0 são ambíguos
  assert.equal(inviteCodeFromLocation('/convite/CURTO', ''), null);
});

test('links de time e convite', () => {
  assert.equal(teamHref('unidos-fc'), '/app/time.html?t=unidos-fc');
  assert.equal(teamShareUrl('https://varzeapro.vercel.app', 'unidos-fc'), 'https://varzeapro.vercel.app/time/unidos-fc');
  assert.equal(inviteUrl('https://varzeapro.vercel.app', 'ABCDEFGHJK'), 'https://varzeapro.vercel.app/convite/ABCDEFGHJK');
});
```

`tests/format.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDeadline, timeAgo, isOpen } from '../assets/js/lib/format.js';

const NOW = new Date(2026, 9, 10, 12, 0, 0);
const ago = (ms) => new Date(NOW.getTime() - ms).toISOString();

test('formatDeadline mostra dia, mês e hora local', () => {
  assert.equal(formatDeadline(new Date(2026, 9, 12, 18, 5).toISOString()), '12/10 às 18h05');
});

test('timeAgo em faixas', () => {
  assert.equal(timeAgo(ago(30 * 1000), NOW), 'agora');
  assert.equal(timeAgo(ago(5 * 60 * 1000), NOW), 'há 5 min');
  assert.equal(timeAgo(ago(3 * 3600 * 1000), NOW), 'há 3 h');
  assert.equal(timeAgo(ago(26 * 3600 * 1000), NOW), 'há 1 dia');
  assert.equal(timeAgo(ago(5 * 86400 * 1000), NOW), 'há 5 dias');
  assert.match(timeAgo(ago(40 * 86400 * 1000), NOW), /^\d{2}\/\d{2}\/\d{4}$/);
  assert.equal(timeAgo(new Date(NOW.getTime() + 60000).toISOString(), NOW), 'agora');
});

test('isOpen compara com agora', () => {
  assert.equal(isOpen(new Date(NOW.getTime() + 1000).toISOString(), NOW), true);
  assert.equal(isOpen(ago(1000), NOW), false);
  assert.equal(isOpen(null, NOW), false);
});
```

`tests/notifications.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeNotification } from '../assets/js/lib/notifications.js';

const base = { team_id: 7, team_name: 'Unidos FC', team_slug: 'unidos-fc' };
const until = new Date(2026, 9, 12, 18, 5).toISOString();

test('inclusão mostra quem incluiu, prazo e permite responder', () => {
  const d = describeNotification({ type: 'team_inclusion', payload: { ...base, actor: 'ze', refuse_until: until } });
  assert.equal(d.text, '@ze incluiu você no Unidos FC. Você pode recusar até 12/10 às 18h05.');
  assert.equal(d.href, '/app/time.html?t=unidos-fc');
  assert.equal(d.canRespond, true);
});

test('pedido de entrada leva à gestão do time', () => {
  const d = describeNotification({ type: 'team_join_request', payload: { ...base, actor: 'beto' } });
  assert.equal(d.text, '@beto pediu para entrar no Unidos FC.');
  assert.equal(d.href, '/app/time.html?t=unidos-fc#gestao');
  assert.equal(d.canRespond, false);
});

test('cada tipo conhecido tem texto próprio', () => {
  const cases = {
    team_captaincy_received: 'Você agora é o capitão do Unidos FC.',
    team_player_transferred_out: '@beto foi incluído no Vila FC. A vaga dele no Unidos FC fica guardada até 12/10 às 18h05.',
    team_reservation_released: 'O Unidos FC liberou sua vaga. Se recusar a inclusão atual, você ficará sem time.',
    team_inclusion_refused: '@beto recusou entrar no Unidos FC e voltou ao time anterior, se tinha vaga guardada.',
    team_joined_by_invite: '@beto entrou no Unidos FC pelo link de convite.',
    team_removed: 'Você foi removido do Unidos FC.',
    team_dissolved: 'O Unidos FC foi dissolvido.',
  };
  for (const [type, text] of Object.entries(cases)) {
    const payload = { ...base, player: 'beto', new_team_name: 'Vila FC', reserved_until: until };
    assert.equal(describeNotification({ type, payload }).text, text, type);
  }
});

test('textos com variação', () => {
  assert.equal(describeNotification({ type: 'team_request_answered', payload: { ...base, approved: true } }).text,
    'Seu pedido para entrar no Unidos FC foi aceito.');
  assert.equal(describeNotification({ type: 'team_request_answered', payload: { ...base, approved: false } }).text,
    'Seu pedido para entrar no Unidos FC foi recusado.');
  assert.equal(describeNotification({ type: 'team_vice_changed', payload: { ...base, is_vice: true } }).text,
    'Você agora é vice-capitão do Unidos FC.');
  assert.equal(describeNotification({ type: 'team_vice_changed', payload: { ...base, is_vice: false } }).text,
    'Você deixou de ser vice-capitão do Unidos FC.');
});

test('tipo desconhecido e payload vazio não quebram', () => {
  assert.deepEqual(describeNotification({ type: 'outro', payload: null }),
    { text: 'Você tem um novo aviso.', href: '/app/notificacoes.html', canRespond: false });
  assert.equal(describeNotification({ type: 'team_removed', payload: {} }).href, '/app/times.html');
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL com `teamSlugFromLocation` não exportado e `Cannot find module` para `format.js` e `notifications.js`.

- [ ] **Step 3: Implementar as funções novas em `assets/js/lib/url.js`**

No fim do arquivo:
```js
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const INVITE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$/;

function fromPathOrQuery(pathname, search, prefix, param) {
  const match = pathname.match(new RegExp(`^/${prefix}/([^/]+)/?$`));
  try {
    return match ? decodeURIComponent(match[1]) : new URLSearchParams(search).get(param);
  } catch {
    return null;
  }
}

// Lê o slug de /time/{slug} (Vercel) ou de ?t={slug} (local).
export function teamSlugFromLocation(pathname, search) {
  const slug = (fromPathOrQuery(pathname, search, 'time', 't') ?? '').trim().toLowerCase();
  return SLUG_RE.test(slug) ? slug : null;
}

// Lê o código de /convite/{codigo} (Vercel) ou de ?c={codigo} (local).
export function inviteCodeFromLocation(pathname, search) {
  const code = (fromPathOrQuery(pathname, search, 'convite', 'c') ?? '').trim().toUpperCase();
  return INVITE_RE.test(code) ? code : null;
}

export function teamHref(slug) {
  return `/app/time.html?t=${encodeURIComponent(slug)}`;
}

export function teamShareUrl(origin, slug) {
  return `${origin}/time/${encodeURIComponent(slug)}`;
}

export function inviteUrl(origin, code) {
  return `${origin}/convite/${code}`;
}
```

- [ ] **Step 4: Implementar `assets/js/lib/format.js`**

```js
// Datas em pt-BR para avisos e prazos. "now" é parâmetro para os testes.

const pad = (n) => String(n).padStart(2, '0');

export function formatDeadline(iso) {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} às ${pad(d.getHours())}h${pad(d.getMinutes())}`;
}

export function timeAgo(iso, now = new Date()) {
  const seconds = Math.max(0, Math.round((now - new Date(iso)) / 1000));
  if (seconds < 60) return 'agora';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return days === 1 ? 'há 1 dia' : `há ${days} dias`;
  return new Date(iso).toLocaleDateString('pt-BR');
}

export function isOpen(iso, now = new Date()) {
  return Boolean(iso) && new Date(iso) > now;
}
```

- [ ] **Step 5: Implementar `assets/js/lib/notifications.js`**

```js
// Texto e destino de cada aviso. Usado pelo sino e pela página de notificações.
import { teamHref } from './url.js';
import { formatDeadline } from './format.js';

const FALLBACK = { text: 'Você tem um novo aviso.', href: '/app/notificacoes.html', canRespond: false };

export function describeNotification(n) {
  const p = n?.payload ?? {};
  const team = p.team_name ?? 'time';
  const href = p.team_slug ? teamHref(p.team_slug) : '/app/times.html';
  const result = (text, extra = {}) => ({ text, href, canRespond: false, ...extra });

  switch (n?.type) {
    case 'team_inclusion':
      return result(`@${p.actor} incluiu você no ${team}. Você pode recusar até ${formatDeadline(p.refuse_until)}.`,
        { canRespond: true });
    case 'team_join_request':
      return result(`@${p.actor} pediu para entrar no ${team}.`, { href: `${href}#gestao` });
    case 'team_captaincy_received':
      return result(`Você agora é o capitão do ${team}.`);
    case 'team_player_transferred_out':
      return result(`@${p.player} foi incluído no ${p.new_team_name}. A vaga dele no ${team} fica guardada até ${formatDeadline(p.reserved_until)}.`,
        { href: `${href}#gestao` });
    case 'team_reservation_released':
      return result(`O ${team} liberou sua vaga. Se recusar a inclusão atual, você ficará sem time.`);
    case 'team_inclusion_refused':
      return result(`@${p.player} recusou entrar no ${team} e voltou ao time anterior, se tinha vaga guardada.`);
    case 'team_request_answered':
      return result(`Seu pedido para entrar no ${team} foi ${p.approved ? 'aceito' : 'recusado'}.`);
    case 'team_joined_by_invite':
      return result(`@${p.player} entrou no ${team} pelo link de convite.`);
    case 'team_removed':
      return result(`Você foi removido do ${team}.`, { href: '/app/times.html' });
    case 'team_vice_changed':
      return result(p.is_vice ? `Você agora é vice-capitão do ${team}.` : `Você deixou de ser vice-capitão do ${team}.`);
    case 'team_dissolved':
      return result(`O ${team} foi dissolvido.`, { href: '/app/times.html' });
    default:
      return { ...FALLBACK };
  }
}
```

- [ ] **Step 6: Rodar e ver passar**

Run: `npm test`
Expected: PASS em todos.

- [ ] **Step 7: Commit**

```bash
git add assets/js/lib/url.js assets/js/lib/format.js assets/js/lib/notifications.js tests/url.test.js tests/format.test.js tests/notifications.test.js
git commit -m "feat(lib): add team and invite URLs, date formatting and notification texts" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
