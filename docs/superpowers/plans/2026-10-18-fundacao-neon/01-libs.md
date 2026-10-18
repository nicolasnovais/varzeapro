# Fundação Neon · Parte 1: libs puras e tokens (Tarefas 1 a 4)

Leia antes `00-overview.md`.

---

### Task 1: Missões de onboarding (`lib/missions.js`)

**Files:**
- Create: `assets/js/lib/missions.js`
- Test: `tests/missions.test.js`

**Interfaces:**
- Consumes: nada.
- Produces (Tarefa 10):
  - `getMissions({ profile, membership, isStandalone })` devolve `Array<{ id, title, href, done }>`, na ordem `photo, shirt, about, team, install`.
  - `missionProgress(list)` devolve `{ done, total, complete }`.
  - `BADGE_DAYS = 7`.
  - `showCompleteBadge(doneAt, now = Date.now())` devolve um booleano.

- [ ] **Step 1: Write the failing test**

`tests/missions.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getMissions, missionProgress, showCompleteBadge, BADGE_DAYS } from '../assets/js/lib/missions.js';

const empty = { avatar_url: null, shirt_number: null, bio: null, neighborhood: null };
const full = { avatar_url: 'https://x/a.webp', shirt_number: 9, bio: 'Camisa 9', neighborhood: 'Vila Galvão' };
const ctx = (profile, extra = {}) => ({ profile, membership: null, isStandalone: false, ...extra });
const doneMap = (list) => Object.fromEntries(list.map((m) => [m.id, m.done]));

test('ordem e campos das missões', () => {
  const list = getMissions(ctx(empty));
  assert.deepEqual(list.map((m) => m.id), ['photo', 'shirt', 'about', 'team', 'install']);
  for (const m of list) {
    assert.equal(typeof m.title, 'string');
    assert.ok(m.title.length > 0);
    assert.ok(!/xp/i.test(m.title), 'missão não promete XP');
  }
  assert.equal(list.find((m) => m.id === 'photo').href, '/app/perfil.html#foto');
  assert.equal(list.find((m) => m.id === 'shirt').href, '/app/perfil.html#profile-form');
  assert.equal(list.find((m) => m.id === 'about').href, '/app/perfil.html#profile-form');
  assert.equal(list.find((m) => m.id === 'team').href, '/app/times.html');
  assert.equal(list.find((m) => m.id === 'install').href, null);
});

test('perfil vazio: nada feito', () => {
  assert.deepEqual(doneMap(getMissions(ctx(empty))),
    { photo: false, shirt: false, about: false, team: false, install: false });
});

test('perfil completo, com time e instalado: tudo feito', () => {
  const list = getMissions(ctx(full, { membership: { role: 'player', team: { slug: 'uv' } }, isStandalone: true }));
  assert.deepEqual(doneMap(list), { photo: true, shirt: true, about: true, team: true, install: true });
});

test('bio ou bairro só com espaços não contam', () => {
  assert.equal(doneMap(getMissions(ctx({ ...full, bio: '   ' }))).about, false);
  assert.equal(doneMap(getMissions(ctx({ ...full, neighborhood: '\n' }))).about, false);
});

test('número da camisa conta qualquer valor não nulo', () => {
  assert.equal(doneMap(getMissions(ctx({ ...empty, shirt_number: 1 }))).shirt, true);
});

test('membership sem time não conta', () => {
  assert.equal(doneMap(getMissions(ctx(full, { membership: { role: 'player', team: null } }))).team, false);
});

test('missionProgress', () => {
  const list = getMissions(ctx(full));
  assert.deepEqual(missionProgress(list), { done: 3, total: 5, complete: false });
  const all = list.map((m) => ({ ...m, done: true }));
  assert.deepEqual(missionProgress(all), { done: 5, total: 5, complete: true });
});

test('selo de carta completa dura BADGE_DAYS dias', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.UTC(2026, 9, 18);
  assert.equal(BADGE_DAYS, 7);
  assert.equal(showCompleteBadge(null, now), true, 'sem data ainda: mostra');
  assert.equal(showCompleteBadge(now - 6 * day, now), true);
  assert.equal(showCompleteBadge(now - 7 * day, now), false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/missions.test.js`
