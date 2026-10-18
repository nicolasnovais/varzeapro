# Fundação Neon · Parte 4: PWA (Tarefa 9)

Leia antes `00-overview.md`. As Tarefas 1 a 8 já estão na `main`.

---

### Task 9: Ícones, manifest, service worker, offline, instalar app e atualização

**Files:**
- Create:
  - Fontes dos ícones (só desenvolvimento): `dev/icons/icon-page.html`, `dev/icons/icon-maskable.html`, `dev/icons/resize.py`.
  - Ícones: `assets/img/icons/icon-512.png`, `icon-192.png`, `icon-maskable-512.png`, `apple-touch-icon.png`.
  - PWA: `manifest.webmanifest`, `sw.js`, `offline.html`.
  - Código: `assets/js/pages/offline.js`, `assets/js/lib/install.js`, `assets/js/components/pwa.js`.
  - Testes: `tests/install.test.js`, `tests/manifest.test.js`.
- Modify:
  - `assets/img/favicon.svg`
  - `assets/js/components/boot.js`
  - `assets/js/components/app-shell.js` (item "Instalar app")
  - `assets/css/shell.css` (passos de instalação)
  - `vercel.json`

**Interfaces:**
- Consumes:
  - `SHELL_CACHE`, `RUNTIME_CACHE`, `OFFLINE_URL`, `PRECACHE` e `classifyRequest` de `lib/sw-routes.js` (Tarefa 3).
  - `openSheet` (Tarefa 8), `icon` (Tarefa 8) e `showToast` com ação (Tarefa 6).
  - A lista interna `menuFactories` de `app-shell.js` (Tarefa 8).
- Produces (Tarefa 10):
  - `lib/install.js`:
    - `isIosDevice(userAgent, maxTouchPoints)` devolve um booleano.
    - `isStandaloneDisplay({ displayModeStandalone, navigatorStandalone })` devolve um booleano.
    - `installMode({ standalone, hasPrompt, ios })` devolve `'installed' | 'prompt' | 'ios' | 'manual'`.
  - `components/pwa.js`:
    - `initPwa()`, chamado por `boot()`.
    - `isStandalone()` devolve um booleano.
    - `isInstalled()`: standalone ou flag `vp.installed`.
    - `currentInstallMode()`.
    - `startInstall(opener)`.

- [ ] **Step 1: Write the failing tests**

`tests/install.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isIosDevice, isStandaloneDisplay, installMode } from '../assets/js/lib/install.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36';

test('detecta iPhone e iPad (que se apresenta como Mac com toque)', () => {
  assert.equal(isIosDevice(IPHONE, 5), true);
  assert.equal(isIosDevice(IPAD_DESKTOP, 5), true);
  assert.equal(isIosDevice(IPAD_DESKTOP, 0), false, 'Mac de verdade');
  assert.equal(isIosDevice(ANDROID, 5), false);
  assert.equal(isIosDevice(undefined, undefined), false);
});

test('standalone por display-mode ou navigator.standalone', () => {
  assert.equal(isStandaloneDisplay({ displayModeStandalone: true }), true);
  assert.equal(isStandaloneDisplay({ navigatorStandalone: true }), true);
  assert.equal(isStandaloneDisplay({}), false);
  assert.equal(isStandaloneDisplay(), false);
});

test('modo de instalação', () => {
  assert.equal(installMode({ standalone: true, hasPrompt: true, ios: false }), 'installed');
  assert.equal(installMode({ standalone: false, hasPrompt: true, ios: false }), 'prompt');
  assert.equal(installMode({ standalone: false, hasPrompt: false, ios: true }), 'ios');
  assert.equal(installMode({ standalone: false, hasPrompt: false, ios: false }), 'manual');
});
```

