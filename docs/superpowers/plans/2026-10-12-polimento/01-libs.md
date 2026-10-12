# Fase 2.5 · Parte 1: bibliotecas puras (Tarefas 1 a 4)

Leia antes `00-overview.md` (Global Constraints e Esclarecimentos).

---

### Task 1: Sombreamento de cores e paleta de time

**Files:**
- Create: `assets/js/lib/shade.js`
- Modify: `assets/js/lib/team.js` (acrescentar `TEAM_PALETTE` e `TEAM_COLOR_PAIRS` depois de `DEFAULT_COLORS`)
- Test: `tests/shade.test.js` (novo), `tests/team.test.js` (acrescentar)

**Interfaces:**
- Produces:
  - `mix(a: string, b: string, t: number): string`. Mistura duas cores `#RRGGBB`; `t` é preso entre 0 e 1; devolve `#RRGGBB` em maiúsculas.
  - `lighten(hex, t)` = `mix(hex, '#FFFFFF', t)`; `darken(hex, t)` = `mix(hex, '#000000', t)`.
  - `TEAM_PALETTE: Array<{ value: string, label: string }>`, 15 cores na ordem fixa abaixo.
  - `TEAM_COLOR_PAIRS: Array<{ primary: string, secondary: string, label: string }>`, 8 pares.

- [ ] **Step 1: Escrever os testes que falham**

`tests/shade.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mix, lighten, darken } from '../assets/js/lib/shade.js';

test('mix nos extremos devolve as cores de origem em maiúsculas', () => {
  assert.equal(mix('#00ff87', '#0B0F1A', 0), '#00FF87');
  assert.equal(mix('#00ff87', '#0B0F1A', 1), '#0B0F1A');
});

test('mix no meio arredonda cada canal', () => {
  assert.equal(mix('#000000', '#FFFFFF', 0.5), '#808080');
  assert.equal(mix('#102030', '#305070', 0.5), '#203850');
});

test('t fora de 0..1 é preso e nenhum canal passa de 255', () => {
  assert.equal(mix('#000000', '#FFFFFF', 2), '#FFFFFF');
  assert.equal(mix('#000000', '#FFFFFF', -1), '#000000');
  assert.equal(lighten('#F0F0F0', 5), '#FFFFFF');
  assert.equal(darken('#0F0F0F', 5), '#000000');
});

test('lighten e darken', () => {
  assert.equal(lighten('#000000', 0.25), '#404040');
  assert.equal(darken('#FFFFFF', 0.25), '#BFBFBF');
  assert.equal(darken('#00FF87', 0), '#00FF87');
});
```

Em `tests/team.test.js`, troque o import do topo por:

```js
import {
  MODALITIES, rosterMax, slugify, normalizeTag, normalizeColor, TEAM_PALETTE, TEAM_COLOR_PAIRS,
} from '../assets/js/lib/team.js';
```

e acrescente no fim do arquivo:

```js
test('TEAM_PALETTE tem 15 cores únicas, em #RRGGBB maiúsculo e com nome', () => {
  assert.equal(TEAM_PALETTE.length, 15);
  assert.equal(new Set(TEAM_PALETTE.map((c) => c.value)).size, 15);
  for (const c of TEAM_PALETTE) {
    assert.match(c.value, /^#[0-9A-F]{6}$/);
    assert.ok(c.label.length > 0);
  }
  assert.equal(TEAM_PALETTE[0].value, '#00FF87');
});

test('TEAM_COLOR_PAIRS usa só cores da paleta, com duas cores diferentes', () => {
  const values = new Set(TEAM_PALETTE.map((c) => c.value));
  assert.equal(TEAM_COLOR_PAIRS.length, 8);
  for (const p of TEAM_COLOR_PAIRS) {
    assert.ok(values.has(p.primary), p.label);
    assert.ok(values.has(p.secondary), p.label);
    assert.notEqual(p.primary, p.secondary);
  }
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test tests/shade.test.js tests/team.test.js`
Expected: FAIL (`Cannot find module .../shade.js` e `TEAM_PALETTE` indefinido).

- [ ] **Step 3: Implementar**

`assets/js/lib/shade.js`:

```js
// Mistura de cores #RRGGBB para os gradientes de luz do avatar e do escudo.

function channels(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function toHex(values) {
  return `#${values.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

export function mix(a, b, t) {
  const k = Math.min(1, Math.max(0, t));
  const from = channels(a);
  const to = channels(b);
  return toHex(from.map((v, i) => v + (to[i] - v) * k));
}

export const lighten = (hex, t) => mix(hex, '#FFFFFF', t);
export const darken = (hex, t) => mix(hex, '#000000', t);
```

Em `assets/js/lib/team.js`, logo depois de `DEFAULT_COLORS`:

```js
// Cores oferecidas no seletor do time e na camisa do avatar. A ordem é a da tela.
export const TEAM_PALETTE = [
  { value: '#00FF87', label: 'Verde neon' },
  { value: '#0F8A3C', label: 'Verde bandeira' },
  { value: '#0B0F1A', label: 'Azul noite' },
  { value: '#0D2A6B', label: 'Azul marinho' },
  { value: '#2F7FE0', label: 'Azul royal' },
  { value: '#4DA3FF', label: 'Azul celeste' },
  { value: '#7A3FD1', label: 'Roxo' },
  { value: '#E8344F', label: 'Vermelho' },
  { value: '#B3122E', label: 'Carmim' },
  { value: '#7A1F2B', label: 'Grená' },
  { value: '#FF7A1A', label: 'Laranja' },
  { value: '#F5C542', label: 'Amarelo ouro' },
  { value: '#FFFFFF', label: 'Branco' },
  { value: '#6B6F7A', label: 'Cinza' },
  { value: '#111111', label: 'Preto' },
];