Expected: FAIL with `Cannot find module` for `missions.js`.

- [ ] **Step 3: Write minimal implementation**

`assets/js/lib/missions.js`:

```js
// Missões de onboarding: calculadas do perfil e do time, sem tabela nova. Não dão XP nem moedas.
const DAY_MS = 24 * 60 * 60 * 1000;
export const BADGE_DAYS = 7;

const filled = (value) => (typeof value === 'string' ? value.trim() !== '' : value != null);

const MISSIONS = [
  {
    id: 'photo', title: 'Coloque foto ou avatar na carta', href: '/app/perfil.html#foto',
    check: ({ profile }) => filled(profile.avatar_url),
  },
  {
    id: 'shirt', title: 'Escolha seu número da camisa', href: '/app/perfil.html#profile-form',
    check: ({ profile }) => profile.shirt_number != null,
  },
  {
    id: 'about', title: 'Conte quem você é', href: '/app/perfil.html#profile-form',
    check: ({ profile }) => filled(profile.bio) && filled(profile.neighborhood),
  },
  {
    id: 'team', title: 'Entre ou crie um time', href: '/app/times.html',
    check: ({ membership }) => Boolean(membership?.team),
  },
  {
    // Sem link: a página abre o fluxo de instalação.
    id: 'install', title: 'Instale o app', href: null,
    check: ({ isStandalone }) => Boolean(isStandalone),
  },
];

export function getMissions(ctx) {
  return MISSIONS.map(({ id, title, href, check }) => ({ id, title, href, done: check(ctx) }));
}

export function missionProgress(list) {
  const done = list.filter((m) => m.done).length;
  return { done, total: list.length, complete: done === list.length };
}

// doneAt: momento (ms) em que tudo ficou completo, ou null se ainda não foi gravado.
export function showCompleteBadge(doneAt, now = Date.now()) {
  return doneAt == null || now - doneAt < BADGE_DAYS * DAY_MS;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/missions.test.js`
Expected: PASS (8 testes).

- [ ] **Step 5: Commit**

```bash
git add assets/js/lib/missions.js tests/missions.test.js
git commit -m "feat: add onboarding missions rules

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, faça a rotina de entrega do `00-overview.md`.

---

### Task 2: Ações rápidas e seção ativa da nav (`lib/quick-actions.js`, `lib/nav.js`)

**Files:**
- Create: `assets/js/lib/quick-actions.js`, `assets/js/lib/nav.js`
- Test: `tests/quick-actions.test.js`, `tests/nav.test.js`

**Interfaces:**
- Consumes: `teamHref(slug)` de `assets/js/lib/url.js`, que devolve `/app/time.html?t=<slug>`.
- Produces (Tarefa 8):
  - `visibleActions({ profile, roles, membership })` devolve `Array<{ id, label, icon, href }>`.
  - `NAV_ITEMS`: `Array<{ id, label, icon, href }>` com `home, teams, courts, profile`, nessa ordem.
  - `navSection(pathname)` devolve `'home' | 'teams' | 'courts' | 'profile' | null`.
  - Os nomes de ícone usados aqui (`search`, `shield`, `invite`, `pin`, `home`, `court`, `user`) são as chaves de `components/icons.js` na Tarefa 8.

- [ ] **Step 1: Write the failing tests**

`tests/quick-actions.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visibleActions } from '../assets/js/lib/quick-actions.js';

const ids = (ctx) => visibleActions(ctx).map((a) => a.id);
const team = { slug: 'unidos-da-vila', name: 'Unidos da Vila' };
const base = { profile: { id: 'p1' }, roles: [] };