`tests/manifest.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', root), 'utf8'));
const exists = (path) => existsSync(new URL(path.slice(1), root));

test('campos obrigatórios do manifest', () => {
  assert.equal(manifest.name, 'VarzeaPro');
  assert.equal(manifest.short_name, 'VarzeaPro');
  assert.equal(manifest.lang, 'pt-BR');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.background_color, '#05060C');
  assert.equal(manifest.theme_color, '#05060C');
  assert.ok(manifest.start_url.startsWith(manifest.scope), 'start_url dentro do scope');
  assert.ok(manifest.start_url.startsWith('/app/painel.html'));
});

test('ícones 192 e 512, um maskable, todos existentes', () => {
  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
  for (const i of manifest.icons) {
    assert.equal(i.type, 'image/png');
    assert.ok(exists(i.src), `ícone ausente: ${i.src}`);
  }
});

test('atalhos Quadras e Meu time', () => {
  assert.deepEqual(manifest.shortcuts.map((s) => [s.name, s.url]),
    [['Quadras', '/app/quadras.html'], ['Meu time', '/app/times.html']]);
});

test('apple-touch-icon e página offline existem', () => {
  assert.ok(exists('/assets/img/icons/apple-touch-icon.png'));
  assert.ok(exists('/offline.html'));
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/install.test.js tests/manifest.test.js`
Expected: FAIL. Faltam `install.js` e `manifest.webmanifest`.

- [ ] **Step 3: `assets/js/lib/install.js`**

```js
// Detecção de instalação (PWA), pura para os testes. Quem chama passa os dados do navegador.
export function isIosDevice(userAgent = '', maxTouchPoints = 0) {
  // iPad no iPadOS 13+ se apresenta como Mac; o toque denuncia.
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

export function isStandaloneDisplay({ displayModeStandalone = false, navigatorStandalone = false } = {}) {
  return Boolean(displayModeStandalone || navigatorStandalone);
}

export function installMode({ standalone, hasPrompt, ios }) {
  if (standalone) return 'installed';
  if (hasPrompt) return 'prompt';
  if (ios) return 'ios';
  return 'manual';
}
```

- [ ] **Step 4: Gerar os ícones**

`dev/icons/icon-page.html`. É o ícone "any": hexágono grande, para 512, 192 e apple-touch:

```html
<!doctype html>
<html><head><meta charset="utf-8">
<style>
  @font-face { font-family: 'Chakra Petch'; src: url('/assets/fonts/chakra-petch-700.woff2') format('woff2'); font-weight: 700; }
  html, body { margin: 0; background: #05060C; }
  svg { display: block; }
</style></head>
<body>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00E5FF"/><stop offset="1" stop-color="#FF2BD6"/></linearGradient>
    <radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FF2BD6" stop-opacity=".35"/><stop offset="1" stop-color="#FF2BD6" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="512" height="512" fill="#05060C"/>
  <circle cx="256" cy="256" r="240" fill="url(#glow)"/>
  <g transform="translate(256 256) scale(SCALE) translate(-256 -256)">
    <polygon points="256,56 429,156 429,356 256,456 83,356 83,156" fill="url(#g)"/>
    <polygon points="256,84 405,170 405,342 256,428 107,342 107,170" fill="#05060C"/>
    <text x="256" y="306" text-anchor="middle" font-family="Chakra Petch, Arial Black, sans-serif" font-weight="700" font-size="150" letter-spacing="4" fill="#E9F2FF">VP</text>
  </g>
</svg>
</body></html>
```

Troque `SCALE` por `1`. Copie o arquivo para `dev/icons/icon-maskable.html` com `SCALE` = `0.72`, para o hexágono caber na zona segura de 80% dos ícones maskable.

`dev/icons/resize.py`:

```python
# Gera 192 e apple-touch (180) a partir do PNG de 512. Uso: python dev/icons/resize.py
from PIL import Image

src = Image.open('assets/img/icons/icon-512.png').convert('RGB')
src.resize((192, 192), Image.LANCZOS).save('assets/img/icons/icon-192.png', optimize=True)
src.resize((180, 180), Image.LANCZOS).save('assets/img/icons/apple-touch-icon.png', optimize=True)
print('ok')
```

Rode, com `npm run dev` ligado:

```bash
mkdir -p assets/img/icons
CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=512,512 --virtual-time-budget=3000 --screenshot="$PWD/assets/img/icons/icon-512.png" http://localhost:3000/dev/icons/icon-page.html
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=512,512 --virtual-time-budget=3000 --screenshot="$PWD/assets/img/icons/icon-maskable-512.png" http://localhost:3000/dev/icons/icon-maskable.html
python dev/icons/resize.py
python -c "from PIL import Image; [print(f, Image.open('assets/img/icons/'+f).size) for f in ['icon-512.png','icon-maskable-512.png','icon-192.png','apple-touch-icon.png']]"
```

