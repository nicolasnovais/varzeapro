# Parte 1: Estrutura e bibliotecas puras (Tarefas 1 a 5)

Todas as funções desta parte são puras: não tocam DOM nem rede, salvo `processAvatar`. Os testes rodam com `npm test` (`node --test`).

---

### Task 1: Estrutura do projeto e `lib/url.js`

**Files:**
- Create: `package.json`, `.gitignore`, `.vercelignore`, `vercel.json`, `README.md`
- Create: `assets/js/lib/url.js`
- Create: `docs/setup.md` (conteúdo no Apêndice A de `07-automacao-e-deploy.md`)
- Test: `tests/url.test.js`

**Interfaces:**
- Produces: `safeNextPath(raw: string|null, fallback?: string): string`, `usernameFromLocation(pathname: string, search: string): string|null`

- [ ] **Step 1: Criar arquivos de configuração**

`package.json`:
```json
{
  "name": "varzeapro",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test",
    "dev": "npx --yes http-server@14.1.1 . -p 3000 -c-1"
  }
}
```

`.gitignore`:
```
node_modules/
.env
.env.*
.vercel/
.DS_Store
Thumbs.db
```

`.vercelignore`:
```
docs/
supabase/
tests/
apps-script/
dev/
package.json
README.md
```

`vercel.json`:
```json
{
  "rewrites": [
    { "source": "/jogador/:username", "destination": "/app/jogador.html" }
  ],
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "X-Frame-Options", "value": "DENY" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" },
        {
          "key": "Content-Security-Policy",
          "value": "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https://*.supabase.co https://lh3.googleusercontent.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://cdn.jsdelivr.net; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
        }
      ]
    }
  ]
}
```

`README.md`:
```markdown
# VarzeaPro

Plataforma gamificada para futebol amador regional. Lançamento em Guarulhos/SP.

- Configuração de contas e deploy: `docs/setup.md`
- Design da Fase 1: `docs/superpowers/specs/2026-10-10-fundacao-design.md`

## Rodar localmente

    npm run dev      # http://localhost:3000
    npm test         # testes das funções JS

Testes do banco: rode os arquivos de `supabase/tests/` no SQL Editor do Supabase.
```

- [ ] **Step 2: Escrever o teste que falha**

`tests/url.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeNextPath, usernameFromLocation } from '../assets/js/lib/url.js';

const FALLBACK = '/app/painel.html';

test('safeNextPath aceita caminho interno', () => {
  assert.equal(safeNextPath('/app/perfil.html'), '/app/perfil.html');
  assert.equal(safeNextPath('/app/jogador.html?u=ze#topo'), '/app/jogador.html?u=ze#topo');
});

test('safeNextPath recusa destinos externos ou inválidos', () => {
  for (const raw of [null, undefined, '', 'app/perfil.html', '//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)']) {
    assert.equal(safeNextPath(raw), FALLBACK, `deveria recusar ${raw}`);
  }
});

test('safeNextPath usa fallback informado', () => {
  assert.equal(safeNextPath('//x', '/'), '/');
});

test('usernameFromLocation lê caminho bonito e query string', () => {
  assert.equal(usernameFromLocation('/jogador/Ze_10', ''), 'ze_10');
  assert.equal(usernameFromLocation('/app/jogador.html', '?u=craque'), 'craque');
  assert.equal(usernameFromLocation('/jogador/ze/', ''), 'ze');
  assert.equal(usernameFromLocation('/app/jogador.html', ''), null);
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL com `Cannot find module` apontando para `assets/js/lib/url.js`.

- [ ] **Step 4: Implementar**

`assets/js/lib/url.js`:
```js
// Utilidades de URL, sem dependência de DOM.

const BASE = 'https://varzeapro.local';