export const TEAM_COLOR_PAIRS = [
  { primary: '#0B0F1A', secondary: '#00FF87', label: 'Azul noite e verde neon' },
  { primary: '#E8344F', secondary: '#FFFFFF', label: 'Vermelho e branco' },
  { primary: '#0F8A3C', secondary: '#F5C542', label: 'Verde e amarelo ouro' },
  { primary: '#0D2A6B', secondary: '#FFFFFF', label: 'Azul marinho e branco' },
  { primary: '#111111', secondary: '#FFFFFF', label: 'Preto e branco' },
  { primary: '#7A1F2B', secondary: '#F5C542', label: 'Grená e amarelo ouro' },
  { primary: '#2F7FE0', secondary: '#FFFFFF', label: 'Azul royal e branco' },
  { primary: '#FF7A1A', secondary: '#0B0F1A', label: 'Laranja e azul noite' },
];
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS em tudo.

- [ ] **Step 5: Commit e entrega**

```bash
git add assets/js/lib/shade.js assets/js/lib/team.js tests/shade.test.js tests/team.test.js
git commit -m "feat: add color shading helpers and team color palette

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.

---

### Task 2: Modelo do avatar gerado

**Files:**
- Create: `assets/js/lib/avatar.js`
- Create: `tests/helpers/svg-tree.js` (utilitário de teste; o padrão do `node --test` não roda arquivos sem `.test.` no nome)
- Test: `tests/avatar.test.js`

**Interfaces:**
- Consumes: `lighten`, `darken` (Tarefa 1); `TEAM_PALETTE` (Tarefa 1).
- Produces:
  - Formato de árvore SVG usado no plano todo: um nó é `[tag: string, attrs: object, ...filhos]`; um filho é outro nó, uma string (texto) ou `null`/`false` (ignorado).
  - `AVATAR_OPTIONS: { skin, hair, hairColor, beard, shirt, trim }`, cada um `Array<{ value, label }>`.
  - `DEFAULT_AVATAR: { skin, hair, hairColor, beard, shirt, trim, number }`.
  - `normalizeShirtNumber(value: unknown): number | null`. Aceita número ou string numérica inteira de 1 a 99.
  - `normalizeAvatarConfig(cfg: unknown)`: devolve um config completo. Valores fora das listas viram o padrão; `shirt` e `trim` aceitam também qualquer `#RRGGBB` (para "Usar cores do meu time" com cor personalizada).
  - `randomAvatarConfig(rng = Math.random)`: config válido, `number: null`, `trim` diferente de `shirt`.
  - `AVATAR_PRESETS`: 12 configs normalizados com `number: null`.
  - `NUMBER_TEXT = { x: 60, y: 116, size: 17 }`, `NUMBER_FONT = "Oswald, 'Arial Narrow', sans-serif"`.
  - `avatarTree(cfg, { idPrefix = 'av', withNumber = true }): Node`. Raiz `svg` com `viewBox="0 0 120 120"`.

- [ ] **Step 1: Escrever o utilitário de teste**

`tests/helpers/svg-tree.js`:

```js
// Percorre as árvores [tag, attrs, ...filhos] geradas por lib/avatar.js e lib/crest.js.

export function nodes(tree) {
  const out = [];
  const walk = (node) => {
    if (!Array.isArray(node)) return;
    out.push(node);
    node.slice(2).forEach(walk);
  };
  walk(tree);
  return out;
}

export function ids(tree) {
  return nodes(tree).map(([, attrs]) => attrs?.id).filter(Boolean);
}

export function urlRefs(tree) {
  return nodes(tree).flatMap(([, attrs]) => Object.values(attrs ?? {})
    .flatMap((value) => [...String(value).matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1])));
}

export function hasStyleAttr(tree) {
  return nodes(tree).some(([, attrs]) => attrs && Object.hasOwn(attrs, 'style'));
}

export function texts(tree) {
  return nodes(tree).filter(([tag]) => tag === 'text').map((node) => node.slice(2).join(''));
}
```

- [ ] **Step 2: Escrever os testes que falham**