test('sem time: buscar quadra, criar time e cadastrar local', () => {
  assert.deepEqual(ids({ ...base, membership: null }), ['search-court', 'create-team', 'new-venue']);
});

test('jogador comum com time: não cria time nem convida', () => {
  assert.deepEqual(ids({ ...base, membership: { role: 'player', team } }), ['search-court', 'new-venue']);
});

test('capitão e vice convidam, com link para a aba Gestão', () => {
  for (const role of ['captain', 'vice']) {
    const actions = visibleActions({ ...base, membership: { role, team } });
    assert.deepEqual(actions.map((a) => a.id), ['search-court', 'invite', 'new-venue'], role);
    assert.equal(actions.find((a) => a.id === 'invite').href, '/app/time.html?t=unidos-da-vila#gestao');
  }
});

test('cada ação tem rótulo, ícone e href', () => {
  for (const a of visibleActions({ ...base, membership: { role: 'captain', team } })) {
    assert.ok(a.label && a.icon && a.href.startsWith('/app/'), a.id);
  }
});

test('membership indefinido conta como sem time', () => {
  assert.deepEqual(ids({ ...base }), ['search-court', 'create-team', 'new-venue']);
});
```

`tests/nav.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAV_ITEMS, navSection } from '../assets/js/lib/nav.js';

test('itens da nav na ordem da spec', () => {
  assert.deepEqual(NAV_ITEMS.map((i) => i.id), ['home', 'teams', 'courts', 'profile']);
  assert.deepEqual(NAV_ITEMS.map((i) => i.label), ['Início', 'Times', 'Quadras', 'Perfil']);
  assert.deepEqual(NAV_ITEMS.map((i) => i.href),
    ['/app/painel.html', '/app/times.html', '/app/quadras.html', '/app/perfil.html']);
});

