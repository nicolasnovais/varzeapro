# Fase 3A · Parte 3: componentes (Tarefas 5 a 7)

Leia antes `00-overview.md` (Global Constraints e Esclarecimentos). Estas tarefas não gravam no banco sozinhas; vão para a `main` normalmente depois que a Tarefa 3 passou do ponto de parada.

Cada tarefa termina com uma página de rascunho (`scratch-*.html`, já no `.gitignore`) para conferir no navegador. O controlador faz essa conferência com o Chrome headless; o implementador cria a página e a apaga antes do commit.

---

### Task 5: CSP, Leaflet e mapa

**Files:**
- Modify: `vercel.json`
- Create: `assets/vendor/leaflet/leaflet.css`, `assets/vendor/leaflet/images/marker-icon.png`, `marker-icon-2x.png`, `marker-shadow.png` (copiados do pacote)
- Create: `assets/js/components/venue-map.js`
- Modify: `assets/css/components.css` (bloco "Mapa")

**Interfaces:**
- Produces:
  - `DEFAULT_CENTER = { lat: -23.4538, lng: -46.5333 }`, o centro de Guarulhos.
  - `createPinPicker(container, { value, onChange }): Promise<{ moveTo(point), destroy() }>`:
    - o mapa abre num zoom alto se já houver um pino;
    - um clique ou o arrasto do marcador chama `onChange({ lat, lng })`, com 6 casas decimais;
    - `moveTo(point)` centraliza o mapa e coloca o pino ali.
  - `createVenuesMap(container, venues, { onSelect }): Promise<{ destroy() }>`. Põe um marcador por local que tenha `lat` e `lng`; o popup é um elemento criado com `h()`.
  - As duas funções rejeitam a promessa se o Leaflet não carregar. Quem chama mostra "Não deu para carregar o mapa".

- [ ] **Step 1: Copiar o CSS e as imagens do Leaflet**

```bash
mkdir -p assets/vendor/leaflet/images
curl -fsSL https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css -o assets/vendor/leaflet/leaflet.css
for f in marker-icon.png marker-icon-2x.png marker-shadow.png; do
  curl -fsSL "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/images/$f" -o "assets/vendor/leaflet/images/$f"
done
head -c 200 assets/vendor/leaflet/leaflet.css; ls -la assets/vendor/leaflet/images
```

Expected: o CSS começa com `/* required styles */`, e as três imagens têm mais de 500 bytes.

- [ ] **Step 2: CSP e headers**

Em `vercel.json`:
- acrescente o rewrite `{ "source": "/quadra/:slug", "destination": "/app/quadra.html" }` depois do de `/convite/:code`;
- troque o valor de `Permissions-Policy` por `camera=(), microphone=(), geolocation=(self)`. A câmera fica para a 3C;
- na CSP, troque `img-src 'self' data: blob: https://*.supabase.co https://lh3.googleusercontent.com` por `img-src 'self' data: blob: https://*.supabase.co https://lh3.googleusercontent.com https://tile.openstreetmap.org https://*.tile.openstreetmap.org`;
- na CSP, troque `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://cdn.jsdelivr.net` por `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://cdn.jsdelivr.net https://viacep.com.br`.

Run: `node -e "JSON.parse(require('fs').readFileSync('vercel.json','utf8')); console.log('ok')"`
Expected: `ok`.

- [ ] **Step 3: Componente do mapa**

`assets/js/components/venue-map.js`:

