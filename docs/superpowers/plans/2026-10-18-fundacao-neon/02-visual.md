# Fundação Neon · Parte 2: visual (Tarefas 5 a 7)

Leia antes `00-overview.md`. As Tarefas 1 a 4 já estão na `main`.

---

### Task 5: Fontes self-hosted, `base.css` e cabeçalho padrão das páginas

**Files:**
- Create: `dev/fetch-fonts.mjs`, `assets/fonts/*.woff2`, `assets/css/hud.css`, `assets/css/shell.css` e `assets/css/states.css`. As três folhas novas começam só com o comentário de cabeçalho e são preenchidas nas Tarefas 6 e 8.
- Modify: `assets/css/base.css`, `vercel.json` (CSP) e os cabeçalhos dos 22 HTML (`*.html` e `app/*.html`).
- Temporário (criado, rodado e apagado nesta tarefa): `dev/neon-heads.mjs`.

**Interfaces:**
- Consumes: os tokens da Tarefa 4.
- Produces:
  - Famílias de fonte disponíveis: `Chakra Petch` (500/600/700), `Inter` (400–700), `JetBrains Mono` (500–700) e `Permanent Marker`.
  - Botões `.btn--primary`, `--secondary`, `--ghost`, `--danger` e `--google` com chanfro, desenhados pelas variáveis `--btn-edge`/`--btn-fill` nos pseudo-elementos.
  - `.panel` de vidro.
  - `@view-transition` ativo.
  - Toda página carrega, nesta ordem: `tokens.css`, `base.css`, `components.css`, `hud.css`, `shell.css`, `states.css` e `card.css`.

- [ ] **Step 1: Script para baixar as fontes**

`dev/fetch-fonts.mjs`:

```js
// Baixa as fontes do Google Fonts (só o subset latino) para /assets/fonts.
// Uso: node dev/fetch-fonts.mjs. Só precisa rodar de novo se as fontes mudarem.
import { writeFile, mkdir } from 'node:fs/promises';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const FAMILIES = [
  { slug: 'chakra-petch', query: 'Chakra+Petch:wght@500;600;700' },
  { slug: 'inter', query: 'Inter:wght@400;600;700' },
  { slug: 'jetbrains-mono', query: 'JetBrains+Mono:wght@500;700' },
  { slug: 'permanent-marker', query: 'Permanent+Marker' },
];
const EXPECTED = [
  'chakra-petch-500.woff2', 'chakra-petch-600.woff2', 'chakra-petch-700.woff2',
  'inter-latin.woff2', 'jetbrains-mono-latin.woff2', 'permanent-marker-latin.woff2',
];

const outDir = new URL('../assets/fonts/', import.meta.url);
await mkdir(outDir, { recursive: true });
const written = [];

for (const { slug, query } of FAMILIES) {
  const res = await fetch(`https://fonts.googleapis.com/css2?family=${query}&display=swap`, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${slug}: HTTP ${res.status}`);
  const css = await res.text();
  const blocks = [...css.matchAll(/\/\* latin \*\/\s*@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]);
  if (!blocks.length) throw new Error(`${slug}: bloco latin não encontrado`);
  const byUrl = new Map();
  for (const block of blocks) {
    const url = block.match(/url\((https:[^)]+\.woff2)\)/)[1];
    const weight = block.match(/font-weight:\s*(\d+)/)[1];
    if (!byUrl.has(url)) byUrl.set(url, weight);
  }
  // Um arquivo só = fonte variável (ou peso único): nome "-latin". Vários = um por peso.
  for (const [url, weight] of byUrl) {
    const name = byUrl.size === 1 ? `${slug}-latin.woff2` : `${slug}-${weight}.woff2`;
    const file = await fetch(url);
    if (!file.ok) throw new Error(`${name}: HTTP ${file.status}`);
    await writeFile(new URL(name, outDir), Buffer.from(await file.arrayBuffer()));
    written.push(name);
  }
}