test('seção ativa por caminho', () => {
  const cases = {
    '/app/painel.html': 'home',
    '/app/times.html': 'teams',
    '/app/time.html': 'teams',
    '/app/time-novo.html': 'teams',
    '/time/unidos': 'teams',
    '/app/quadras.html': 'courts',
    '/app/quadra.html': 'courts',
    '/quadra/arena-teste': 'courts',
    '/app/local.html': 'courts',
    '/app/local-novo.html': 'courts',
    '/app/perfil.html': 'profile',
    '/app/notificacoes.html': null,
    '/app/moderacao.html': null,
    '/app/jogador.html': null,
  };
  for (const [path, expected] of Object.entries(cases)) assert.equal(navSection(path), expected, path);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/quick-actions.test.js tests/nav.test.js`
Expected: FAIL with `Cannot find module`.

- [ ] **Step 3: Write minimal implementation**

`assets/js/lib/quick-actions.js`:

```js
// Ações da folha do botão central. Fases futuras só acrescentam itens a esta lista.
import { teamHref } from './url.js';

const isStaff = (membership) => Boolean(membership?.team) && ['captain', 'vice'].includes(membership.role);

const QUICK_ACTIONS = [
  { id: 'search-court', label: 'Buscar quadra', icon: 'search', href: () => '/app/quadras.html', visible: () => true },
  {
    id: 'create-team', label: 'Criar time', icon: 'shield',
    href: () => '/app/time-novo.html', visible: ({ membership }) => !membership?.team,
  },
  {
    id: 'invite', label: 'Convidar parça', icon: 'invite',
    href: ({ membership }) => `${teamHref(membership.team.slug)}#gestao`, visible: ({ membership }) => isStaff(membership),
  },
  { id: 'new-venue', label: 'Cadastrar local', icon: 'pin', href: () => '/app/local-novo.html', visible: () => true },
];

export function visibleActions(ctx) {
  return QUICK_ACTIONS
    .filter((action) => action.visible(ctx))
    .map(({ id, label, icon, href }) => ({ id, label, icon, href: href(ctx) }));
}
```

`assets/js/lib/nav.js`:

```js
// Itens da bottom nav e do rail, e qual deles fica ativo em cada página.
export const NAV_ITEMS = [
  { id: 'home', label: 'Início', icon: 'home', href: '/app/painel.html' },
  { id: 'teams', label: 'Times', icon: 'shield', href: '/app/times.html' },
  { id: 'courts', label: 'Quadras', icon: 'court', href: '/app/quadras.html' },
  { id: 'profile', label: 'Perfil', icon: 'user', href: '/app/perfil.html' },
];

const SECTIONS = [
  ['home', ['/app/painel.html']],
  ['teams', ['/app/times.html', '/app/time.html', '/app/time-novo.html', '/time/']],
  ['courts', ['/app/quadras.html', '/app/quadra.html', '/app/local.html', '/app/local-novo.html', '/quadra/']],
  ['profile', ['/app/perfil.html']],
];

export function navSection(pathname) {
  for (const [id, paths] of SECTIONS) {
    if (paths.some((p) => (p.endsWith('/') ? pathname.startsWith(p) : pathname === p))) return id;
  }
  return null;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/quick-actions.test.js tests/nav.test.js`
Expected: PASS (7 testes).

- [ ] **Step 5: Commit**

```bash
git add assets/js/lib/quick-actions.js assets/js/lib/nav.js tests/quick-actions.test.js tests/nav.test.js
git commit -m "feat: add quick actions and nav section rules

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, faça a rotina de entrega.

---

### Task 3: Rotas do service worker (`lib/sw-routes.js`)

**Files:**
- Create: `assets/js/lib/sw-routes.js`
- Test: `tests/sw-routes.test.js`

**Interfaces:**
- Consumes: nada.
- Produces (Tarefa 9):
  - Constantes `SHELL_VERSION`, `SHELL_CACHE`, `RUNTIME_CACHE`, `OFFLINE_URL` e `PRECACHE` (lista de caminhos absolutos).
  - `classifyRequest({ url, method, mode, origin })` devolve uma destas estratégias:
    - `'bypass'`: direto à rede, sem cache.
    - `'navigate'`: *network-first*; sem rede, versão em cache ou `offline.html`.
    - `'static-swr'`: cache primeiro, com atualização em segundo plano.
    - `'static-net'`: *network-first*, com o cache de reserva.
  - `url` é uma string absoluta.

- [ ] **Step 1: Write the failing test**

`tests/sw-routes.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyRequest, PRECACHE, SHELL_CACHE, RUNTIME_CACHE, SHELL_VERSION, OFFLINE_URL,
} from '../assets/js/lib/sw-routes.js';

const origin = 'https://varzeapro.vercel.app';
const c = (url, extra = {}) => classifyRequest({ url, method: 'GET', mode: 'no-cors', origin, ...extra });

test('navegação da mesma origem', () => {
  assert.equal(c(`${origin}/app/painel.html`, { mode: 'navigate' }), 'navigate');
  assert.equal(c(`${origin}/quadra/arena-teste`, { mode: 'navigate' }), 'navigate');
});

test('fontes, imagens, vendor e manifest: cache com atualização em segundo plano', () => {
  for (const path of ['/assets/fonts/inter-latin.woff2', '/assets/img/icons/icon-192.png',
    '/assets/vendor/leaflet/leaflet.css', '/manifest.webmanifest']) {
    assert.equal(c(origin + path), 'static-swr', path);
  }
});

test('CSS e JS: rede primeiro', () => {
  assert.equal(c(`${origin}/assets/css/base.css`), 'static-net');
  assert.equal(c(`${origin}/assets/js/pages/painel.js`), 'static-net');
});

test('outras origens nunca passam pelo cache', () => {
  for (const url of [
    'https://aizyaoygqafvdyzdmobo.supabase.co/rest/v1/profiles?select=*',
    'https://aizyaoygqafvdyzdmobo.supabase.co/storage/v1/object/public/avatars/a.webp',
    'https://viacep.com.br/ws/07000000/json/',
    'https://tile.openstreetmap.org/15/1/1.png',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm',
  ]) {
    assert.equal(c(url), 'bypass', url);
    assert.equal(c(url, { mode: 'navigate' }), 'bypass', url);
  }
});

test('métodos diferentes de GET vão direto à rede', () => {
  assert.equal(c(`${origin}/assets/css/base.css`, { method: 'POST' }), 'bypass');
  assert.equal(c(`${origin}/app/painel.html`, { method: 'HEAD', mode: 'navigate' }), 'bypass');
});

test('o próprio sw.js e caminhos fora de /assets não são estáticos', () => {
  assert.equal(c(`${origin}/sw.js`), 'bypass');
  assert.equal(c(`${origin}/robots.txt`), 'bypass');
});

test('lista de pré-cache: só caminhos locais, com offline e fontes', () => {
  assert.ok(PRECACHE.length > 0);
  for (const path of PRECACHE) {
    assert.ok(path.startsWith('/') && !path.includes('://'), path);
  }
  assert.ok(PRECACHE.includes(OFFLINE_URL));
  assert.ok(PRECACHE.includes('/assets/js/pages/offline.js'));
  assert.ok(PRECACHE.some((p) => p.startsWith('/assets/fonts/')));
  assert.equal(new Set(PRECACHE).size, PRECACHE.length, 'sem repetidos');
});

test('nomes de cache levam a versão', () => {
  assert.ok(SHELL_CACHE.startsWith('vp-shell-') && SHELL_CACHE.endsWith(SHELL_VERSION));
  assert.ok(RUNTIME_CACHE.startsWith('vp-runtime-') && RUNTIME_CACHE.endsWith(SHELL_VERSION));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/sw-routes.test.js`
Expected: FAIL with `Cannot find module`.

- [ ] **Step 3: Write minimal implementation**

`assets/js/lib/sw-routes.js`. Os nomes das fontes são os que a Tarefa 5 cria, e os dos ícones os da Tarefa 9.

```js
// Regras do service worker, num módulo puro para os testes usarem a mesma lógica do sw.js.
// Suba SHELL_VERSION sempre que PRECACHE ou a lógica do sw.js mudar.
export const SHELL_VERSION = '2026-10-18.1';
export const SHELL_CACHE = `vp-shell-${SHELL_VERSION}`;
export const RUNTIME_CACHE = `vp-runtime-${SHELL_VERSION}`;
export const OFFLINE_URL = '/offline.html';

export const PRECACHE = [
  OFFLINE_URL,
  '/assets/js/pages/offline.js',
  '/manifest.webmanifest',
  '/assets/css/tokens.css',
  '/assets/css/base.css',
  '/assets/css/components.css',
  '/assets/css/hud.css',
  '/assets/css/shell.css',
  '/assets/css/states.css',
  '/assets/css/card.css',
  '/assets/fonts/chakra-petch-500.woff2',
  '/assets/fonts/chakra-petch-600.woff2',
  '/assets/fonts/chakra-petch-700.woff2',
  '/assets/fonts/inter-latin.woff2',
  '/assets/fonts/jetbrains-mono-latin.woff2',
  '/assets/fonts/permanent-marker-latin.woff2',
  '/assets/img/favicon.svg',
  '/assets/img/avatar-placeholder.svg',
  '/assets/img/icons/icon-192.png',
];

const SWR_PREFIXES = ['/assets/fonts/', '/assets/img/', '/assets/vendor/'];

export function classifyRequest({ url, method = 'GET', mode = 'no-cors', origin }) {
  if (method !== 'GET') return 'bypass';
  const parsed = new URL(url);
  if (parsed.origin !== origin) return 'bypass';
  if (mode === 'navigate') return 'navigate';
  const path = parsed.pathname;
  if (path === '/manifest.webmanifest' || SWR_PREFIXES.some((p) => path.startsWith(p))) return 'static-swr';
  if (path.startsWith('/assets/')) return 'static-net';
  return 'bypass';
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/sw-routes.test.js`
Expected: PASS (8 testes).

- [ ] **Step 5: Commit**

```bash
git add assets/js/lib/sw-routes.js tests/sw-routes.test.js
git commit -m "feat: add service worker routing rules

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, faça a rotina de entrega. Nada usa este módulo ainda, então a produção não muda.

---

### Task 4: Tokens novos e teste de contraste

**Files:**
- Modify: `assets/css/tokens.css` (reescrito)
- Test: `tests/contrast.test.js`

**Interfaces:**
- Consumes: nada.
- Produces (todas as tarefas seguintes):
  - **Cores:** `--bg`, `--bg-2`, `--surface`, `--surface-solid`, `--line`, `--line-strong`, `--text`, `--text-2`, `--cyan`, `--magenta`, `--grad-primary`, `--success`, `--gold`, `--danger`.
  - **Fontes:** `--font-display`, `--font-mono`, `--font-tag`, `--font-body`.
  - **Formas e efeitos:** `--cut`, `--cut-sm`, `--glow-cyan`, `--glow-magenta`.
  - **Medidas do shell:** `--shell-top-h: 56px`, `--shell-nav-h: 64px`, `--shell-rail-w: 88px`.
  - **Apelidos antigos:** `--neon`, `--neon-dim`, `--surface-2`, `--border`, `--info`, `--on-neon` continuam existindo.

- [ ] **Step 1: Write the failing test**

`tests/contrast.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../assets/css/tokens.css', import.meta.url), 'utf8');
const tokens = Object.fromEntries(
  [...css.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)].map((m) => [m[1], m[2]]));

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [texto, fundo]: todo par usado na UI com texto de tamanho normal.
const PAIRS = [
  ['text', 'bg'], ['text-2', 'bg'], ['cyan', 'bg'], ['magenta', 'bg'], ['success', 'bg'], ['danger', 'bg'], ['gold', 'bg'],
  ['text', 'surface-solid'], ['text-2', 'surface-solid'], ['cyan', 'surface-solid'], ['magenta', 'surface-solid'],
  ['danger', 'surface-solid'], ['text', 'bg-2'], ['text-2', 'bg-2'],
  ['bg', 'cyan'], ['bg', 'magenta'], ['bg', 'success'], ['bg', 'danger'],
];

test('os valores da spec estão nos tokens', () => {
  assert.equal(tokens.bg, '#05060C');
  assert.equal(tokens['surface-solid'], '#0E1022');
  assert.equal(tokens.text, '#E9F2FF');
  assert.equal(tokens['text-2'], '#8EA3C4');
  assert.equal(tokens.cyan, '#00E5FF');
  assert.equal(tokens.magenta, '#FF2BD6');
  assert.equal(tokens.success, '#00FF87');
  assert.equal(tokens.gold, '#FFD600');
  assert.equal(tokens.danger, '#FF4D6D');
});

test('contraste AA (4.5:1) em todos os pares declarados', () => {
  for (const [fg, bg] of PAIRS) {
    assert.ok(tokens[fg] && tokens[bg], `token ausente: ${fg} ou ${bg}`);
    const r = ratio(tokens[fg], tokens[bg]);
    assert.ok(r >= 4.5, `${fg} sobre ${bg}: ${r.toFixed(2)}:1`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/contrast.test.js`
Expected: FAIL. O tokens.css atual não tem `--cyan`, e `--bg` vale `#0B0F1A`.

- [ ] **Step 3: Rewrite `assets/css/tokens.css`**

```css
/* VarzeaPro: tokens de design "Neon Cage HUD". Tema escuro único. */
:root {
  color-scheme: dark;

  --bg: #05060C;
  --bg-2: #0A0C18;
  --surface: rgba(14, 16, 34, .72);
  --surface-solid: #0E1022;
  --line: rgba(0, 229, 255, .22);
  --line-strong: rgba(0, 229, 255, .45);
  --text: #E9F2FF;
  --text-2: #8EA3C4;
  --cyan: #00E5FF;
  --magenta: #FF2BD6;
  --grad-primary: linear-gradient(135deg, #00E5FF, #FF2BD6);
  --success: #00FF87;
  --gold: #FFD600;
  --danger: #FF4D6D;

  --glow-cyan: 0 0 14px rgba(0, 229, 255, .55);
  --glow-magenta: 0 0 18px rgba(255, 43, 214, .6);

  /* Apelidos da paleta antiga: telas ainda não redesenhadas continuam funcionando. Remover na entrega 2. */
  --neon: var(--cyan);
  --neon-dim: #00B8CC;
  --surface-2: #161A33;
  --border: rgba(0, 229, 255, .22);
  --info: var(--cyan);
  --on-neon: var(--bg);

  --font-display: 'Chakra Petch', 'Arial Narrow', system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, Consolas, monospace;
  --font-tag: 'Permanent Marker', cursive;
  --font-body: 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif;

  --s-1: 4px;
  --s-2: 8px;
  --s-3: 12px;
  --s-4: 16px;
  --s-5: 24px;
  --s-6: 32px;
  --s-7: 48px;
  --s-8: 72px;

  --r-sm: 4px;
  --r-md: 8px;
  --r-lg: 14px;

  /* Chanfro dos botões e chips (desenhado em pseudo-elementos para não cortar o foco). */
  --cut: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px);
  --cut-sm: polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px);

  --shadow-card: 0 12px 32px rgba(0, 0, 0, .55);
  --shadow-glow: var(--glow-cyan);

  --shell-top-h: 56px;
  --shell-nav-h: 64px;
  --shell-rail-w: 88px;

  /* Divisões da carta: gradiente e cor do texto. */
  --div-bronze: linear-gradient(160deg, #6E4520 0%, #C98B4F 45%, #8C5A2B 100%);
  --div-bronze-ink: #FFF3E6;
  --div-prata: linear-gradient(160deg, #8E9AAF 0%, #E9EEF5 45%, #A7B1C2 100%);
  --div-prata-ink: #1B2233;
  --div-ouro: linear-gradient(160deg, #A87B05 0%, #F5C542 45%, #C9971B 100%);
  --div-ouro-ink: #2B1F00;
  --div-elite: linear-gradient(160deg, #2E0F63 0%, #9B5DE5 50%, #4B1D8F 100%);
  --div-elite-ink: #F5ECFF;
  --div-lenda: linear-gradient(160deg, #1D4ED8 0%, #BDE0FE 50%, #3A86FF 100%);
  --div-lenda-ink: #071A3A;
  --div-icone: linear-gradient(160deg, #F5F5F5 0%, #F5C542 50%, #FFFFFF 100%);
  --div-icone-ink: #2B1F00;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/contrast.test.js && npm test`
Expected: PASS. O total fica em 108 mais os testes novos das Tarefas 1 a 4.

- [ ] **Step 5: Verificação visual rápida**

Rode `npm run dev` e abra `http://localhost:3000/` e `http://localhost:3000/login.html`. As telas ficam com o fundo mais escuro e os destaques em ciano, e nada some nem fica ilegível. As fontes ainda são a Oswald até a Tarefa 5, que é esperado. Pare o servidor.

- [ ] **Step 6: Commit**

```bash
git add assets/css/tokens.css tests/contrast.test.js
git commit -m "feat: add Neon Cage design tokens with contrast test

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, faça a rotina de entrega.