Expected: `(512, 512)`, `(512, 512)`, `(192, 192)` e `(180, 180)`. Abra `icon-512.png` e `icon-maskable-512.png` (Read tool) e confira:
- Hexágono com borda em gradiente e "VP" em Chakra Petch.
- No maskable, há folga em volta.

Se o Chrome gerar a imagem com uma faixa branca (largura mínima do headless), troque `--window-size=512,512` por `--window-size=512,600` e recorte com Pillow: `Image.open(p).crop((0,0,512,512)).save(p)`.

Troque `assets/img/favicon.svg` por:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00E5FF"/><stop offset="1" stop-color="#FF2BD6"/></linearGradient></defs>
  <polygon points="32,2 58,17 58,47 32,62 6,47 6,17" fill="url(#g)"/>
  <polygon points="32,7 54,20 54,44 32,57 10,44 10,20" fill="#05060C"/>
  <text x="32" y="40" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="19" fill="#E9F2FF">VP</text>
</svg>
```

- [ ] **Step 5: `manifest.webmanifest`**

```json
{
  "id": "/app/painel.html",
  "name": "VarzeaPro",
  "short_name": "VarzeaPro",
  "description": "Sua carta de jogador, seu time e as quadras da várzea num só lugar.",
  "lang": "pt-BR",
  "start_url": "/app/painel.html?origem=app",
  "scope": "/",
  "display": "standalone",
  "orientation": "portrait",
  "background_color": "#05060C",
  "theme_color": "#05060C",
  "icons": [
    { "src": "/assets/img/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/assets/img/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "/assets/img/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ],
  "shortcuts": [
    { "name": "Quadras", "url": "/app/quadras.html", "icons": [{ "src": "/assets/img/icons/icon-192.png", "sizes": "192x192", "type": "image/png" }] },
    { "name": "Meu time", "url": "/app/times.html", "icons": [{ "src": "/assets/img/icons/icon-192.png", "sizes": "192x192", "type": "image/png" }] }
  ]
}
```

- [ ] **Step 6: Página offline**

`offline.html`:

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Sem conexão · VarzeaPro</title>
  <meta name="theme-color" content="#05060C">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <link rel="stylesheet" href="/assets/css/hud.css">
  <script type="module" src="/assets/js/pages/offline.js"></script>
</head>
<body>
  <main class="container container--narrow page">
    <section class="hud-panel brk stack">
      <span class="tag-street" aria-hidden="true">sem sinal</span>
      <h1>Você está offline</h1>
      <p class="muted">Sem internet agora. Quando a conexão voltar, toque em "Tentar de novo".</p>
      <button id="retry" class="btn btn--primary btn--block" type="button">Tentar de novo</button>
    </section>
  </main>
</body>
</html>
```

`assets/js/pages/offline.js`:

```js
// Página servida pelo service worker sem rede. Sem dependências, para funcionar só com o cache.
document.querySelector('#retry').addEventListener('click', () => window.location.reload());
```

- [ ] **Step 7: Service worker (`sw.js`, na raiz)**

```js
// Service worker do VarzeaPro (módulo). As regras de rota ficam em lib/sw-routes.js, testadas com node --test.
import { SHELL_CACHE, RUNTIME_CACHE, OFFLINE_URL, PRECACHE, classifyRequest } from '/assets/js/lib/sw-routes.js';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, RUNTIME_CACHE]);
    for (const key of await caches.keys()) {
      if (key.startsWith('vp-') && !keep.has(key)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

// A página pede para ativar a versão nova (toast "Atualização disponível").
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

const cacheable = (response) => response && response.ok && response.type === 'basic';

async function remember(request, response) {
  const cache = await caches.open(RUNTIME_CACHE);
  await cache.put(request, response);
}

async function networkFirst(event, fallbackUrl) {
  const { request } = event;
  try {
    const response = await fetch(request);
    if (cacheable(response)) event.waitUntil(remember(request, response.clone()));
    return response;
  } catch (err) {
    // Páginas são HTML estático (os dados vêm por JS), então ignorar a query na navegação é seguro.
    const cached = await caches.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (cached) return cached;
    if (fallbackUrl) {
      const offline = await caches.match(fallbackUrl);
      if (offline) return offline;
    }
    throw err;
  }
}

async function staleWhileRevalidate(event) {
  const { request } = event;
  const cached = await caches.match(request);
  const network = fetch(request).then((response) => {
    if (cacheable(response)) event.waitUntil(remember(request, response.clone()));
    return response;
  });
  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }
  return network;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const kind = classifyRequest({
    url: request.url, method: request.method, mode: request.mode, origin: self.location.origin,
  });
  if (kind === 'bypass') return; // Supabase, ViaCEP, tiles, jsDelivr, POST...: direto à rede.
  if (kind === 'navigate') event.respondWith(networkFirst(event, OFFLINE_URL));
  else if (kind === 'static-net') event.respondWith(networkFirst(event, null));
  else event.respondWith(staleWhileRevalidate(event));
});
```

- [ ] **Step 8: `assets/js/components/pwa.js`**

```js
import { h } from './dom.js';
import { icon } from './icons.js';
import { openSheet } from './sheet.js';
import { showToast } from './toast.js';
import { isIosDevice, isStandaloneDisplay, installMode } from '../lib/install.js';

const INSTALLED_KEY = 'vp.installed';
let deferredPrompt = null;
let refreshing = false;

function readFlag() {
  try { return localStorage.getItem(INSTALLED_KEY) === '1'; } catch { return false; }
}
function writeFlag() {
  try { localStorage.setItem(INSTALLED_KEY, '1'); } catch { /* sem armazenamento: só não lembra */ }
}

export function isStandalone() {
  return isStandaloneDisplay({
    displayModeStandalone: window.matchMedia?.('(display-mode: standalone)').matches ?? false,
    navigatorStandalone: navigator.standalone === true,
  });
}

// Rodando instalado agora, ou já instalado neste aparelho antes.
export function isInstalled() {
  return isStandalone() || readFlag();
}

export function currentInstallMode() {
  return installMode({
    standalone: isStandalone(),
    hasPrompt: Boolean(deferredPrompt),
    ios: isIosDevice(navigator.userAgent, navigator.maxTouchPoints),
  });
}

function instructions(mode) {
  const steps = mode === 'ios'
    ? [['share', 'Toque em Compartilhar, na barra do Safari.'],
      ['plus', 'Escolha "Adicionar à Tela de Início".'],
      ['install', 'Toque em "Adicionar". O ícone VarzeaPro aparece na tela inicial.']]
    : [['install', 'Abra o menu do navegador (⋮ ou ⋯).'],
      ['plus', 'Escolha "Instalar app" ou "Adicionar à tela inicial".'],
      ['card', 'Confirme. O ícone VarzeaPro aparece na tela inicial.']];
  return h('ol', { class: 'install-steps' },
    steps.map(([name, text]) => h('li', {}, h('span', { class: 'install-steps__icon' }, icon(name)), h('span', {}, text))));
}

export async function startInstall(opener = null) {
  const mode = currentInstallMode();
  if (mode === 'installed') {
    showToast('O app já está instalado neste aparelho.', 'info');
    return;
  }
  if (mode === 'prompt') {
    const prompt = deferredPrompt;
    deferredPrompt = null;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') {
      writeFlag();
      showToast('App instalado! Procure o ícone VarzeaPro na tela inicial.', 'achievement', 6000);
    }
    return;
  }
  openSheet({ title: 'Instalar o app', opener, content: instructions(mode) });
}

function listenUpdates(registration) {
  const offer = (worker) => showToast('Atualização disponível.', 'info', 0, {
    label: 'Recarregar',
    onClick: () => {
      refreshing = true;
      worker.postMessage({ type: 'SKIP_WAITING' });
    },
  });
  // Só oferece se já havia uma versão controlando a página (não na primeira instalação).
  if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
    });
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) window.location.reload();
  });
}

export function initPwa() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    writeFlag();
  });
  if (isStandalone()) writeFlag();

  const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (!('serviceWorker' in navigator) || isLocal) return;
  navigator.serviceWorker.register('/sw.js', { type: 'module', scope: '/' })
    .then(listenUpdates)
    .catch((err) => console.warn('[VarzeaPro:sw] sem service worker', err));
}
```

- [ ] **Step 9: Ligar no `boot()` e no menu do avatar**

Em `assets/js/components/boot.js`, acrescente o import `import { initPwa } from './pwa.js';` e, na última linha de `boot()`, `initPwa();`.

Em `assets/js/components/app-shell.js`, acrescente aos imports:

```js
import { currentInstallMode, startInstall } from './pwa.js';
```

E, logo antes de `return {` em `mountAppShell`, acrescente:

```js
  // "Instalar app" some quando já está instalado.
  menuFactories.push(() => (currentInstallMode() === 'installed'
    ? null
    : h('button', {
      class: 'shell-menu__item', role: 'menuitem', type: 'button',
      onclick: () => { closeMenu(); startInstall(avatarBtn); },
    }, icon('install'), 'Instalar app')));
```

Em `assets/css/shell.css`, antes do bloco `@media (min-width: 860px)`, acrescente:

```css
.install-steps { margin: 0; padding: 0; list-style: none; display: grid; gap: var(--s-3); counter-reset: step; }
.install-steps li { display: flex; align-items: center; gap: var(--s-3); }
.install-steps__icon { display: grid; place-items: center; flex: none; width: 40px; height: 40px; color: var(--cyan); border: 1px solid var(--line-strong); }
.install-steps__icon .icon { width: 22px; height: 22px; }
```

- [ ] **Step 10: `vercel.json`**

Em `headers`, antes do bloco `{ "source": "/(.*)", ... }`, acrescente:

```json
    {
      "source": "/sw.js",
      "headers": [
        { "key": "Cache-Control", "value": "no-cache" },
        { "key": "Service-Worker-Allowed", "value": "/" }
      ]
    },
    {
      "source": "/manifest.webmanifest",
      "headers": [{ "key": "Content-Type", "value": "application/manifest+json" }]
    },
```

No valor do `Content-Security-Policy`, troque `frame-ancestors 'none';` por `worker-src 'self'; manifest-src 'self'; frame-ancestors 'none';`.

Confira que o JSON continua válido: `node -e "JSON.parse(require('fs').readFileSync('vercel.json','utf8'))"`.

- [ ] **Step 11: Run tests to verify they pass**

Run: `npm test`
Expected: PASS, com `install` e `manifest` incluídos. `sw-routes` continua passando: os arquivos de `PRECACHE` agora existem, e você pode conferir com o comando abaixo.

```bash
node -e "import('./assets/js/lib/sw-routes.js').then(m=>{const fs=require('fs');const miss=m.PRECACHE.filter(p=>!fs.existsSync('.'+p));console.log(miss.length?'FALTA: '+miss.join(', '):'precache ok')})"
```

Expected: `precache ok`. Se faltar algo, o `cache.addAll` do SW falha e o app fica sem modo offline.

- [ ] **Step 12: Commit**

```bash
git add dev/icons assets/img manifest.webmanifest sw.js offline.html assets/js/pages/offline.js \
  assets/js/lib/install.js assets/js/components/pwa.js assets/js/components/boot.js assets/js/components/app-shell.js \
  assets/css/shell.css vercel.json tests/install.test.js tests/manifest.test.js
git commit -m "feat: make VarzeaPro an installable PWA with offline page

Adds manifest, icons, a module service worker that never caches
other origins, the install flow and the update toast.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 13: Entrega e verificação em produção**

Faça a rotina de entrega. Depois:

```bash
curl -sI https://varzeapro.vercel.app/sw.js | grep -i -E "^HTTP|cache-control|service-worker-allowed|content-type"
curl -sI https://varzeapro.vercel.app/manifest.webmanifest | grep -i -E "^HTTP|content-type"
curl -sI https://varzeapro.vercel.app/offline.html | grep -i "^HTTP"
curl -sI https://varzeapro.vercel.app/assets/img/icons/icon-512.png | grep -i "^HTTP"
curl -sI https://varzeapro.vercel.app/ | grep -i content-security-policy
```

Expected:
- `sw.js`: 200 com `no-cache` e `Service-Worker-Allowed: /`.
- `manifest.webmanifest`: `application/manifest+json`.
- `offline.html` e o ícone: 200.
- CSP com `worker-src 'self'` e `manifest-src 'self'`.

A instalação e o modo offline ficam para o checklist do usuário (Tarefa 11), porque precisam de um aparelho real.