`tests/avatar.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AVATAR_OPTIONS, AVATAR_PRESETS, DEFAULT_AVATAR, normalizeAvatarConfig, normalizeShirtNumber,
  randomAvatarConfig, avatarTree,
} from '../assets/js/lib/avatar.js';
import { ids, urlRefs, hasStyleAttr, texts } from './helpers/svg-tree.js';

test('opções têm os tamanhos da spec e valores únicos', () => {
  const sizes = { skin: 6, hair: 6, hairColor: 5, beard: 3, shirt: 15, trim: 15 };
  for (const [key, size] of Object.entries(sizes)) {
    const values = AVATAR_OPTIONS[key].map((o) => o.value);
    assert.equal(values.length, size, key);
    assert.equal(new Set(values).size, size, key);
  }
});

test('normalizeShirtNumber aceita só inteiros de 1 a 99', () => {
  assert.equal(normalizeShirtNumber(10), 10);
  assert.equal(normalizeShirtNumber('7'), 7);
  assert.equal(normalizeShirtNumber(99), 99);
  for (const bad of [0, 100, 7.5, '', null, undefined, true, 'abc', '1e1x']) {
    assert.equal(normalizeShirtNumber(bad), null, String(bad));
  }
});

test('normalizeAvatarConfig completa o que falta e troca o que é inválido', () => {
  assert.deepEqual(normalizeAvatarConfig(null), DEFAULT_AVATAR);
  assert.deepEqual(normalizeAvatarConfig([1, 2]), DEFAULT_AVATAR);
  assert.deepEqual(normalizeAvatarConfig({
    skin: '#5c3a26', hair: 'moicano', hairColor: 42, beard: 'cheia', shirt: '#123abc', trim: 'azul', number: 150, extra: 'x',
  }), {
    skin: '#5C3A26', hair: 'curto', hairColor: '#1A1110', beard: 'cheia', shirt: '#123ABC', trim: '#0B0F1A', number: null,
  });
});

test('pele fora da lista volta ao padrão mesmo sendo cor válida', () => {
  assert.equal(normalizeAvatarConfig({ skin: '#123ABC' }).skin, DEFAULT_AVATAR.skin);
});

test('os 12 presets já saem normalizados e sem número', () => {
  assert.equal(AVATAR_PRESETS.length, 12);
  for (const preset of AVATAR_PRESETS) {
    assert.deepEqual(normalizeAvatarConfig(preset), preset);
    assert.equal(preset.number, null);
  }
});

test('randomAvatarConfig gera configs válidos com camisa e detalhe diferentes', () => {
  let seed = 0.123;
  const rng = () => {
    seed = (seed * 9301 + 0.49297) % 1;
    return seed;
  };
  for (let i = 0; i < 100; i += 1) {
    const cfg = randomAvatarConfig(rng);
    assert.deepEqual(normalizeAvatarConfig(cfg), cfg);
    assert.notEqual(cfg.shirt, cfg.trim);
    assert.equal(cfg.number, null);
  }
  assert.deepEqual(randomAvatarConfig(() => 0), {
    skin: '#F6D5BC', hair: 'careca', hairColor: '#1A1110', beard: 'sem', shirt: '#00FF87', trim: '#0F8A3C', number: null,
  });
});

test('avatarTree prefixa ids e toda referência url() aponta para o próprio desenho', () => {
  const tree = avatarTree({ ...AVATAR_PRESETS[1], number: 7 }, { idPrefix: 'x7' });
  const list = ids(tree);
  assert.ok(list.length >= 9);
  assert.ok(list.every((id) => id.startsWith('x7-')));
  assert.equal(new Set(list).size, list.length);
  for (const ref of urlRefs(tree)) assert.ok(list.includes(ref), ref);
});

test('avatarTree não usa o atributo style e tem a raiz certa', () => {
  const tree = avatarTree(DEFAULT_AVATAR);
  assert.equal(hasStyleAttr(tree), false);
  assert.equal(tree[0], 'svg');
  assert.equal(tree[1].viewBox, '0 0 120 120');
});

test('número aparece com withNumber e some sem ele', () => {
  const cfg = { ...AVATAR_PRESETS[0], number: 10 };
  assert.deepEqual(texts(avatarTree(cfg)), ['10', '10']);
  assert.deepEqual(texts(avatarTree(cfg, { withNumber: false })), []);
  assert.deepEqual(texts(avatarTree(AVATAR_PRESETS[0])), []);
});

test('cada cabelo e cada barba desenham algo diferente', () => {
  for (const key of ['hair', 'beard']) {
    const drawings = AVATAR_OPTIONS[key].map((o) => JSON.stringify(avatarTree({ ...DEFAULT_AVATAR, [key]: o.value }, { idPrefix: 'h' })));
    assert.equal(new Set(drawings).size, drawings.length, key);
  }
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `node --test tests/avatar.test.js`
Expected: FAIL com `Cannot find module .../lib/avatar.js`.

- [ ] **Step 4: Implementar**

`assets/js/lib/avatar.js`:

```js
// Avatar gerado: silhueta sem rosto em "3D desenhado", iluminação Estúdio.
// Só dados: avatarTree devolve uma árvore [tag, attrs, ...filhos] que components/svg.js transforma em DOM.
import { lighten, darken } from './shade.js';
import { TEAM_PALETTE } from './team.js';

export const AVATAR_OPTIONS = {
  skin: [
    { value: '#F6D5BC', label: 'Tom de pele 1' },
    { value: '#EBBF9A', label: 'Tom de pele 2' },
    { value: '#D29A6E', label: 'Tom de pele 3' },
    { value: '#B07548', label: 'Tom de pele 4' },
    { value: '#8D5A3B', label: 'Tom de pele 5' },
    { value: '#5C3A26', label: 'Tom de pele 6' },
  ],
  hair: [
    { value: 'careca', label: 'Careca' },
    { value: 'raspado', label: 'Raspado' },
    { value: 'curto', label: 'Curto' },
    { value: 'topete', label: 'Topete' },
    { value: 'black', label: 'Black power' },
    { value: 'longo', label: 'Longo' },
  ],
  hairColor: [
    { value: '#1A1110', label: 'Preto' },
    { value: '#3B2416', label: 'Castanho escuro' },
    { value: '#6B4226', label: 'Castanho' },
    { value: '#D8B26A', label: 'Loiro' },
    { value: '#B5562B', label: 'Ruivo' },
  ],
  beard: [
    { value: 'sem', label: 'Sem barba' },
    { value: 'curta', label: 'Barba curta' },
    { value: 'cheia', label: 'Barba cheia' },
  ],
  shirt: TEAM_PALETTE,
  trim: TEAM_PALETTE,
};

export const DEFAULT_AVATAR = {
  skin: '#D29A6E', hair: 'curto', hairColor: '#1A1110', beard: 'sem', shirt: '#00FF87', trim: '#0B0F1A', number: null,
};

export const NUMBER_TEXT = { x: 60, y: 116, size: 17 };
export const NUMBER_FONT = "Oswald, 'Arial Narrow', sans-serif";

const OPTION_KEYS = Object.keys(AVATAR_OPTIONS);
const FREE_COLOR_KEYS = new Set(['shirt', 'trim']);
const HEX_RE = /^#[0-9A-F]{6}$/i;

export function normalizeShirtNumber(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d{1,2}$/.test(value.trim())) return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
}

export function normalizeAvatarConfig(cfg) {
  const source = cfg && typeof cfg === 'object' && !Array.isArray(cfg) ? cfg : {};
  const out = {};
  for (const key of OPTION_KEYS) {
    const raw = typeof source[key] === 'string' ? source[key] : '';
    const match = AVATAR_OPTIONS[key].find((o) => o.value.toUpperCase() === raw.toUpperCase());
    if (match) out[key] = match.value;
    else if (FREE_COLOR_KEYS.has(key) && HEX_RE.test(raw)) out[key] = raw.toUpperCase();
    else out[key] = DEFAULT_AVATAR[key];
  }
  out.number = normalizeShirtNumber(source.number);
  return out;
}