// Aceita só caminhos internos, para evitar redirecionamento aberto após o login.
export function safeNextPath(raw, fallback = '/app/painel.html') {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return fallback;
  }
  try {
    const url = new URL(raw, BASE);
    if (url.origin !== BASE) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

// Lê o username de /jogador/{username} (Vercel) ou de ?u={username} (local).
export function usernameFromLocation(pathname, search) {
  const match = pathname.match(/^\/jogador\/([^/]+)\/?$/);
  const raw = match ? decodeURIComponent(match[1]) : new URLSearchParams(search).get('u');
  return raw ? raw.trim().toLowerCase() : null;
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npm test`
Expected: PASS, 4 testes.

- [ ] **Step 6: Criar `docs/setup.md`**

Copie o conteúdo integral do Apêndice A de `07-automacao-e-deploy.md`.

- [ ] **Step 7: Commit**

```bash
git add package.json .gitignore .vercelignore vercel.json README.md assets/js/lib/url.js tests/url.test.js docs/setup.md
git commit -m "chore: scaffold project and add safe redirect helpers" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 8: Checkpoint humano**

Peça ao usuário para seguir as seções 1 a 3 de `docs/setup.md` e informar a **Project URL** e a **anon key** do Supabase. As tarefas 2 a 5 e 8 não dependem disso e podem seguir em paralelo.

---

### Task 2: `lib/overall.js`

**Files:**
- Create: `assets/js/lib/overall.js`
- Test: `tests/overall.test.js`

**Interfaces:**
- Produces: `POSITIONS`, `POSITION_LABELS`, `FOOT_LABELS`, `ATTR_KEYS` (`['pac','sho','pas','dri','def','phy']`), `ATTR_LABELS`, `ATTR_NAMES`, `ATTR_MIN`, `ATTR_MAX`, `ATTR_DEFAULT`, `CAP` (`{ sum: 360, overall: 65 }`), `WEIGHTS`, `DIVISIONS`, `computeOverall(position, attrs): number`, `attrSum(attrs): number`, `attrsFromProfile(profile): { pac, sho, pas, dri, def, phy }`, `divisionForLevel(level): { key, label, min }`

- [ ] **Step 1: Escrever o teste que falha**

`tests/overall.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOverall, attrSum, attrsFromProfile, divisionForLevel, WEIGHTS, ATTR_KEYS,
} from '../assets/js/lib/overall.js';

const a = (pac, sho, pas, dri, def, phy) => ({ pac, sho, pas, dri, def, phy });

// Os mesmos casos aparecem em supabase/tests/001_schema_test.sql.
// Se mudar um lado, mude o outro.
const CASES = [
  ['MEI', a(50, 50, 50, 50, 50, 50), 50],
  ['ATA', a(70, 80, 50, 65, 30, 60), 70],
  ['ZAG', a(70, 80, 50, 65, 30, 60), 47],
  ['GOL', a(40, 20, 55, 35, 75, 70), 67],
  ['MEI', a(60, 60, 60, 60, 60, 60), 60],
  [null, a(70, 80, 50, 65, 30, 60), 62],
  ['VOL', a(55, 50, 50, 50, 50, 50), 51],
];

test('computeOverall bate com os casos de referência', () => {
  for (const [position, attrs, expected] of CASES) {
    assert.equal(computeOverall(position, attrs), expected, `${position} ${JSON.stringify(attrs)}`);
  }
});

test('cada linha de pesos soma 100', () => {
  for (const [pos, weights] of Object.entries(WEIGHTS)) {
    assert.equal(weights.length, ATTR_KEYS.length, pos);
    assert.equal(weights.reduce((x, y) => x + y, 0), 100, pos);
  }
});

test('attrSum soma os seis atributos', () => {
  assert.equal(attrSum(a(70, 80, 50, 65, 30, 60)), 355);
});

test('attrsFromProfile lê colunas attr_* e usa 50 como padrão', () => {
  assert.deepEqual(attrsFromProfile({ attr_pac: 70, attr_sho: 61 }), a(70, 61, 50, 50, 50, 50));
});

test('divisionForLevel respeita as faixas', () => {
  const cases = [[1, 'bronze'], [19, 'bronze'], [20, 'prata'], [39, 'prata'], [40, 'ouro'],
    [60, 'elite'], [79, 'elite'], [80, 'lenda'], [99, 'lenda'], [100, 'icone']];
  for (const [level, key] of cases) assert.equal(divisionForLevel(level).key, key, `nível ${level}`);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL, módulo `overall.js` inexistente.

- [ ] **Step 3: Implementar**

`assets/js/lib/overall.js`:
```js
// Overall e divisões da carta. A fórmula é espelhada em compute_overall()
// (supabase/migrations/0001_foundation_schema.sql); mantenha as duas iguais.

export const POSITIONS = ['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'];
export const POSITION_LABELS = {
  GOL: 'Goleiro', ZAG: 'Zagueiro', LAT: 'Lateral', VOL: 'Volante', MEI: 'Meia', ATA: 'Atacante',
};
export const FOOT_LABELS = { D: 'Direito', E: 'Esquerdo', AMBOS: 'Ambos' };

export const ATTR_KEYS = ['pac', 'sho', 'pas', 'dri', 'def', 'phy'];
export const ATTR_LABELS = { pac: 'RIT', sho: 'FIN', pas: 'PAS', dri: 'DRI', def: 'DEF', phy: 'FIS' };
export const ATTR_NAMES = {
  pac: 'Ritmo', sho: 'Finalização', pas: 'Passe', dri: 'Drible', def: 'Defesa', phy: 'Físico',
};
export const ATTR_MIN = 1;
export const ATTR_MAX = 99;
export const ATTR_DEFAULT = 50;
export const CAP = { sum: 360, overall: 65 };

// Pesos em pontos percentuais, na ordem de ATTR_KEYS. Cada linha soma 100.
export const WEIGHTS = {
  GOL: [5, 0, 15, 5, 45, 30],
  ZAG: [10, 0, 10, 5, 45, 30],
  LAT: [25, 5, 20, 15, 25, 10],
  VOL: [10, 5, 25, 15, 30, 15],
  MEI: [10, 20, 30, 25, 5, 10],
  ATA: [25, 35, 10, 20, 0, 10],
};

export function computeOverall(position, attrs) {
  const weights = WEIGHTS[position] ?? WEIGHTS.MEI;
  const total = ATTR_KEYS.reduce((acc, key, i) => acc + attrs[key] * weights[i], 0);
  return Math.round(total / 100);
}

export function attrSum(attrs) {
  return ATTR_KEYS.reduce((acc, key) => acc + attrs[key], 0);
}

export function attrsFromProfile(profile) {
  return Object.fromEntries(ATTR_KEYS.map((key) => [key, profile[`attr_${key}`] ?? ATTR_DEFAULT]));
}

export const DIVISIONS = [
  { key: 'bronze', label: 'Bronze', min: 1 },
  { key: 'prata', label: 'Prata', min: 20 },
  { key: 'ouro', label: 'Ouro', min: 40 },
  { key: 'elite', label: 'Elite', min: 60 },
  { key: 'lenda', label: 'Lenda', min: 80 },
  { key: 'icone', label: 'Ícone da Várzea', min: 100 },
];

export function divisionForLevel(level) {
  let current = DIVISIONS[0];
  for (const division of DIVISIONS) if (level >= division.min) current = division;
  return current;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add assets/js/lib/overall.js tests/overall.test.js
git commit -m "feat: add overall formula and division helpers" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: `lib/validate.js`

**Files:**
- Create: `assets/js/lib/validate.js`
- Test: `tests/validate.test.js`

**Interfaces:**
- Consumes: `computeOverall`, `attrSum`, `ATTR_KEYS`, `ATTR_MIN`, `ATTR_MAX`, `CAP`, `POSITIONS`, `FOOT_LABELS` de `lib/overall.js`
- Produces: `RESERVED_USERNAMES`, `normalizeUsername(raw): string`, `validateUsername(raw): string|null`, `validatePassword(pw): string|null`, `validateEmail(email): string|null`, `validateBasics(values, today?: Date): Record<string,string>`, `validatePositionFoot({ position, foot }): Record<string,string>`, `validateAttributes(position, attrs): string|null`, `isEmpty(errors): boolean`

`values` de `validateBasics` tem as chaves `username, full_name, nickname, birth_date ('YYYY-MM-DD'|null), region_id (number|null), neighborhood, height_cm (number|null), bio`.

- [ ] **Step 1: Escrever o teste que falha**

`tests/validate.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeUsername, validateUsername, validatePassword, validateEmail,
  validateBasics, validatePositionFoot, validateAttributes, isEmpty,
} from '../assets/js/lib/validate.js';

const TODAY = new Date(2026, 9, 10); // 10/10/2026

const validBasics = {
  username: 'ze_10', full_name: 'José da Silva', nickname: 'Zé', birth_date: '1995-03-20',
  region_id: 1, neighborhood: 'Vila Galvão', height_cm: 178, bio: 'Camisa 10.',
};

test('normalizeUsername tira espaços, @ e maiúsculas', () => {
  assert.equal(normalizeUsername('  @Ze_10 '), 'ze_10');
  assert.equal(normalizeUsername(null), '');
});

test('validateUsername', () => {
  assert.equal(validateUsername('ze_10'), null);
  assert.match(validateUsername('ze'), /3 a 20/);
  assert.match(validateUsername('zé'), /3 a 20/);
  assert.match(validateUsername('a'.repeat(21)), /3 a 20/);
  assert.match(validateUsername('admin'), /reservado/);
});

test('validatePassword exige 8 caracteres com letra e número', () => {
  assert.equal(validatePassword('bola2026'), null);
  assert.match(validatePassword('bola1'), /8 caracteres/);
  assert.match(validatePassword('somenteletras'), /letra e um número/);
  assert.match(validatePassword('12345678'), /letra e um número/);
});

test('validateEmail', () => {
  assert.equal(validateEmail('ze@gmail.com'), null);
  assert.match(validateEmail('ze@'), /e-mail válido/);
});

test('validateBasics aceita dados válidos', () => {
  assert.ok(isEmpty(validateBasics(validBasics, TODAY)));
});

test('validateBasics aceita opcionais vazios', () => {
  const v = { ...validBasics, neighborhood: null, height_cm: null, bio: null };
  assert.ok(isEmpty(validateBasics(v, TODAY)));
});

test('validateBasics aponta cada campo inválido', () => {
  const errors = validateBasics({
    username: 'x', full_name: 'Jo', nickname: '', birth_date: '2027-01-01',
    region_id: null, neighborhood: 'a'.repeat(61), height_cm: 300, bio: 'b'.repeat(161),
  }, TODAY);
  assert.deepEqual(Object.keys(errors).sort(), [
    'bio', 'birth_date', 'full_name', 'height_cm', 'neighborhood', 'nickname', 'region_id', 'username',
  ]);
  assert.match(errors.birth_date, /futuro/);
});

test('validateBasics recusa data ausente ou antes de 1940', () => {
  assert.match(validateBasics({ ...validBasics, birth_date: null }, TODAY).birth_date, /obrigatória/);
  assert.match(validateBasics({ ...validBasics, birth_date: '1939-12-31' }, TODAY).birth_date, /inválida/);
  assert.match(validateBasics({ ...validBasics, birth_date: '2020-02-30' }, TODAY).birth_date, /inválida/);
});

test('validatePositionFoot', () => {
  assert.ok(isEmpty(validatePositionFoot({ position: 'ATA', foot: 'D' })));
  assert.deepEqual(Object.keys(validatePositionFoot({ position: 'X', foot: null })).sort(), ['foot', 'position']);
});

test('validateAttributes respeita faixa, soma e overall', () => {
  const ok = { pac: 60, sho: 60, pas: 60, dri: 60, def: 60, phy: 60 };
  assert.equal(validateAttributes('MEI', ok), null);
  assert.match(validateAttributes('MEI', { ...ok, pac: 0 }), /entre 1 e 99/);
  assert.match(validateAttributes('MEI', { ...ok, pac: 61 }), /soma/i);
  assert.match(validateAttributes('ATA', { pac: 70, sho: 80, pas: 50, dri: 65, def: 30, phy: 60 }), /overall/i);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL, módulo `validate.js` inexistente.

- [ ] **Step 3: Implementar**

`assets/js/lib/validate.js`:
```js
// Validações de formulário. O banco repete as regras críticas;
// aqui elas existem para dar resposta imediata ao usuário.
import {
  ATTR_KEYS, ATTR_MIN, ATTR_MAX, CAP, POSITIONS, FOOT_LABELS, attrSum, computeOverall,
} from './overall.js';

export const RESERVED_USERNAMES = ['admin', 'master', 'varzeapro', 'suporte', 'moderador', 'root'];
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function normalizeUsername(raw) {
  return String(raw ?? '').trim().toLowerCase().replace(/^@/, '');
}

export function validateUsername(raw) {
  const username = normalizeUsername(raw);
  if (!USERNAME_RE.test(username)) return 'Use de 3 a 20 caracteres: letras minúsculas, números ou _.';
  if (RESERVED_USERNAMES.includes(username)) return 'Esse nome de usuário é reservado.';
  return null;
}

export function validatePassword(pw) {
  const value = String(pw ?? '');
  if (value.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (!/[a-zA-Z]/.test(value) || !/\d/.test(value)) return 'A senha precisa ter pelo menos uma letra e um número.';
  return null;
}

export function validateEmail(email) {
  return EMAIL_RE.test(String(email ?? '').trim()) ? null : 'Informe um e-mail válido.';
}

function toIsoDate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function validateBirthDate(value, today) {
  if (!value) return 'A data de nascimento é obrigatória.';
  const match = DATE_RE.exec(value);
  if (!match) return 'Data inválida.';
  const [, y, m, d] = match.map(Number);
  const parsed = new Date(y, m - 1, d);
  if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d || y < 1940) {
    return 'Data inválida.';
  }
  if (value > toIsoDate(today)) return 'A data não pode estar no futuro.';
  return null;
}

const lengthBetween = (value, min, max) => {
  const len = String(value ?? '').trim().length;
  return len >= min && len <= max;
};

export function validateBasics(values, today = new Date()) {
  const errors = {};
  const usernameError = validateUsername(values.username);
  if (usernameError) errors.username = usernameError;
  if (!lengthBetween(values.full_name, 3, 80)) errors.full_name = 'Informe seu nome completo (3 a 80 caracteres).';
  if (!lengthBetween(values.nickname, 2, 20)) errors.nickname = 'O apelido da carta precisa ter de 2 a 20 caracteres.';
  const birthError = validateBirthDate(values.birth_date, today);
  if (birthError) errors.birth_date = birthError;
  if (!values.region_id) errors.region_id = 'Escolha sua cidade.';
  if (values.neighborhood && !lengthBetween(values.neighborhood, 1, 60)) errors.neighborhood = 'Use até 60 caracteres.';
  if (values.height_cm != null && !(Number.isInteger(values.height_cm) && values.height_cm >= 120 && values.height_cm <= 230)) {
    errors.height_cm = 'Altura entre 120 e 230 cm.';
  }
  if (values.bio && String(values.bio).length > 160) errors.bio = 'A bio tem limite de 160 caracteres.';
  return errors;
}

export function validatePositionFoot({ position, foot }) {
  const errors = {};
  if (!POSITIONS.includes(position)) errors.position = 'Escolha sua posição.';
  if (!(foot in FOOT_LABELS)) errors.foot = 'Escolha seu pé dominante.';
  return errors;
}

export function validateAttributes(position, attrs) {
  for (const key of ATTR_KEYS) {
    const value = attrs[key];
    if (!Number.isInteger(value) || value < ATTR_MIN || value > ATTR_MAX) {
      return 'Cada atributo precisa estar entre 1 e 99.';
    }
  }
  const sum = attrSum(attrs);
  if (sum > CAP.sum) return `A soma dos atributos é ${sum}; o máximo é ${CAP.sum}.`;
  const overall = computeOverall(position, attrs);
  if (overall > CAP.overall) return `Seu overall ficou ${overall}; o máximo inicial é ${CAP.overall}.`;
  return null;
}

export function isEmpty(errors) {
  return Object.keys(errors).length === 0;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add assets/js/lib/validate.js tests/validate.test.js
git commit -m "feat: add form validation rules" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: `lib/image.js`

**Files:**
- Create: `assets/js/lib/image.js`
- Test: `tests/image.test.js`

**Interfaces:**
- Produces: `AVATAR_MAX = 512`, `RAW_MAX_BYTES`, `UPLOAD_MAX_BYTES`, `squareCrop(w, h): { sx, sy, size }`, `outputSize(size, max?): number`, `checkRawFile({ type, size }): string|null`, `processAvatar(file: File): Promise<Blob>` (só navegador; lança `Error('VP_IMAGE_UNREADABLE')` ou `Error('VP_IMAGE_TOO_BIG')`)

- [ ] **Step 1: Escrever o teste que falha**

`tests/image.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { squareCrop, outputSize, checkRawFile, RAW_MAX_BYTES } from '../assets/js/lib/image.js';

test('squareCrop centraliza o quadrado', () => {
  assert.deepEqual(squareCrop(1000, 500), { sx: 250, sy: 0, size: 500 });
  assert.deepEqual(squareCrop(300, 800), { sx: 0, sy: 250, size: 300 });
  assert.deepEqual(squareCrop(1001, 500), { sx: 250, sy: 0, size: 500 });
  assert.deepEqual(squareCrop(400, 400), { sx: 0, sy: 0, size: 400 });
});

test('outputSize limita em 512 sem ampliar', () => {
  assert.equal(outputSize(2000), 512);
  assert.equal(outputSize(300), 300);
});

test('checkRawFile', () => {
  assert.equal(checkRawFile({ type: 'image/png', size: 1000 }), null);
  assert.match(checkRawFile({ type: 'application/pdf', size: 1000 }), /imagem/);
  assert.match(checkRawFile({ type: 'image/jpeg', size: RAW_MAX_BYTES + 1 }), /15 MB/);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL, módulo `image.js` inexistente.

- [ ] **Step 3: Implementar**

`assets/js/lib/image.js`:
```js
// Preparação da foto de perfil: recorte quadrado, até 512 px, WebP.

export const AVATAR_MAX = 512;
export const RAW_MAX_BYTES = 15 * 1024 * 1024;
export const UPLOAD_MAX_BYTES = 2 * 1024 * 1024;

export function squareCrop(width, height) {
  const size = Math.min(width, height);
  return { sx: Math.floor((width - size) / 2), sy: Math.floor((height - size) / 2), size };
}

export function outputSize(size, max = AVATAR_MAX) {
  return Math.min(size, max);
}

export function checkRawFile({ type, size }) {
  if (!String(type).startsWith('image/')) return 'Escolha um arquivo de imagem (JPG, PNG ou WebP).';
  if (size > RAW_MAX_BYTES) return 'A imagem é muito grande (máximo 15 MB).';
  return null;
}

const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

// Só roda no navegador.
export async function processAvatar(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('VP_IMAGE_UNREADABLE');
  }
  const { sx, sy, size } = squareCrop(bitmap.width, bitmap.height);
  const out = outputSize(size);
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, out, out);
  bitmap.close?.();

  let blob = await toBlob(canvas, 'image/webp', 0.85);
  // Safari antigo não gera WebP e devolve PNG; nesse caso usamos JPEG.
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.85);
  if (!blob) throw new Error('VP_IMAGE_UNREADABLE');
  if (blob.size > UPLOAD_MAX_BYTES) throw new Error('VP_IMAGE_TOO_BIG');
  return blob;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add assets/js/lib/image.js tests/image.test.js
git commit -m "feat: add avatar crop and resize helpers" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: `core/errors.js`

**Files:**
- Create: `assets/js/core/errors.js`
- Test: `tests/errors.test.js`

**Interfaces:**
- Produces: `translateError(err: unknown): string`, `MESSAGES` (objeto com os textos)

- [ ] **Step 1: Escrever o teste que falha**

`tests/errors.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translateError, MESSAGES } from '../assets/js/core/errors.js';

test('erros de negócio VP_ do banco', () => {
  assert.equal(translateError({ message: 'VP_ATTR_CAP' }), MESSAGES.VP_ATTR_CAP);
  assert.equal(translateError(new Error('VP_IMAGE_TOO_BIG')), MESSAGES.VP_IMAGE_TOO_BIG);
  assert.equal(translateError({ code: 'P0001', message: 'VP_FORBIDDEN' }), MESSAGES.VP_FORBIDDEN);
});

test('erros de autenticação', () => {
  assert.equal(translateError({ message: 'Invalid login credentials' }), 'E-mail ou senha incorretos.');
  assert.match(translateError({ message: 'Email not confirmed' }), /Confirme seu e-mail/);
  assert.match(translateError({ message: 'User already registered' }), /Já existe uma conta/);
});

test('username duplicado', () => {
  const err = { code: '23505', message: 'duplicate key value violates unique constraint "profiles_username_key"' };
  assert.equal(translateError(err), 'Esse nome de usuário já está em uso.');
});

test('permissão, limite e rede', () => {
  assert.equal(translateError({ code: '42501', message: 'permission denied' }), MESSAGES.VP_FORBIDDEN);
  assert.equal(translateError({ message: 'new row violates row-level security policy' }), MESSAGES.VP_FORBIDDEN);
  assert.match(translateError({ status: 429, message: 'Too many' }), /Muitas tentativas/);
  assert.match(translateError(new TypeError('Failed to fetch')), /Sem conexão/);
});

test('fallback genérico', () => {
  assert.equal(translateError(null), MESSAGES.GENERIC);
  assert.equal(translateError({ message: 'qualquer coisa' }), MESSAGES.GENERIC);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL, módulo `errors.js` inexistente.

- [ ] **Step 3: Implementar**

`assets/js/core/errors.js`:
```js
// Traduz erros do Supabase e do app para mensagens curtas em português.

export const MESSAGES = {
  GENERIC: 'Algo deu errado. Tente de novo.',
  OFFLINE: 'Sem conexão. Verifique sua internet e tente de novo.',
  RATE_LIMIT: 'Muitas tentativas. Aguarde um minuto e tente de novo.',
  USERNAME_TAKEN: 'Esse nome de usuário já está em uso.',
  DUPLICATE: 'Esse registro já existe.',
  VP_ATTR_CAP: 'Seus atributos passaram do limite: soma máxima 360 e overall máximo 65.',
  VP_PROTECTED_FIELD: 'Você não pode alterar esse campo.',
  VP_FORBIDDEN: 'Você não tem permissão para essa ação.',
  VP_ONBOARDING_INCOMPLETE: 'Complete todos os campos obrigatórios e envie sua foto antes de continuar.',
  VP_INVALID_BIRTH_DATE: 'A data de nascimento não pode estar no futuro.',
  VP_INVALID_ROLE: 'Papel inválido.',
  VP_NOT_FOUND: 'Usuário não encontrado.',
  VP_IMAGE_UNREADABLE: 'Não foi possível ler essa imagem. Tente uma foto JPG ou PNG.',
  VP_IMAGE_TOO_BIG: 'A foto ficou grande demais mesmo após reduzir. Tente outra imagem.',
  VP_NOT_CONFIGURED: 'O app ainda não foi configurado. Avise o administrador.',
};

const AUTH_PATTERNS = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada e o spam.'],
  [/user already registered/i, 'Já existe uma conta com esse e-mail. Tente entrar ou recuperar a senha.'],
  [/password should be at least/i, 'A senha precisa ter pelo menos 8 caracteres.'],
  [/new password should be different/i, 'A nova senha precisa ser diferente da atual.'],
  [/unable to validate email address/i, 'Informe um e-mail válido.'],
  [/(token|link).*(expired|invalid)|(expired|invalid).*(token|link)/i, 'Esse link expirou ou já foi usado. Peça um novo.'],
];

export function translateError(err) {
  if (!err) return MESSAGES.GENERIC;
  const message = String(err.message ?? err);

  const vp = message.match(/VP_[A-Z_]+/);
  if (vp && MESSAGES[vp[0]]) return MESSAGES[vp[0]];

  if (err.code === '23505') return message.includes('username') ? MESSAGES.USERNAME_TAKEN : MESSAGES.DUPLICATE;
  if (err.code === '42501' || /row-level security|permission denied/i.test(message)) return MESSAGES.VP_FORBIDDEN;
  if (err.status === 429 || /rate limit/i.test(message)) return MESSAGES.RATE_LIMIT;

  for (const [pattern, text] of AUTH_PATTERNS) if (pattern.test(message)) return text;

  if ((err.name === 'TypeError' && /fetch/i.test(message)) || /network/i.test(message)) return MESSAGES.OFFLINE;
  return MESSAGES.GENERIC;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS em todos os arquivos de teste.

- [ ] **Step 5: Commit**

```bash
git add assets/js/core/errors.js tests/errors.test.js
git commit -m "feat: translate backend errors to Portuguese" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