```js
// Mapa do OpenStreetMap com Leaflet: escolher o pino de um local ou mostrar vários locais.
import { h } from './dom.js';

const LEAFLET_URL = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet-src.esm.js';
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const DEFAULT_CENTER = { lat: -23.4538, lng: -46.5333 }; // Guarulhos

let leaflet = null;
function loadLeaflet() {
  leaflet ??= import(LEAFLET_URL);
  return leaflet;
}

function baseMap(L, container, center, zoom) {
  const map = L.map(container, { scrollWheelZoom: false }).setView([center.lat, center.lng], zoom);
  L.tileLayer(TILES, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  return map;
}

const round6 = (n) => Number(n.toFixed(6));

export async function createPinPicker(container, { value = null, onChange }) {
  const L = await loadLeaflet();
  const map = baseMap(L, container, value ?? DEFAULT_CENTER, value ? 17 : 13);
  let marker = null;

  const place = (latlng, notify = true) => {
    if (marker) marker.setLatLng(latlng);
    else {
      marker = L.marker(latlng, { draggable: true, keyboard: true, title: 'Local da quadra' }).addTo(map);
      marker.on('dragend', () => place(marker.getLatLng()));
    }
    if (notify) onChange({ lat: round6(latlng.lat), lng: round6(latlng.lng) });
  };
  if (value) place(L.latLng(value.lat, value.lng), false);
  map.on('click', (event) => place(event.latlng));

  return {
    moveTo(point) {
      map.setView([point.lat, point.lng], 17);
      place(L.latLng(point.lat, point.lng));
    },
    destroy: () => map.remove(),
  };
}

export async function createVenuesMap(container, venues, { onSelect } = {}) {
  const L = await loadLeaflet();
  const placed = venues.filter((v) => v.lat != null && v.lng != null);
  const map = baseMap(L, container, placed[0] ?? DEFAULT_CENTER, 12);
  for (const venue of placed) {
    const popup = h('div', { class: 'map-popup' },
      h('strong', {}, venue.name),
      h('small', {}, [venue.street, venue.number].filter(Boolean).join(', ')),
      onSelect ? h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: () => onSelect(venue) }, 'Ver quadra') : null);
    L.marker([venue.lat, venue.lng], { title: venue.name }).addTo(map).bindPopup(popup);
  }
  if (placed.length > 1) map.fitBounds(placed.map((v) => [v.lat, v.lng]), { padding: [24, 24] });
  return { destroy: () => map.remove() };
}
```

- [ ] **Step 4: CSS do mapa**

No fim de `assets/css/components.css`:

```css
/* Mapa */
.venue-map { height: 280px; border-radius: var(--r-md); border: 1px solid var(--border); overflow: hidden; background: var(--bg-2); }
.venue-map--tall { height: 360px; }
.map-popup { display: grid; gap: var(--s-1); color: #0B0F1A; min-width: 160px; }
.map-error { color: var(--text-2); font-size: .85rem; }
```

E inclua o CSS do Leaflet só nas páginas que usam mapa (Tarefas 8 e 10), com `<link rel="stylesheet" href="/assets/vendor/leaflet/leaflet.css">` antes de `components.css`.

- [ ] **Step 5: Conferir no navegador**

Crie `scratch-map.html` na raiz:

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="/assets/vendor/leaflet/leaflet.css">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
</head>
<body>
  <main class="container stack">
    <div id="pick" class="venue-map"></div>
    <pre id="out">sem pino</pre>
    <div id="many" class="venue-map"></div>
  </main>
  <script type="module">
    import { createPinPicker, createVenuesMap } from '/assets/js/components/venue-map.js';
    const picker = await createPinPicker(document.querySelector('#pick'), {
      onChange: (p) => { document.querySelector('#out').textContent = JSON.stringify(p); },
    });
    picker.moveTo({ lat: -23.4543, lng: -46.5333 });
    await createVenuesMap(document.querySelector('#many'), [
      { name: 'Arena A', street: 'Rua 1', number: '10', lat: -23.45, lng: -46.53 },
      { name: 'Arena B', street: 'Rua 2', number: '20', lat: -23.46, lng: -46.54 },
    ], { onSelect: (v) => alert(v.name) });
  </script>
</body>
</html>
```

Abra `http://localhost:3000/scratch-map.html` (`npm run dev`).
Expected:
- os dois mapas mostram os tiles do OpenStreetMap com o crédito "© OpenStreetMap";
- o primeiro tem um pino e `#out` mostra `{"lat":-23.4543,"lng":-46.5333}`;
- clicar em outro ponto move o pino e atualiza `#out`;
- o segundo mapa mostra dois marcadores, e o popup traz "Ver quadra".

Apague `scratch-map.html`.

- [ ] **Step 6: Commit e entrega**

```bash
git add vercel.json assets/vendor/leaflet assets/js/components/venue-map.js assets/css/components.css
git commit -m "feat: add OpenStreetMap pin picker and venues map

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`. Em produção, confira que `/app/painel.html` continua sem erro de CSP no console (o header mudou).

---

### Task 6: Editor de agenda e seletor de preços

**Files:**
- Create: `assets/js/components/schedule-editor.js`
- Create: `assets/js/components/price-picker.js`
- Modify: `assets/css/components.css` (bloco "Agenda e preços")