export function randomAvatarConfig(rng = Math.random) {
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))].value;
  const cfg = {};
  for (const key of OPTION_KEYS) cfg[key] = pick(AVATAR_OPTIONS[key]);
  if (cfg.trim === cfg.shirt) {
    const index = TEAM_PALETTE.findIndex((c) => c.value === cfg.shirt);
    cfg.trim = TEAM_PALETTE[(index + 1) % TEAM_PALETTE.length].value;
  }
  cfg.number = null;
  return cfg;
}

export const AVATAR_PRESETS = [
  { skin: '#F6D5BC', hair: 'topete', hairColor: '#3B2416', beard: 'sem', shirt: '#00FF87', trim: '#0B0F1A' },
  { skin: '#8D5A3B', hair: 'black', hairColor: '#1A1110', beard: 'cheia', shirt: '#F5C542', trim: '#0B0F1A' },
  { skin: '#D29A6E', hair: 'curto', hairColor: '#1A1110', beard: 'sem', shirt: '#2F7FE0', trim: '#FFFFFF' },
  { skin: '#5C3A26', hair: 'raspado', hairColor: '#1A1110', beard: 'curta', shirt: '#E8344F', trim: '#FFFFFF' },
  { skin: '#EBBF9A', hair: 'longo', hairColor: '#D8B26A', beard: 'sem', shirt: '#0D2A6B', trim: '#F5C542' },
  { skin: '#B07548', hair: 'careca', hairColor: '#1A1110', beard: 'cheia', shirt: '#111111', trim: '#00FF87' },
  { skin: '#F6D5BC', hair: 'curto', hairColor: '#B5562B', beard: 'curta', shirt: '#0F8A3C', trim: '#FFFFFF' },
  { skin: '#8D5A3B', hair: 'topete', hairColor: '#1A1110', beard: 'sem', shirt: '#7A3FD1', trim: '#FFFFFF' },
  { skin: '#D29A6E', hair: 'longo', hairColor: '#6B4226', beard: 'curta', shirt: '#FF7A1A', trim: '#0B0F1A' },
  { skin: '#5C3A26', hair: 'black', hairColor: '#1A1110', beard: 'sem', shirt: '#FFFFFF', trim: '#E8344F' },
  { skin: '#EBBF9A', hair: 'raspado', hairColor: '#3B2416', beard: 'cheia', shirt: '#7A1F2B', trim: '#F5C542' },
  { skin: '#B07548', hair: 'curto', hairColor: '#1A1110', beard: 'sem', shirt: '#4DA3FF', trim: '#0B0F1A' },
].map((preset) => ({ ...preset, number: null }));

const HAIR_FRONT = {
  raspado: 'M40 46 Q40 25 60 25 Q80 25 80 46 Q76 35 60 35 Q44 35 40 46Z',
  curto: 'M39 48 Q39 22 60 22 Q81 22 81 48 Q77 34 60 34 Q43 34 39 48Z',
  topete: 'M39 46 Q37 20 58 18 Q73 12 85 28 Q87 38 82 46 Q78 32 60 32 Q45 32 39 46Z',
  longo: 'M39 48 Q39 22 60 22 Q81 22 81 48 Q77 34 60 34 Q43 34 39 48Z',
};
const HAIR_LONG_BACK = 'M37 50 Q35 20 60 20 Q85 20 83 50 L85 78 Q79 84 74 77 L76 50 Q60 33 44 50 L46 77 Q41 84 35 78 Z';
const BEARD = {
  curta: 'M41 56 Q44 74 60 76 Q76 74 79 56 Q75 66 60 68 Q45 66 41 56Z',
  cheia: 'M39 50 Q41 78 60 81 Q79 78 81 50 Q77 66 60 69 Q43 66 39 50Z',
};
const SHIRT = 'M4 132 Q6 92 42 85 Q60 95 78 85 Q114 92 116 132Z';

function stops(...list) {
  return list.map(([offset, color, opacity]) => ['stop', {
    offset, 'stop-color': color, ...(opacity == null ? {} : { 'stop-opacity': opacity }),
  }]);
}

function numberNodes(number, color) {
  const text = (shift, fill, opacity) => ['text', {
    x: NUMBER_TEXT.x + shift, y: NUMBER_TEXT.y + shift, 'text-anchor': 'middle', 'font-family': NUMBER_FONT,
    'font-weight': 700, 'font-size': NUMBER_TEXT.size, fill, opacity,
  }, String(number)];
  return [text(1, '#000000', 0.35), text(0, color, 1)];
}