const missing = EXPECTED.filter((n) => !written.includes(n));
if (missing.length) throw new Error(`Arquivos esperados não gerados: ${missing.join(', ')}. Gerados: ${written.join(', ')}`);
console.log('Fontes:', written.join(', '));
```

Run: `node dev/fetch-fonts.mjs`

Expected: `Fontes: chakra-petch-500.woff2, chakra-petch-600.woff2, chakra-petch-700.woff2, inter-latin.woff2, jetbrains-mono-latin.woff2, permanent-marker-latin.woff2`.

Se o Google passar a servir Inter ou JetBrains Mono como arquivos estáticos por peso, o script falha com a lista do que foi gerado. Nesse caso, ajuste os nomes aqui, no `@font-face` do Step 2 e em `PRECACHE` (`lib/sw-routes.js`, subindo `SHELL_VERSION`). Confira também `ls -la assets/fonts`: cada arquivo deve ter entre 10 KB e 120 KB.

- [ ] **Step 2: Fontes e fundo em `assets/css/base.css`**

No topo do arquivo, antes de `*, *::before, *::after`, insira:

```css
/* Fontes self-hosted, só o subset latino. */
@font-face { font-family: 'Chakra Petch'; src: url('/assets/fonts/chakra-petch-500.woff2') format('woff2'); font-weight: 500; font-style: normal; font-display: swap; }
@font-face { font-family: 'Chakra Petch'; src: url('/assets/fonts/chakra-petch-600.woff2') format('woff2'); font-weight: 600; font-style: normal; font-display: swap; }
@font-face { font-family: 'Chakra Petch'; src: url('/assets/fonts/chakra-petch-700.woff2') format('woff2'); font-weight: 700; font-style: normal; font-display: swap; }
@font-face { font-family: 'Inter'; src: url('/assets/fonts/inter-latin.woff2') format('woff2'); font-weight: 400 700; font-style: normal; font-display: swap; }
@font-face { font-family: 'JetBrains Mono'; src: url('/assets/fonts/jetbrains-mono-latin.woff2') format('woff2'); font-weight: 500 700; font-style: normal; font-display: swap; }
@font-face { font-family: 'Permanent Marker'; src: url('/assets/fonts/permanent-marker-latin.woff2') format('woff2'); font-weight: 400; font-style: normal; font-display: swap; }

```

Troque o bloco `body { ... }` inteiro (de `body {` até o `}` depois de `font: 400 16px/1.5 var(--font-body);`) por:

```css
body {
  margin: 0;
  min-height: 100dvh;
  background-color: var(--bg);
  color: var(--text);
  font: 400 16px/1.5 var(--font-body);
}

/* Fundo do app: scanlines, grade HUD, alambrado e brilhos neon. Camada fixa, então não repinta ao rolar. */
body::before {
  content: '';
  position: fixed; inset: 0; z-index: -1;
  pointer-events: none;
  background:
    repeating-linear-gradient(0deg, rgba(255, 255, 255, .022) 0 1px, transparent 1px 3px),
    linear-gradient(rgba(0, 229, 255, .05) 1px, transparent 1px) 0 0 / 26px 26px,
    linear-gradient(90deg, rgba(0, 229, 255, .05) 1px, transparent 1px) 0 0 / 26px 26px,
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22'%3E%3Cpath d='M0 11L11 0M11 22L22 11M0 11L11 22M11 0L22 11' stroke='%23ffffff' stroke-opacity='.05' stroke-width='1.2' fill='none'/%3E%3C/svg%3E"),
    radial-gradient(90% 40% at 100% 0%, rgba(255, 43, 214, .22), transparent 60%),
    radial-gradient(80% 35% at 0% 25%, rgba(0, 229, 255, .16), transparent 60%);
}
```

- [ ] **Step 3: Tipografia, links e painel em `base.css`**

Troque `a { color: var(--neon); text-underline-offset: 3px; }` e a linha seguinte (`a:hover ...`) por:

```css
a { color: var(--cyan); text-underline-offset: 3px; }
a:hover { color: var(--text); }
```

Troque o bloco `h1, h2, h3 { ... }` por:

```css
h1, h2, h3 {
  font-family: var(--font-display);
  font-weight: 700;
  letter-spacing: .06em;
  text-transform: uppercase;
  line-height: 1.1;
  margin: 0 0 var(--s-3);
}
```

Troque `:focus-visible { outline: 2px solid var(--neon); outline-offset: 2px; }` por:

```css
:focus-visible { outline: 2px solid var(--cyan); outline-offset: 3px; }
```

Troque o bloco `.panel { ... }` por:

```css
.panel {
  background: var(--surface-solid);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  padding: var(--s-5);
  box-shadow: inset 0 0 24px rgba(0, 229, 255, .04);
}
@supports (backdrop-filter: blur(1px)) {
  .panel { background: var(--surface); backdrop-filter: blur(10px); }
}
```

- [ ] **Step 4: Botões com chanfro em `base.css`**

Troque tudo de `/* Botões */` até a linha `.btn:disabled { ... }`, inclusive, por:

```css
/* Botões: o chanfro fica nos pseudo-elementos (borda em ::before, preenchimento em ::after),
   então o elemento não tem clip-path e o anel de foco e o brilho aparecem inteiros. */