**Interfaces:**
- Consumes: `rangesValid`, `toMinutes`, `fromMinutes`, `SLOT_STEP` (Tarefa 2); `PRICE_OPTIONS`, `DURATIONS`, `DURATION_LABELS`, `formatCents`, `WEEKDAY_LABELS` (Tarefa 1).
- Produces:
  - `createRangesEditor({ title, ranges, startKey, endKey, emptyLabel }): { el, read(), valid() }`:
    - mostra uma linha por dia da semana, de segunda a domingo, com as faixas do dia;
    - `ranges` usa o formato `{ weekday, [startKey], [endKey] }`;
    - `read()` devolve o mesmo formato, com horários `'HH:MM'`;
    - `valid()` aplica `rangesValid`.
  - `createPricePicker({ prices }): { el, read() }`. Cada duração tem uma caixa "Oferecer" e dois `select`s (normal e pico) com a lista fixa. `read()` devolve `[{ minutes, price_cents, peak_price_cents }]` só das durações marcadas.

- [ ] **Step 1: Editor de faixas**

`assets/js/components/schedule-editor.js`:

```js
// Faixas de horário por dia da semana (grade de abertura ou pico), de 30 em 30 minutos.
import { h } from './dom.js';
import { rangesValid, fromMinutes, SLOT_STEP } from '../lib/schedule.js';
import { WEEKDAY_LABELS } from '../lib/venue.js';

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // segunda a domingo
const TIMES = Array.from({ length: 1440 / SLOT_STEP + 1 }, (_, i) => fromMinutes(i * SLOT_STEP));
const short = (t) => String(t ?? '').slice(0, 5);

function timeSelect(label, value) {
  return h('select', { 'aria-label': label },
    TIMES.map((t) => h('option', { value: t, selected: t === short(value) }, t)));
}

export function createRangesEditor({ title, ranges = [], startKey, endKey, emptyLabel = 'Fechado' }) {
  const rows = new Map();

  const addRange = (weekday, start = '18:00', end = '22:00') => {
    const row = rows.get(weekday);
    const startSelect = timeSelect(`${WEEKDAY_LABELS[weekday]}: início`, start);
    const endSelect = timeSelect(`${WEEKDAY_LABELS[weekday]}: fim`, end);
    const item = h('li', { class: 'range-item' }, startSelect, h('span', { 'aria-hidden': 'true' }, 'às'), endSelect,
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', 'aria-label': 'Remover faixa', onclick: () => { item.remove(); sync(); } }, '✕'));
    item.dataset.weekday = String(weekday);
    row.list.append(item);
    sync();
  };

  const sync = () => {
    for (const row of rows.values()) row.empty.hidden = row.list.children.length > 0;
  };

  const days = DAY_ORDER.map((weekday) => {
    const list = h('ul', { class: 'range-list' });
    const empty = h('span', { class: 'muted range-empty' }, emptyLabel);
    rows.set(weekday, { list, empty });
    return h('div', { class: 'range-day' },
      h('span', { class: 'range-day__label' }, WEEKDAY_LABELS[weekday]),
      h('div', { class: 'range-day__body' }, empty, list,
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => addRange(weekday) }, 'Adicionar faixa')));
  });

  for (const r of ranges) addRange(r.weekday, short(r[startKey]), short(r[endKey]));
  sync();

  const read = () => [...rows.entries()].flatMap(([weekday, row]) => [...row.list.children].map((item) => {
    const [startSelect, endSelect] = item.querySelectorAll('select');
    return { weekday, [startKey]: startSelect.value, [endKey]: endSelect.value };
  }));

  return {
    el: h('fieldset', { class: 'fieldset range-editor' }, h('legend', {}, title), days),
    read,
    valid: () => rangesValid(read().map((r) => ({ group: r.weekday, start: r[startKey], end: r[endKey] }))),
  };
}
```

- [ ] **Step 2: Seletor de preços**

`assets/js/components/price-picker.js`:

```js
// Preço por jogador de cada duração, só da lista fixa (R$ 5 a R$ 50).
import { h } from './dom.js';
import { PRICE_OPTIONS, DURATIONS, DURATION_LABELS, formatCents } from '../lib/venue.js';

function priceSelect(label, value) {
  return h('select', { 'aria-label': label },
    PRICE_OPTIONS.map((cents) => h('option', { value: cents, selected: cents === value }, formatCents(cents))));
}

export function createPricePicker({ prices = [] }) {
  const rows = DURATIONS.map((minutes) => {
    const current = prices.find((p) => p.minutes === minutes);
    const offer = h('input', { type: 'checkbox', checked: Boolean(current) });
    const normal = priceSelect(`${DURATION_LABELS[minutes]}: preço normal por jogador`, current?.price_cents ?? 1000);
    const peak = priceSelect(`${DURATION_LABELS[minutes]}: preço de pico por jogador`, current?.peak_price_cents ?? 1500);
    const sync = () => { normal.disabled = !offer.checked; peak.disabled = !offer.checked; };
    offer.addEventListener('change', sync);
    sync();
    return {
      minutes, offer, normal, peak,
      el: h('div', { class: 'price-row' },
        h('label', { class: 'price-row__offer' }, offer, ` ${DURATION_LABELS[minutes]}`),
        h('label', { class: 'price-row__field' }, h('small', {}, 'Normal'), normal),
        h('label', { class: 'price-row__field' }, h('small', {}, 'Pico'), peak)),
    };
  });

  return {
    el: h('fieldset', { class: 'fieldset price-picker' },
      h('legend', {}, 'Preço por jogador'),
      h('p', { class: 'field-hint' }, 'Marque as durações que você oferece. O valor é cobrado de cada jogador.'),
      rows.map((r) => r.el)),
    read: () => rows.filter((r) => r.offer.checked).map((r) => ({
      minutes: r.minutes, price_cents: Number(r.normal.value), peak_price_cents: Number(r.peak.value),
    })),
  };
}
```