export function avatarTree(config, { idPrefix = 'av', withNumber = true } = {}) {
  const c = normalizeAvatarConfig(config);
  const id = (name) => `${idPrefix}-${name}`;
  const url = (name) => `url(#${id(name)})`;
  const rim = lighten(c.shirt, 0.2);
  const hairFront = HAIR_FRONT[c.hair];

  const defs = ['defs', {},
    ['radialGradient', { id: id('bg'), cx: '50%', cy: '30%', r: '75%' }, ...stops([0, '#26324F'], [1, '#0B0F1A'])],
    ['radialGradient', { id: id('skin'), cx: '36%', cy: '28%', r: '80%' },
      ...stops([0, lighten(c.skin, 0.28)], [0.5, c.skin], [1, darken(c.skin, 0.38)])],
    ['linearGradient', { id: id('neck'), x1: 0, y1: 0, x2: 0, y2: 1 },
      ...stops([0, darken(c.skin, 0.45)], [0.55, darken(c.skin, 0.12)], [1, c.skin])],
    ['linearGradient', { id: id('shirt'), x1: 0, y1: 0, x2: 1, y2: 0 },
      ...stops([0, darken(c.shirt, 0.45)], [0.38, c.shirt], [0.6, lighten(c.shirt, 0.12)], [1, darken(c.shirt, 0.4)])],
    ['radialGradient', { id: id('shine'), cx: '45%', cy: '10%', r: '60%' },
      ...stops([0, '#FFFFFF', 0.35], [1, '#FFFFFF', 0])],
    ['linearGradient', { id: id('hair'), x1: 0, y1: 0, x2: 1, y2: 1 },
      ...stops([0, lighten(c.hairColor, 0.35)], [0.45, c.hairColor], [1, darken(c.hairColor, 0.5)])],
    ['radialGradient', { id: id('afro'), cx: '38%', cy: '30%', r: '70%' },
      ...stops([0, lighten(c.hairColor, 0.3)], [0.6, c.hairColor], [1, darken(c.hairColor, 0.6)])],
    ['linearGradient', { id: id('rim'), x1: 0, y1: 0, x2: 1, y2: 0 }, ...stops([0.55, rim, 0], [1, rim, 0.95])],
    ['filter', { id: id('soft'), x: '-30%', y: '-30%', width: '160%', height: '160%' },
      ['feGaussianBlur', { stdDeviation: 2.4 }]],
  ];

  return ['svg', { viewBox: '0 0 120 120', role: 'img', 'aria-label': 'Avatar do jogador' },
    defs,
    // Fundo de holofote e sombra projetada atrás do busto.
    ['rect', { width: 120, height: 120, fill: url('bg') }],
    ['ellipse', { cx: 64, cy: 104, rx: 52, ry: 22, fill: '#000000', opacity: 0.45, filter: url('soft') }],
    c.hair === 'black' ? ['circle', { cx: 60, cy: 38, r: 29, fill: url('afro') }] : null,
    c.hair === 'longo' ? ['path', { d: HAIR_LONG_BACK, fill: url('hair') }] : null,
    // Camisa com luz, faixas nas mangas, pescoço e gola com espessura.
    ['path', { d: SHIRT, fill: url('shirt') }],
    ['path', { d: SHIRT, fill: url('shine') }],
    ['path', { d: 'M14 100 Q20 92 30 89', fill: 'none', stroke: c.trim, 'stroke-width': 3, opacity: 0.85 }],
    ['path', { d: 'M106 100 Q100 92 90 89', fill: 'none', stroke: c.trim, 'stroke-width': 3, opacity: 0.85 }],
    ['rect', { x: 50, y: 62, width: 20, height: 28, rx: 7, fill: url('neck') }],
    ['path', { d: 'M42 86 Q60 101 78 86', fill: 'none', stroke: darken(c.shirt, 0.5), 'stroke-width': 7, 'stroke-linecap': 'round' }],
    ['path', { d: 'M42 85 Q60 99 78 85', fill: 'none', stroke: c.trim, 'stroke-width': 4.5, 'stroke-linecap': 'round' }],
    ['path', {
      d: 'M44 84.5 Q60 97 76 84.5', fill: 'none', stroke: '#FFFFFF', 'stroke-opacity': 0.35, 'stroke-width': 1.2, 'stroke-linecap': 'round',
    }],
    ...(withNumber && c.number ? numberNodes(c.number, c.trim) : []),
    // Cabeça sem rosto, com orelhas.
    ['ellipse', { cx: 39, cy: 51, rx: 4.5, ry: 6, fill: url('skin') }],
    ['ellipse', { cx: 81, cy: 51, rx: 4.5, ry: 6, fill: url('skin') }],
    ['ellipse', { cx: 60, cy: 49, rx: 21, ry: 24, fill: url('skin') }],
    c.hair !== 'careca'
      ? ['ellipse', { cx: 60, cy: 36, rx: 19, ry: 6, fill: darken(c.skin, 0.5), opacity: 0.25, filter: url('soft') }]
      : null,
    BEARD[c.beard] ? ['path', { d: BEARD[c.beard], fill: url('hair'), opacity: 0.95 }] : null,
    hairFront ? ['path', { d: hairFront, fill: url('hair') }] : null,
    hairFront ? ['path', {
      d: 'M47 29 Q56 24 66 26', fill: 'none', stroke: '#FFFFFF', 'stroke-opacity': 0.28, 'stroke-width': 2.5, 'stroke-linecap': 'round',
    }] : null,
    // Reflexo na testa e luz de contorno na cor da camisa.
    ['ellipse', { cx: 52, cy: 40, rx: 6, ry: 4, fill: '#FFFFFF', opacity: 0.22, filter: url('soft') }],
    ['ellipse', { cx: 60, cy: 49, rx: 20.5, ry: 23.5, fill: 'none', stroke: url('rim'), 'stroke-width': 1.8 }],
  ];
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npm test`
Expected: PASS em tudo.

- [ ] **Step 6: Commit e entrega**

```bash
git add assets/js/lib/avatar.js tests/avatar.test.js tests/helpers/svg-tree.js
git commit -m "feat: add generated avatar model with presets and SVG tree

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.

---

### Task 3: Força e gerador de senha

**Files:**
- Create: `assets/js/lib/password.js`
- Test: `tests/password.test.js`

**Interfaces:**
- Consumes: nada.
- Produces:
  - `PASSWORD_CHECKS: Array<{ key: 'len'|'letter'|'number'|'upper'|'symbol', label: string, required: boolean }>`.
  - `passwordStrength(pw): { score: 0|1|2|3, label: '' | 'Fraca' | 'Média' | 'Forte' | 'Muito forte', checks: { len, letter, number, upper, symbol } }`.
  - `generatePassword(length = 16, fill = (arr) => crypto.getRandomValues(arr)): string`. `RangeError` se `length < 8`. O parâmetro `fill` existe só para teste.

Regras (spec, seção 4.8): `score 0` "Fraca" sem a regra mínima (`len`, `letter`, `number`); `1` "Média" com a regra mínima; `2` "Forte" com a regra mínima, 10 caracteres ou mais e `upper` ou `symbol`; `3` "Muito forte" com as cinco checagens e 12 caracteres ou mais. Senha vazia: `score 0` e `label ''`. As checagens `letter` e `number` usam as mesmas expressões de `validatePassword` (`/[a-zA-Z]/` e `/\d/`), para que "Média ou mais" signifique exatamente "o cadastro aceita".

- [ ] **Step 1: Escrever os testes que falham**

`tests/password.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passwordStrength, generatePassword, PASSWORD_CHECKS } from '../assets/js/lib/password.js';
import { validatePassword } from '../assets/js/lib/validate.js';

const level = (pw) => passwordStrength(pw).score;

test('senha vazia não tem rótulo', () => {
  assert.deepEqual(passwordStrength(''), {
    score: 0, label: '', checks: { len: false, letter: false, number: false, upper: false, symbol: false },
  });
});

test('abaixo da regra mínima é Fraca', () => {
  for (const pw of ['abc12', 'abcdefgh', '12345678']) assert.equal(level(pw), 0, pw);
  assert.equal(passwordStrength('abcdefgh').label, 'Fraca');
});

test('regra mínima é Média, mesmo com maiúscula se tiver menos de 10', () => {
  assert.equal(level('abcdefg1'), 1);
  assert.equal(level('Abcdefg1'), 1);
  assert.equal(level('abcdefgh12'), 1);
  assert.equal(passwordStrength('abcdefg1').label, 'Média');
});

test('Forte pede 10 ou mais e maiúscula ou símbolo', () => {
  assert.equal(level('Abcdefgh12'), 2);
  assert.equal(level('abcdefgh1!'), 2);
  assert.equal(level('Abcdefgh12!'), 2);
  assert.equal(passwordStrength('Abcdefgh12').label, 'Forte');
});

test('Muito forte pede 12 ou mais e as cinco checagens', () => {
  assert.equal(level('Abcdefgh12!x'), 3);
  assert.equal(level('abcdefgh12!x'), 2);
  assert.equal(passwordStrength('Abcdefgh12!x').label, 'Muito forte');
});

test('Média ou mais é exatamente o que validatePassword aceita', () => {
  for (const pw of ['', 'abc', 'abcdefgh', '12345678', 'abcdefg1', 'Abcdefgh12!x', 'ççççççç1', 'ABCDEFG1']) {
    assert.equal(level(pw) >= 1, validatePassword(pw) === null, pw);
  }
});

test('PASSWORD_CHECKS lista as cinco checagens, três obrigatórias', () => {
  assert.deepEqual(PASSWORD_CHECKS.map((c) => c.key), ['len', 'letter', 'number', 'upper', 'symbol']);
  assert.deepEqual(PASSWORD_CHECKS.filter((c) => c.required).map((c) => c.key), ['len', 'letter', 'number']);
});

test('generatePassword: 16 caracteres, todas as classes, sem ambíguos', () => {
  for (let i = 0; i < 50; i += 1) {
    const pw = generatePassword();
    assert.equal(pw.length, 16);
    assert.match(pw, /[a-z]/);
    assert.match(pw, /[A-Z]/);
    assert.match(pw, /\d/);
    assert.match(pw, /[^a-zA-Z0-9]/);
    assert.doesNotMatch(pw, /[0Oo1lI]/);
    assert.equal(level(pw), 3);
  }
});

test('generatePassword respeita o tamanho e recusa menos de 8', () => {
  assert.equal(generatePassword(20).length, 20);
  assert.throws(() => generatePassword(6), RangeError);
});

test('generatePassword não repete em 200 tentativas', () => {
  const all = new Set(Array.from({ length: 200 }, () => generatePassword()));
  assert.equal(all.size, 200);
});

test('generatePassword usa a fonte aleatória injetada', () => {
  const zeros = (arr) => {
    arr.fill(0);
    return arr;
  };
  assert.equal(generatePassword(8, zeros), 'A2!aaaaa');
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test tests/password.test.js`
Expected: FAIL com `Cannot find module .../lib/password.js`.

- [ ] **Step 3: Implementar**

`assets/js/lib/password.js`:

```js
// Força de senha e gerador. A regra que bloqueia o envio continua em validate.js (validatePassword).

export const PASSWORD_CHECKS = [
  { key: 'len', label: '8 caracteres ou mais', required: true },
  { key: 'letter', label: 'Uma letra', required: true },
  { key: 'number', label: 'Um número', required: true },
  { key: 'upper', label: 'Uma letra maiúscula', required: false },
  { key: 'symbol', label: 'Um símbolo (ex.: ! @ #)', required: false },
];

const LABELS = ['Fraca', 'Média', 'Forte', 'Muito forte'];

export function passwordStrength(pw) {
  const value = String(pw ?? '');
  const checks = {
    len: value.length >= 8,
    letter: /[a-zA-Z]/.test(value),
    number: /\d/.test(value),
    upper: /[A-Z]/.test(value),
    symbol: /[^a-zA-Z0-9]/.test(value),
  };
  if (!value) return { score: 0, label: '', checks };
  const minimum = checks.len && checks.letter && checks.number;
  let score = minimum ? 1 : 0;
  if (minimum && value.length >= 10 && (checks.upper || checks.symbol)) score = 2;
  if (minimum && value.length >= 12 && checks.upper && checks.symbol) score = 3;
  return { score, label: LABELS[score], checks };
}

// Sem 0 O o 1 l I, que confundem quem copia a senha à mão.
const LOWER = 'abcdefghijkmnpqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%&*?-_+=';
const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

const cryptoFill = (arr) => globalThis.crypto.getRandomValues(arr);

// Sorteio sem viés: descarta valores acima do maior múltiplo de max.
function randomInt(max, fill) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  do fill(buf); while (buf[0] >= limit);
  return buf[0] % max;
}

export function generatePassword(length = 16, fill = cryptoFill) {
  if (!Number.isInteger(length) || length < 8) throw new RangeError('A senha gerada precisa ter pelo menos 8 caracteres.');
  const chars = [LOWER, UPPER, DIGITS, SYMBOLS].map((set) => set[randomInt(set.length, fill)]);
  while (chars.length < length) chars.push(ALL[randomInt(ALL.length, fill)]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1, fill);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS em tudo.

- [ ] **Step 5: Commit e entrega**

```bash
git add assets/js/lib/password.js tests/password.test.js
git commit -m "feat: add password strength scoring and secure generator

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.

---

### Task 4: Escudo gerado M3 e renderizador de SVG

**Files:**
- Create: `assets/js/components/svg.js`
- Modify: `assets/js/lib/crest.js` (troca `CREST_SHIELD_PATH`/`CREST_STRIPE_PATH` pelo M3; acrescenta `starInk`, `starPoints`, `crestTree`)
- Modify: `assets/js/components/team-crest.js` (arquivo inteiro reescrito abaixo)
- Modify: `.gitignore` (acrescenta `scratch-*.html`)
- Test: `tests/crest.test.js`

**Interfaces:**
- Consumes: `lighten`, `darken` (Tarefa 1); formato de árvore e `tests/helpers/svg-tree.js` (Tarefa 2).
- Produces:
  - `renderSvg(node): SVGElement | Text | null` em `components/svg.js`. Pula filhos `null`/`false`, ignora atributos `null`/`undefined`/`false`.
  - `uniqueId(prefix: string): string`, que devolve `prefix` + contador global (`crest1`, `av2`...).
  - `crestModel(team)` agora devolve `{ primary, secondary, ink, starInk, tag }`.
  - `CREST_PATHS = { outer, inner, stripe }`, `CREST_STARS = [[33, 24], [47, 35], [61, 46]]`.
  - `starPoints(cx, cy, r): string`, com 10 vértices `"x,y"` com uma casa decimal, o primeiro no topo.
  - `crestTree(team, { idPrefix = 'crest', label = 'Escudo do time' }): Node`.
  - `renderTeamCrest(team, { size })` mantém a mesma assinatura e as mesmas classes (`team-crest team-crest--{size}`).

- [ ] **Step 1: Atualizar os testes (que vão falhar)**

`tests/crest.test.js` inteiro:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  contrastRatio, inkFor, crestModel, crestTree, starPoints, CREST_PATHS, DARK_INK, LIGHT_INK,
} from '../assets/js/lib/crest.js';
import { nodes, ids, urlRefs, hasStyleAttr, texts } from './helpers/svg-tree.js';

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