.btn {
  --btn-edge: var(--line-strong);
  --btn-fill: var(--bg-2);
  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--s-2);
  min-height: 44px;
  padding: 0 var(--s-5);
  border: 0;
  background: none;
  color: var(--text);
  font: 700 .85rem/1 var(--font-display);
  text-transform: uppercase;
  letter-spacing: .08em;
  text-decoration: none;
  cursor: pointer;
  transition: transform .15s, filter .15s;
}
.btn::before, .btn::after {
  content: '';
  position: absolute;
  z-index: -1;
  clip-path: var(--cut);
  pointer-events: none;
}
.btn::before { inset: 0; background: var(--btn-edge); }
.btn::after { inset: 1px; background: var(--btn-fill); }
.btn:hover { transform: translateY(-1px); }

.btn--primary { --btn-edge: var(--grad-primary); --btn-fill: var(--grad-primary); color: var(--bg); }
.btn--primary:hover { color: var(--bg); filter: drop-shadow(var(--glow-magenta)); }
.btn--secondary { --btn-edge: var(--cyan); --btn-fill: #08141F; color: var(--cyan); }
.btn--secondary:hover { color: var(--text); filter: drop-shadow(var(--glow-cyan)); }
.btn--ghost { --btn-edge: var(--line); --btn-fill: var(--bg); color: var(--text-2); }
.btn--ghost:hover { color: var(--text); }
.btn--danger { --btn-edge: var(--danger); --btn-fill: var(--danger); color: var(--bg); }
.btn--danger:hover { color: var(--bg); }
.btn--google { --btn-edge: #FFFFFF; --btn-fill: #FFFFFF; color: #1F1F1F; text-transform: none; letter-spacing: 0; font-family: var(--font-body); }
.btn--google:hover { color: #1F1F1F; }
.btn--block { width: 100%; }
.btn--sm { min-height: 36px; padding: 0 var(--s-3); font-size: .78rem; }
.btn:disabled { opacity: .5; cursor: not-allowed; transform: none; filter: none; }
```

- [ ] **Step 5: Formulários e transições em `base.css`**

Troque `.req { color: var(--neon); }` por `.req { color: var(--magenta); }`.

No bloco `input, select, textarea { ... }`, troque `background: var(--bg-2);` e `border: 1px solid var(--border);` por:

```css
  background: var(--bg-2);
  border: 1px solid var(--line-strong);
```

Troque o bloco `input:focus, select:focus, textarea:focus { ... }` por:

```css
input:focus, select:focus, textarea:focus {
  border-color: var(--cyan);
  outline: none;
  box-shadow: 0 0 0 3px rgba(0, 229, 255, .25);
}
```

No fim do arquivo, acrescente:

```css
/* Transição entre páginas (MPA). O shell tem nome próprio (shell.css) e fica parado; o resto desliza. */
@view-transition { navigation: auto; }
::view-transition-old(root) { animation: vt-out .18s ease-in both; }
::view-transition-new(root) { animation: vt-in .22s ease-out both; }
@keyframes vt-out { to { opacity: 0; transform: translateY(-6px); } }
@keyframes vt-in { from { opacity: 0; transform: translateY(10px); } }
@media (prefers-reduced-motion: reduce) {
  @view-transition { navigation: none; }
}
```

Crie `assets/css/hud.css`, `assets/css/shell.css` e `assets/css/states.css` com uma linha cada:

```css
/* hud.css: preenchido na Tarefa 6. */
```

(troque `hud.css` pelo nome de cada arquivo e pela tarefa: `shell.css`, Tarefa 8; `states.css`, Tarefa 6).

- [ ] **Step 6: Cabeçalho padrão nos 22 HTML**

Crie `dev/neon-heads.mjs`:

```js
// Uso único (Tarefa 5): troca fontes do Google por locais, adiciona manifest e ícones, e padroniza as 7 folhas CSS.
import { readFile, writeFile, readdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const files = [
  ...(await readdir(root)).filter((f) => f.endsWith('.html')),
  ...(await readdir(new URL('app/', root))).filter((f) => f.endsWith('.html')).map((f) => `app/${f}`),
];

const BLOCK = [
  '<meta name="theme-color" content="#05060C">',
  '<link rel="manifest" href="/manifest.webmanifest">',
  '<link rel="apple-touch-icon" href="/assets/img/icons/apple-touch-icon.png">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
  '<link rel="preload" href="/assets/fonts/chakra-petch-700.woff2" as="font" type="font/woff2" crossorigin>',
  '<link rel="preload" href="/assets/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>',
  ...['tokens', 'base', 'components', 'hud', 'shell', 'states', 'card']
    .map((n) => `<link rel="stylesheet" href="/assets/css/${n}.css">`),
];

for (const file of files) {
  const url = new URL(file, root);
  const lines = (await readFile(url, 'utf8')).split('\n');
  const out = [];
  let inserted = false;
  for (const line of lines) {
    const t = line.trim();
    if (t.includes('fonts.googleapis.com') || t.includes('fonts.gstatic.com')) continue;
    if (t.startsWith('<meta name="theme-color"')) continue;
    if (t.startsWith('<link rel="stylesheet" href="/assets/css/')) {
      if (!inserted) {
        const indent = line.match(/^\s*/)[0];
        out.push(...BLOCK.map((b) => indent + b));
        inserted = true;
      }
      continue;
    }
    if (t === '<meta name="viewport" content="width=device-width, initial-scale=1">') {
      out.push(line.replace('initial-scale=1"', 'initial-scale=1, viewport-fit=cover"'));
      continue;
    }
    out.push(line);
  }
  if (!inserted) throw new Error(`${file}: nenhuma folha /assets/css encontrada`);
  await writeFile(url, out.join('\n'));
  console.log('ok', file);
}
```

Run: `node dev/neon-heads.mjs`
Expected: 22 linhas `ok ...`.

Confira:

```bash
grep -L "viewport-fit=cover" *.html app/*.html     # esperado: vazio
grep -l "fonts.googleapis" *.html app/*.html      # esperado: vazio
grep -c "assets/css/" app/quadra.html             # esperado: 7 (o leaflet.css fica em /assets/vendor)
git diff --stat                                   # 22 HTML alterados
```

Em `app/quadra.html`, `app/quadras.html`, `app/local.html` e `app/local-novo.html`, a linha do `leaflet.css` fica **antes** do bloco novo, e as folhas do app vêm depois. Confira com `sed -n 1,30p app/quadra.html`. Depois apague o script: `rm dev/neon-heads.mjs`.

O `manifest.webmanifest` e os ícones só passam a existir na Tarefa 9. Até lá, o navegador registra um 404 para eles no console, o que é esperado e não quebra nada.

- [ ] **Step 7: CSP em `vercel.json`**

No valor de `Content-Security-Policy`, troque:
- `style-src 'self' https://fonts.googleapis.com` por `style-src 'self'`
- `font-src https://fonts.gstatic.com` por `font-src 'self'`

- [ ] **Step 8: Verificar**

Run: `npm test`
Expected: PASS.

Rode `npm run dev` e tire prints com o Chrome headless:

```bash
CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=1280,1100 --virtual-time-budget=4000 --screenshot="$TEMP/neon-home.png" http://localhost:3000/
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=1280,900 --virtual-time-budget=4000 --screenshot="$TEMP/neon-login.png" http://localhost:3000/login.html
```

Abra os PNG (Read tool). Confira:
- Títulos em Chakra Petch, corpo em Inter.
- Fundo com grade e brilhos.
- Botão primário com gradiente ciano para magenta e cantos chanfrados.
- Botão do Google branco.

Pare o servidor.

- [ ] **Step 9: Commit**

```bash
git add dev/fetch-fonts.mjs assets/fonts assets/css vercel.json *.html app/*.html
git commit -m "feat: self-host fonts and apply Neon base styles to every page

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, faça a rotina de entrega. Em produção, confira no console de https://varzeapro.vercel.app/login.html que nenhuma fonte foi bloqueada pela CSP. Erros 404 de `manifest.webmanifest` e `apple-touch-icon.png` são esperados até a Tarefa 9.

---

### Task 6: Componentes, HUD e estados

**Files:**
- Create: `assets/js/components/states.js`
- Modify: `assets/css/components.css`, `assets/css/hud.css`, `assets/css/states.css`, `assets/js/components/toast.js`

**Interfaces:**
- Consumes: `h()` de `components/dom.js` e `translateError(err)` de `core/errors.js`.
- Produces:
  - Classes de `hud.css`:
    - `.mono` (leitura mono).
    - `.hud-panel`, com `.hud-panel__head`, `.hud-panel__title` (prefixo `// ` automático) e `.hud-panel__meta`.
    - `.brk` (colchetes de mira).
    - `.hex-level`, com um `<span>` interno.
    - `.xp-bar`, com `.xp-bar__fill` (as mesmas classes de hoje).
    - `.readout`, com `<b>`.
    - `.tag-street` e `.diamond` (`.is-done` quando concluída).
  - `components/states.js`:
    - `skeleton(kind)`, com `kind` em `'card' | 'list' | 'panel'`.
    - `emptyState({ icon, title, text, action })`: `icon` é um `Node` opcional; `action` é `{ label, href }` ou `{ label, onClick }`.
    - `errorState({ error, onRetry })`.
  - `toast.js`: `showToast(message, type = 'info', ms = 4000, action = null)`.
    - `type` ganha o valor `'achievement'`.
    - `ms = 0` mantém o toast até o clique.
    - `action = { label, onClick }`.

- [ ] **Step 1: Preencher `assets/css/hud.css`**

```css
/* Peças de HUD: painel com colchetes, nível hexagonal, barra de XP segmentada, leituras mono e tag de rua. */
.mono { font-family: var(--font-mono); font-size: .75rem; letter-spacing: .06em; color: var(--cyan); }

.hud-panel {
  position: relative;
  padding: var(--s-4);
  background: var(--surface-solid);
  border: 1px solid var(--line);
  box-shadow: inset 0 0 24px rgba(0, 229, 255, .05);
}
@supports (backdrop-filter: blur(1px)) {
  .hud-panel { background: var(--surface); backdrop-filter: blur(10px); }
}
.hud-panel__head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: var(--s-1) var(--s-2); margin-bottom: var(--s-3); }
.hud-panel__title { margin: 0; font: 700 .9rem var(--font-display); text-transform: uppercase; letter-spacing: .08em; }
/* O texto alternativo vazio ("/ ''") evita que leitores de tela leiam as barras; quem não entende a sintaxe usa a primeira linha. */
.hud-panel__title::before { content: '// '; content: '// ' / ''; color: var(--cyan); }
.hud-panel__meta { font: 500 .75rem var(--font-mono); letter-spacing: .06em; color: var(--magenta); }

/* Colchetes de mira nos cantos */
.brk { position: relative; }
.brk::before, .brk::after {
  content: '';
  position: absolute;
  width: 12px; height: 12px;
  border: 2px solid var(--cyan);
  pointer-events: none;
}
.brk::before { top: -1px; left: -1px; border-right: 0; border-bottom: 0; }
.brk::after { bottom: -1px; right: -1px; border-left: 0; border-top: 0; }

/* Nível em hexágono com borda em gradiente */
.hex-level {
  --hex: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
  flex: none;
  display: grid; place-items: center;
  width: 44px; height: 48px;
  clip-path: var(--hex);
  background: var(--grad-primary);
}
.hex-level > span {
  display: grid; place-items: center;
  width: 38px; height: 42px;
  clip-path: var(--hex);
  background: var(--bg);
  font: 700 1rem var(--font-display);
  color: var(--text);
}

/* Barra de XP segmentada */
.xp-bar { position: relative; height: 8px; background: rgba(0, 229, 255, .1); }
.xp-bar__fill {
  height: 100%; width: 0;
  background: repeating-linear-gradient(90deg, var(--cyan) 0 6px, transparent 6px 8px);
  filter: drop-shadow(0 0 4px var(--cyan));
  transition: width 1.2s cubic-bezier(.2, .8, .2, 1);
}

.readout { font: 500 .75rem/1.7 var(--font-mono); letter-spacing: .06em; color: var(--cyan); }
.readout b { color: var(--text); font-weight: 700; }

/* Tag de pichação: decorativa, sempre com aria-hidden, no máximo uma por tela. */
.tag-street {
  display: inline-block;
  font: 400 1.1rem/1 var(--font-tag);
  color: var(--magenta);
  text-shadow: 0 0 10px rgba(255, 43, 214, .85);
  transform: rotate(-6deg);
  pointer-events: none;
}

/* Losango de missão */
.diamond { flex: none; width: 14px; height: 14px; border: 1.5px solid var(--cyan); transform: rotate(45deg) scale(.8); }
.diamond.is-done { background: var(--magenta); border-color: var(--magenta); box-shadow: var(--glow-magenta); }
```

- [ ] **Step 2: Preencher `assets/css/states.css`**

```css
/* Estados padrão: carregando (skeleton), vazio e erro. */
.skeleton { display: grid; gap: var(--s-3); }
.skeleton__block {
  height: 14px;
  border-radius: var(--r-sm);
  background: linear-gradient(90deg, rgba(0, 229, 255, .06) 25%, rgba(0, 229, 255, .16) 50%, rgba(0, 229, 255, .06) 75%) 0 0 / 200% 100%;
  animation: skeleton-sweep 1.4s linear infinite;
}
.skeleton__block--title { height: 20px; width: 45%; }
.skeleton__block--short { width: 60%; }
.skeleton__block--card {
  justify-self: center;
  width: min(240px, 64vw);
  height: auto;
  aspect-ratio: 5 / 7;
  border-radius: 0;
  clip-path: polygon(50% 0, 100% 5%, 100% 86%, 50% 100%, 0 86%, 0 5%);
}
@keyframes skeleton-sweep { to { background-position: -200% 0; } }

.empty-state { display: grid; justify-items: center; gap: var(--s-2); padding: var(--s-5) var(--s-3); text-align: center; }
.empty-state__icon { color: var(--cyan); filter: drop-shadow(var(--glow-cyan)); }
.empty-state__icon svg { display: block; width: 40px; height: 40px; }
.empty-state__title { margin: 0; font: 700 1rem var(--font-display); text-transform: uppercase; letter-spacing: .06em; }
.empty-state__text { margin: 0; color: var(--text-2); max-width: 34ch; }

.error-state {
  display: grid; gap: var(--s-2); justify-items: start;
  padding: var(--s-4);
  border-left: 3px solid var(--danger);
  background: rgba(255, 77, 109, .08);
}
.error-state p { margin: 0; }
```

- [ ] **Step 3: Criar `assets/js/components/states.js`**

```js
import { h } from './dom.js';
import { translateError } from '../core/errors.js';

// Formatos de skeleton. Quem usa marca o contêiner com aria-busy="true" até os dados chegarem.
const LAYOUTS = {
  card: ['card'],
  list: ['title', 'line', 'short', 'line', 'short', 'line'],
  panel: ['title', 'line', 'short'],
};

export function skeleton(kind = 'panel') {
  const parts = LAYOUTS[kind] ?? LAYOUTS.panel;
  return h('div', { class: 'skeleton', 'aria-hidden': 'true' },
    parts.map((part) => h('div', { class: `skeleton__block skeleton__block--${part}` })));
}

function actionButton(action) {
  if (!action) return null;
  if (action.href) return h('a', { class: 'btn btn--primary btn--sm', href: action.href }, action.label);
  return h('button', { class: 'btn btn--primary btn--sm', type: 'button', onclick: action.onClick }, action.label);
}

export function emptyState({ icon = null, title, text = '', action = null }) {
  return h('div', { class: 'empty-state' },
    icon ? h('span', { class: 'empty-state__icon', 'aria-hidden': 'true' }, icon) : null,
    h('p', { class: 'empty-state__title' }, title),
    text ? h('p', { class: 'empty-state__text' }, text) : null,
    actionButton(action));
}

export function errorState({ error, onRetry = null }) {
  return h('div', { class: 'error-state', role: 'alert' },
    h('p', {}, translateError(error)),
    onRetry ? h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: onRetry }, 'Tentar de novo') : null);
}
```

- [ ] **Step 4: Toast com ação e tipo `achievement`**

Troque o corpo de `showToast` em `assets/js/components/toast.js` (a função inteira) por:

```js
// ms = 0 mantém o toast até o usuário agir. action = { label, onClick } opcional.
export function showToast(message, type = 'info', ms = 4000, action = null) {
  if (!host) {
    host = h('div', { class: 'toast-host', 'aria-live': 'polite' });
    document.body.append(host);
  }
  const dismiss = () => {
    el.classList.add('toast--out');
    setTimeout(() => el.remove(), 300);
  };
  const el = h('div', { class: `toast toast--${type}`, role: type === 'error' ? 'alert' : 'status' },
    type === 'achievement' ? h('span', { class: 'toast__tag', 'aria-hidden': 'true' }, 'boa!') : null,
    h('span', { class: 'toast__text' }, message),
    action
      ? h('button', {
        class: 'btn btn--secondary btn--sm toast__action',
        type: 'button',
        onclick: () => { dismiss(); action.onClick(); },
      }, action.label)
      : null);
  host.append(el);
  if (ms > 0) setTimeout(dismiss, ms);
}
```

- [ ] **Step 5: Ajustes em `assets/css/components.css`**

**Toast.** Troque o bloco que vai de `.toast {` até `.toast--out { ... }`, inclusive, por:

```css
.toast {
  display: flex; align-items: center; gap: var(--s-3);
  padding: var(--s-3) var(--s-4);
  background: var(--surface-solid);
  border: 1px solid var(--line);
  border-left: 3px solid var(--cyan);
  box-shadow: var(--shadow-card);
  animation: toast-in .25s ease-out;
  transition: opacity .3s, transform .3s;
}
.toast__text { flex: 1; }
.toast__tag { font: 400 1rem/1 var(--font-tag); color: var(--magenta); text-shadow: 0 0 8px rgba(255, 43, 214, .8); transform: rotate(-6deg); }
.toast--success { border-left-color: var(--success); }
.toast--error { border-left-color: var(--danger); }
.toast--achievement { border-left-color: var(--magenta); box-shadow: var(--shadow-card), var(--glow-magenta); }
.toast--out { opacity: 0; transform: translateY(8px); }
```

**Toast acima da bottom nav.** Troque, dentro de `.toast-host { ... }`, a linha `position: fixed; left: 50%; bottom: var(--s-5); z-index: 50;` por:

```css
  position: fixed; left: 50%; bottom: calc(var(--s-5) + var(--toast-offset, 0px)); z-index: 50;
```

**Diálogo.** No bloco `.dialog { ... }`, troque as linhas de `border`, `border-radius` e `background` por:

```css
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--surface-solid);
```

**Barra de XP antiga.** Apague o bloco `/* Barra de XP */` inteiro (`.xp-bar` e `.xp-bar__fill`), porque ele agora fica em `hud.css`.

**Selos.** Troque o bloco `.badge { ... }` por:

```css
.badge {
  display: inline-block;
  padding: 2px var(--s-2);
  border-radius: var(--r-sm);
  border: 1px solid var(--line-strong);
  font: 600 .72rem var(--font-mono); text-transform: uppercase; letter-spacing: .06em;
}
```

**Chips.** Troque o bloco `.chip { ... }` e a linha `.chip[aria-pressed='true'] { ... }` por:

```css
.chip {
  --btn-edge: var(--line-strong);
  --btn-fill: var(--bg-2);
  position: relative; isolation: isolate;
  min-height: 36px; padding: 0 var(--s-3); cursor: pointer;
  border: 0; background: none; color: var(--text);
  font: 600 .78rem var(--font-display); text-transform: uppercase; letter-spacing: .06em;
}
.chip::before, .chip::after { content: ''; position: absolute; z-index: -1; clip-path: var(--cut-sm); pointer-events: none; }
.chip::before { inset: 0; background: var(--btn-edge); }
.chip::after { inset: 1px; background: var(--btn-fill); }
.chip[aria-pressed='true'] { --btn-edge: var(--cyan); --btn-fill: var(--cyan); color: var(--bg); }
```

**Swatch.** Troque a linha `.swatch:focus-visible, .pair:focus-visible { outline: 3px solid var(--info); outline-offset: 2px; }`, e a seguinte, `.chip:focus-visible { ... }`, para usar `var(--cyan)` no lugar de `var(--info)`. É a mesma cor, só fica mais claro.

- [ ] **Step 6: Verificar**

Run: `npm test`
Expected: PASS.

Rode `npm run dev`. Abra `http://localhost:3000/cadastro.html` no Chrome a 375px (DevTools) e confira:
- Os botões estão chanfrados.
- Os inputs têm foco ciano.
- O medidor de senha continua funcionando.

Depois, no console da página, rode:

```js
const { showToast } = await import('/assets/js/components/toast.js');
showToast('Carta completa', 'achievement', 0, { label: 'Ver', onClick: () => console.log('ok') });
```

Confira que o toast aparece com a tag "boa!", não some sozinho e, ao clicar em "Ver", some e imprime `ok`.

- [ ] **Step 7: Commit**

```bash
git add assets/css/components.css assets/css/hud.css assets/css/states.css assets/js/components/states.js assets/js/components/toast.js
git commit -m "feat: add HUD pieces, default states and achievement toast

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, faça a rotina de entrega.

---

### Task 7: Carta holográfica e palco da carta

**Files:**
- Modify: `assets/css/card.css`, `assets/js/components/player-card.js`, `assets/js/pages/perfil.js:29`, `assets/js/pages/jogador.js:39`

**Interfaces:**
- Consumes: os tokens e `.readout` e `.tag-street` da Tarefa 6.
- Produces:
  - `renderPlayerCard(profile, { flippable, size, team, mine = false })`. Com `mine: true`, a carta recebe a classe `pcard--mine` (`view-transition-name: my-card`).
  - Classes `.card-stage`, `.card-stage__ring`, `.card-stage__arc`, `.card-stage__readout--left` e `.card-stage__readout--right`, usadas pelo Painel na Tarefa 10.

- [ ] **Step 1: Reflexo holográfico em `card.css`**

Na regra `.pcard { ... }`, troque `filter: drop-shadow(var(--shadow-card));` por:

```css
  filter: drop-shadow(var(--shadow-card)) drop-shadow(0 0 18px rgba(0, 229, 255, .25));
```

Troque o bloco de `/* Brilho que passa pela carta */` até a linha `@keyframes pcard-shine { ... }`, inclusive, por:

```css
/* Reflexo holográfico que percorre a carta */
.pcard__face::after {
  content: '';
  position: absolute; inset: 0;
  background: linear-gradient(105deg, transparent 30%, rgba(255, 255, 255, .55) 45%, rgba(255, 43, 214, .35) 52%, transparent 65%) 0 0 / 250% 100%;
  mix-blend-mode: overlay;
  animation: pcard-holo 3.5s linear infinite;
  pointer-events: none;
}
@keyframes pcard-holo { from { background-position: 150% 0; } to { background-position: -150% 0; } }

/* A carta do próprio jogador "voa" entre Painel, Perfil e Minha carta. */
.pcard--mine { view-transition-name: my-card; }
```

No fim do arquivo, acrescente:

```css
/* Palco da carta (Painel): anel tracejado, arco girando e atributos em leitura mono dos dois lados. */
.card-stage {
  --stage-card: 210px;
  position: relative;
  display: grid; place-items: center;
  min-height: calc(var(--stage-card) * 1.6);
}
.card-stage .pcard { --card-w: var(--stage-card); }
.card-stage__ring, .card-stage__arc {
  position: absolute; left: 50%; top: 50%;
  translate: -50% -50%;
  border-radius: 50%;
  pointer-events: none;
}
.card-stage__ring { width: calc(var(--stage-card) * 1.45); aspect-ratio: 1; border: 1px dashed rgba(0, 229, 255, .35); }
.card-stage__arc {
  width: calc(var(--stage-card) * 1.22); aspect-ratio: 1;
  border: 2px solid transparent;
  border-top-color: var(--magenta);
  border-left-color: var(--cyan);
  filter: drop-shadow(0 0 6px var(--magenta));
  animation: stage-spin 6s linear infinite;
}
@keyframes stage-spin { to { rotate: 360deg; } }
.card-stage__readout { position: absolute; z-index: 1; }
.card-stage__readout--left { left: 0; top: 16%; }
.card-stage__readout--right { right: 0; bottom: 16%; text-align: right; }
.card-stage .tag-street { position: absolute; right: 2%; top: 2%; z-index: 1; transform: rotate(10deg); }
@media (min-width: 420px) { .card-stage { --stage-card: 240px; } }
```

- [ ] **Step 2: Opção `mine` em `player-card.js`**

Troque a assinatura:

```js
export function renderPlayerCard(profile, { flippable = true, size = 'md', team = null } = {}) {
```

por:

```js
export function renderPlayerCard(profile, { flippable = true, size = 'md', team = null, mine = false } = {}) {
```

E troque:

```js
    class: `pcard pcard--${division.key} pcard--${size}${flippable ? ' pcard--flippable' : ''}`,
```

por:

```js
    class: `pcard pcard--${division.key} pcard--${size}${flippable ? ' pcard--flippable' : ''}${mine ? ' pcard--mine' : ''}`,
```

- [ ] **Step 3: Marcar a própria carta no Perfil e em Minha carta**

Em `assets/js/pages/perfil.js:29`, troque `{ size: 'lg', team: membership?.team }` por `{ size: 'lg', team: membership?.team, mine: true }`.

Em `assets/js/pages/jogador.js:39`, troque `renderPlayerCard(player, { size: 'lg', team: membership?.team })` por `renderPlayerCard(player, { size: 'lg', team: membership?.team, mine: player.id === me.id })`.

O Painel ganha `mine: true` na Tarefa 10. `player.id` existe porque `PUBLIC_COLUMNS` em `core/api.js` inclui `id`.

- [ ] **Step 4: Verificar**

Run: `npm test`
Expected: PASS.

Rode `npm run dev` e abra `http://localhost:3000/` (a landing tem a carta de exemplo). Confira o reflexo holo passando pela carta, o brilho ciano em volta e o número e os atributos em Chakra Petch. Com "Emular prefers-reduced-motion: reduce" ligado no DevTools (Rendering), o reflexo para.

- [ ] **Step 5: Commit**

```bash
git add assets/css/card.css assets/js/components/player-card.js assets/js/pages/perfil.js assets/js/pages/jogador.js
git commit -m "feat: holographic player card and card stage

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, faça a rotina de entrega.