- [ ] **Step 3: CSS**

No fim de `assets/css/components.css`:

```css
/* Agenda e preços */
.range-editor { display: grid; gap: var(--s-2); }
.range-day { display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: var(--s-2); align-items: start;
  padding: var(--s-2) 0; border-bottom: 1px solid var(--border); }
.range-day__label { font-weight: 600; padding-top: 6px; }
.range-day__body { display: grid; gap: var(--s-1); justify-items: start; }
.range-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-1); }
.range-item { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-1); }
.range-item select { width: auto; min-width: 84px; }
.range-empty { font-size: .85rem; }
.price-picker { display: grid; gap: var(--s-2); }
.price-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr); gap: var(--s-2); align-items: end; }
.price-row__offer { display: flex; gap: var(--s-1); align-items: center; font-weight: 600; }
.price-row__offer input { width: auto; min-height: auto; accent-color: var(--neon); }
.price-row__field { display: grid; gap: 2px; }
```

- [ ] **Step 4: Conferir no navegador**

Crie `scratch-schedule.html` na raiz, com os mesmos `<link>`s de CSS de `scratch-map.html` (sem o Leaflet) e:

```html
<main class="container stack"><div id="out"></div><pre id="json"></pre></main>
<script type="module">
  import { createRangesEditor } from '/assets/js/components/schedule-editor.js';
  import { createPricePicker } from '/assets/js/components/price-picker.js';
  const hours = createRangesEditor({ title: 'Horário de funcionamento', startKey: 'opens', endKey: 'closes',
    ranges: [{ weekday: 3, opens: '18:00:00', closes: '22:00:00' }] });
  const prices = createPricePicker({ prices: [{ minutes: 60, price_cents: 1000, peak_price_cents: 1500 }] });
  document.querySelector('#out').append(hours.el, prices.el);
  const show = () => { document.querySelector('#json').textContent = JSON.stringify({ hours: hours.read(), valid: hours.valid(), prices: prices.read() }); };
  document.addEventListener('change', show); document.addEventListener('click', show); show();
</script>
```

Abra a 375 px.
Expected:
- sete linhas, de segunda a domingo; quarta com 18:00 às 22:00 e as outras com "Fechado";
- "Adicionar faixa" cria uma faixa;
- uma faixa sobreposta faz `valid` virar `false`;
- só "1 h" vem marcado, com R$ 10,00 e R$ 15,00;
- sem rolagem horizontal.

Apague o arquivo.

- [ ] **Step 5: Commit e entrega**

```bash
git add assets/js/components/schedule-editor.js assets/js/components/price-picker.js assets/css/components.css
git commit -m "feat: add weekly schedule editor and fixed price picker

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.

---

### Task 7: Fotos do local

**Files:**
- Create: `assets/js/components/venue-photos.js`
- Modify: `assets/css/components.css` (bloco "Fotos do local")

**Interfaces:**
- Consumes: `uploadVenuePhoto`, `removeVenuePhoto` (Tarefa 4); `checkRawFile` de `lib/image.js`; `translateError`; `confirmDialog`; `PHOTO_LIMITS` (Tarefa 1).
- Produces: `createVenuePhotos({ venueId, photos, locked, onChange }): { el }`:
  - mostra uma grade com as fotos, cada uma marcada "Fachada" ou "Foto";
  - "Enviar fachada" fica escondido se `locked` for verdadeiro;
  - "Enviar foto" some quando o local chega a 8 fotos;
  - cada foto tem "Remover", exceto a fachada quando `locked`;
  - `onChange(photos)` é chamado depois de cada mudança.
  - `locked` deve ser verdadeiro quando o status é `pending`, `approved` ou `suspended`.

- [ ] **Step 1: Componente**

`assets/js/components/venue-photos.js`:

```js
// Fotos do local: fachada obrigatória e até 8 no total. Usa o mesmo preparo do avatar (quadrado, WebP).
import { h } from './dom.js';
import { confirmDialog } from './modal.js';
import { uploadVenuePhoto, removeVenuePhoto } from '../core/api.js';
import { checkRawFile } from '../lib/image.js';
import { PHOTO_LIMITS } from '../lib/venue.js';
import { translateError } from '../core/errors.js';