test('crestModel usa as cores do time e calcula as tintas', () => {
  assert.deepEqual(crestModel({ tag: 'COR', color_primary: '#ffffff', color_secondary: '#000000' }),
    { primary: '#FFFFFF', secondary: '#000000', ink: DARK_INK, starInk: LIGHT_INK, tag: 'COR' });
});

test('crestModel cai nos padrões com dados inválidos', () => {
  assert.deepEqual(crestModel({ tag: 'x1', color_primary: 'verde', color_secondary: null }),
    { primary: '#00FF87', secondary: '#0B0F1A', ink: DARK_INK, starInk: LIGHT_INK, tag: 'VP' });
  assert.equal(crestModel(null).tag, 'VP');
});

test('estrelas usam a tinta de contraste da cor secundária', () => {
  assert.equal(crestModel({ color_secondary: '#FFFFFF' }).starInk, DARK_INK);
  assert.equal(crestModel({ color_secondary: '#0B0F1A' }).starInk, LIGHT_INK);
});

test('starPoints gera 10 vértices começando no topo', () => {
  const points = starPoints(50, 50, 4).split(' ');
  assert.equal(points.length, 10);
  assert.equal(points[0], '50.0,46.0');
});

test('crestTree desenha o M3 com ids prefixados e sigla com contorno', () => {
  const tree = crestTree({ tag: 'VPM', color_primary: '#0B0F1A', color_secondary: '#00FF87' }, { idPrefix: 'c9', label: 'Escudo do VP' });
  const list = ids(tree);
  assert.ok(list.every((id) => id.startsWith('c9-')));
  for (const ref of urlRefs(tree)) assert.ok(list.includes(ref), ref);
  assert.equal(hasStyleAttr(tree), false);
  assert.equal(tree[1]['aria-label'], 'Escudo do VP');
  assert.deepEqual(texts(tree), ['VPM']);
  const tag = nodes(tree).find(([t]) => t === 'text')[1];
  assert.equal(tag.fill, '#FFFFFF');
  assert.equal(tag.stroke, DARK_INK);
  assert.equal(tag['paint-order'], 'stroke');
  const stars = nodes(tree).filter(([t]) => t === 'polygon');
  assert.equal(stars.length, 3);
  assert.ok(stars.every(([, a]) => a.fill === DARK_INK));
  assert.ok(nodes(tree).some(([t, a]) => t === 'path' && a.d === CREST_PATHS.stripe));
});
```

(As estrelas ficam `DARK_INK` porque a secundária `#00FF87` é clara.)

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test tests/crest.test.js`
Expected: FAIL (`crestTree`, `starPoints` e `CREST_PATHS` não existem; `starInk` falta no `deepEqual`).

- [ ] **Step 3: Implementar `lib/crest.js`**

Substitua as duas constantes de path e `crestModel`, e acrescente o resto. O arquivo fica:

```js
// Escudo gerado (modelo M3): escudo na cor principal, faixa diagonal na secundária com três estrelas
// e sigla branca com contorno escuro, legível em qualquer combinação. Só dados; o DOM fica em components/svg.js.
import { DEFAULT_COLORS } from './team.js';
import { lighten, darken } from './shade.js';

export const DARK_INK = '#0B0F1A';
export const LIGHT_INK = '#FFFFFF';
export const CREST_PATHS = {
  outer: 'M50 6 L90 17 V50 C90 74 72 89 50 96 C28 89 10 74 10 50 V17 Z',
  inner: 'M50 11 L85 21 V50 C85 71 69 84 50 90 C31 84 15 71 15 50 V21 Z',
  stripe: 'M15 22 L26 12 L85 60 L85 76 Z',
};
export const CREST_STARS = [[33, 24], [47, 35], [61, 46]];

const COLOR_RE = /^#[0-9A-F]{6}$/i;
const TAG_FONT = "Oswald, 'Arial Narrow', sans-serif";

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
  return { primary, secondary, ink: inkFor(primary), starInk: inkFor(secondary), tag };
}

export function starPoints(cx, cy, r) {
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? r * 0.45 : r;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy - radius * Math.sin(angle)).toFixed(1)}`);
  }
  return points.join(' ');
}

export function crestTree(team, { idPrefix = 'crest', label = 'Escudo do time' } = {}) {
  const m = crestModel(team);
  const id = (name) => `${idPrefix}-${name}`;
  const url = (name) => `url(#${id(name)})`;
  const shade = (name, color) => ['linearGradient', { id: id(name), x1: 0, y1: 0, x2: 1, y2: 1 },
    ['stop', { offset: 0, 'stop-color': lighten(color, 0.22) }],
    ['stop', { offset: 0.55, 'stop-color': color }],
    ['stop', { offset: 1, 'stop-color': darken(color, 0.4) }]];

  return ['svg', { viewBox: '0 0 100 100', role: 'img', 'aria-label': label },
    ['defs', {},
      shade('primary', m.primary),
      shade('secondary', m.secondary),
      ['radialGradient', { id: id('gloss'), cx: '35%', cy: '20%', r: '60%' },
        ['stop', { offset: 0, 'stop-color': '#FFFFFF', 'stop-opacity': 0.45 }],
        ['stop', { offset: 1, 'stop-color': '#FFFFFF', 'stop-opacity': 0 }]],
      ['clipPath', { id: id('clip') }, ['path', { d: CREST_PATHS.inner }]],
      ['filter', { id: id('shadow'), x: '-20%', y: '-20%', width: '140%', height: '150%' },
        ['feDropShadow', { dx: 0, dy: 3, stdDeviation: 3, 'flood-color': '#000000', 'flood-opacity': 0.6 }]]],
    ['g', { filter: url('shadow') },
      ['path', { d: CREST_PATHS.outer, fill: url('secondary') }],
      ['path', { d: CREST_PATHS.inner, fill: url('primary') }],
      ['g', { 'clip-path': url('clip') }, ['path', { d: CREST_PATHS.stripe, fill: url('secondary') }]],
      ...CREST_STARS.map(([x, y]) => ['polygon', { points: starPoints(x, y, 3.4), fill: m.starInk }]),
      ['text', {
        x: 50, y: 78, 'text-anchor': 'middle', 'font-family': TAG_FONT, 'font-weight': 700, 'font-size': 18,
        'letter-spacing': 1, fill: LIGHT_INK, stroke: DARK_INK, 'stroke-width': 3.5, 'stroke-linejoin': 'round',
        'paint-order': 'stroke',
      }, m.tag],
      ['path', { d: CREST_PATHS.inner, fill: url('gloss') }]]];
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS em tudo.

- [ ] **Step 5: Criar `components/svg.js` e reescrever `team-crest.js`**

`assets/js/components/svg.js`:

```js
// Transforma as árvores [tag, attrs, ...filhos] de lib/avatar.js e lib/crest.js em SVG no DOM, sem innerHTML.
const SVG_NS = 'http://www.w3.org/2000/svg';
let counter = 0;

// Prefixo único para os ids internos de cada desenho (gradientes, filtros, recortes).
export function uniqueId(prefix) {
  counter += 1;
  return `${prefix}${counter}`;
}

export function renderSvg(node) {
  if (node == null || node === false) return null;
  if (!Array.isArray(node)) return document.createTextNode(String(node));
  const [tag, attrs = {}, ...children] = node;
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value != null && value !== false) el.setAttribute(key, String(value));
  }
  for (const child of children) {
    const rendered = renderSvg(child);
    if (rendered) el.append(rendered);
  }
  return el;
}
```

`assets/js/components/team-crest.js` inteiro:

```js
import { h } from './dom.js';
import { renderSvg, uniqueId } from './svg.js';
import { crestTree } from '../lib/crest.js';

export function renderTeamCrest(team, { size = 'md' } = {}) {
  const label = `Escudo do ${team?.name ?? 'time'}`;
  if (team?.crest_url) {
    return h('img', {
      class: `team-crest team-crest--${size}`, src: team.crest_url, alt: label, loading: 'lazy', referrerpolicy: 'no-referrer',
    });
  }
  const el = renderSvg(crestTree(team, { idPrefix: uniqueId('crest'), label }));
  el.setAttribute('class', `team-crest team-crest--${size}`);
  return el;
}
```

Confirme que nada mais usa os nomes antigos:

Run: `git grep -n "CREST_SHIELD_PATH\|CREST_STRIPE_PATH"`
Expected: nenhuma linha.

- [ ] **Step 6: Conferir no navegador**

Acrescente `scratch-*.html` ao `.gitignore`. Crie `scratch-crest.html` na raiz (não vai para o git):

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Oswald:wght@500;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
</head>
<body>
  <main id="out" class="container" style="display:flex;flex-wrap:wrap;gap:16px;padding:16px"></main>
  <script type="module">
    import { renderTeamCrest } from '/assets/js/components/team-crest.js';
    const combos = [['#0B0F1A', '#00FF87'], ['#E8344F', '#FFFFFF'], ['#0F8A3C', '#F5C542'], ['#FFFFFF', '#0B0F1A'], ['#F5C542', '#0D2A6B']];
    for (const [p, s] of combos) {
      for (const size of ['lg', 'md', 'xs']) {
        document.querySelector('#out').append(renderTeamCrest({ name: 'Teste', tag: 'VPM', color_primary: p, color_secondary: s }, { size }));
      }
    }
  </script>
</body>
</html>
```

Run (em outro terminal): `npm run dev` e abra `http://localhost:3000/scratch-crest.html` (ou tire um print com o Chrome headless).
Expected: 15 escudos M3. Em todas as cores, a sigla "VPM" aparece branca com contorno escuro e legível, a faixa diagonal tem três estrelas, e cada escudo tem gradiente próprio (nenhum escudo "rouba" a cor de outro). Depois de conferir, apague `scratch-crest.html`.

- [ ] **Step 7: Commit e entrega**

```bash
git add .gitignore assets/js/lib/crest.js assets/js/components/svg.js assets/js/components/team-crest.js tests/crest.test.js
git commit -m "feat: draw generated team crest as shaded M3 shield

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`. Em produção, abra a lista de times logado e confira o escudo gerado dos times sem escudo enviado.