export function createVenuePhotos({ venueId, photos = [], locked = false, onChange }) {
  let list = [...photos];
  const grid = h('ul', { class: 'photo-grid' });
  const status = h('small', { class: 'field-hint', 'aria-live': 'polite' });
  const input = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1' });
  const facadeButton = h('button', { class: 'btn btn--secondary btn--sm', type: 'button' }, 'Enviar fachada');
  const otherButton = h('button', { class: 'btn btn--secondary btn--sm', type: 'button' }, 'Enviar foto');
  let pendingKind = 'other';

  const render = () => {
    grid.replaceChildren(...list.map((photo) => h('li', { class: 'photo-grid__item' },
      h('img', { src: photo.url, alt: photo.kind === 'facade' ? 'Fachada do local' : 'Foto do local', loading: 'lazy' }),
      h('span', { class: `badge${photo.kind === 'facade' ? ' badge--gold' : ''}` }, photo.kind === 'facade' ? 'Fachada' : 'Foto'),
      locked && photo.kind === 'facade' ? null
        : h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => remove(photo) }, 'Remover'))));
    facadeButton.hidden = locked;
    otherButton.hidden = list.length >= PHOTO_LIMITS.max;
    facadeButton.disabled = list.length >= PHOTO_LIMITS.max;
  };

  const busy = (on) => { facadeButton.disabled = on || list.length >= PHOTO_LIMITS.max; otherButton.disabled = on; };

  async function remove(photo) {
    if (!(await confirmDialog({ title: 'Remover foto', message: 'A foto sai do local.', confirmLabel: 'Remover', danger: true }))) return;
    busy(true);
    try {
      await removeVenuePhoto(photo);
      list = list.filter((p) => p.id !== photo.id);
      status.textContent = 'Foto removida.';
      render();
      onChange?.(list);
    } catch (err) {
      status.textContent = translateError(err);
    } finally {
      busy(false);
    }
  }

  const pick = (kind) => { pendingKind = kind; input.click(); };
  facadeButton.addEventListener('click', () => pick('facade'));
  otherButton.addEventListener('click', () => pick('other'));
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = checkRawFile(file);
    if (problem) {
      status.textContent = problem;
      return;
    }
    busy(true);
    status.textContent = 'Enviando...';
    try {
      const saved = await uploadVenuePhoto(venueId, file, pendingKind);
      list = [...list, { id: saved.id, url: saved.url, kind: pendingKind, position: list.length }];
      status.textContent = 'Foto enviada.';
      render();
      onChange?.(list);
    } catch (err) {
      console.error('[VarzeaPro:venue-photo]', err);
      status.textContent = translateError(err);
    } finally {
      busy(false);
    }
  });

  render();
  return {
    el: h('div', { class: 'stack venue-photos' },
      h('p', { class: 'field-hint' }, 'De 2 a 8 fotos. Uma precisa mostrar a fachada com o nome do local.'),
      grid,
      h('div', { class: 'venue-photos__actions' }, facadeButton, otherButton),
      status, input),
  };
}
```

- [ ] **Step 2: CSS**

No fim de `assets/css/components.css`:

```css
/* Fotos do local */
.photo-grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: var(--s-2); }
.photo-grid__item { display: grid; gap: var(--s-1); justify-items: start; }
.photo-grid__item img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: var(--r-sm); background: var(--bg-2); }
.venue-photos__actions { display: flex; flex-wrap: wrap; gap: var(--s-2); }
```

- [ ] **Step 3: Testes e sintaxe**

Run: `npm test` e `node --check assets/js/components/venue-photos.js`
Expected: PASS e sem saída. O envio real é conferido na Tarefa 8, pela tela de cadastro; ele depende de login e do bucket.

- [ ] **Step 4: Commit e entrega**

```bash
git add assets/js/components/venue-photos.js assets/css/components.css
git commit -m "feat: add venue photos manager with mandatory facade

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.
