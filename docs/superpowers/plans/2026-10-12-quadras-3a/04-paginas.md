# Fase 3A · Parte 4: páginas (Tarefas 8 a 11)

Leia antes `00-overview.md` (Global Constraints e Esclarecimentos).

**Esclarecimento de desenho (vale para as Tarefas 8 e 9):** o "cadastro em passos" da spec vira duas telas.
- `/app/local-novo.html` pede só o nome e a cidade, cria o rascunho e leva à gestão.
- `/app/local.html?id=` é a gestão, com as seções numeradas na ordem do cadastro: 1 Endereço e pino, 2 Fotos, 3 Contato e Pix, 4 Quadras, agenda e preços, 5 Operadores. No topo fica o painel de status com a lista do que falta e o botão "Enviar para análise", que mostra as possíveis duplicatas antes de enviar.

Assim, a mesma tela serve para cadastrar, retomar um rascunho e editar depois da aprovação.

Para conferir telas com login, o controlador usa a conta do usuário em produção (ponto de verificação no fim de cada tarefa) ou pede ao usuário. As páginas não abrem sem sessão.

---

### Task 8: Novo local e gestão (endereço, pino, fotos, contato, Pix, envio)

**Files:**
- Create: `app/local-novo.html`, `assets/js/pages/local-novo.js`
- Create: `app/local.html`, `assets/js/pages/local.js`
- Modify: `assets/css/components.css` (bloco "Locais")

**Interfaces:**
- Consumes:
  - de `core/api.js` (Tarefa 4): `getRegions`, `getMyRoles`, `createVenue`, `getMyVenues`, `getVenueById`, `getVenuePrivate`, `updateVenue`, `setVenuePix`, `submitVenue`, `venuesNear`;
  - `createPinPicker` (Tarefa 5) e `createVenuePhotos` (Tarefa 7);
  - de `lib/venue.js`: `normalizeCep`, `formatCep`, `normalizePhone`, `formatPhone`, `normalizePixKey`, `PIX_KEY_TYPES`, `VENUE_STATUS_LABELS`, `venueMissing`, `googleMapsUrl`;
  - `lookupCep` (Tarefa 4) e `venueHref`, `venueManageHref` (Tarefa 1).
- Produces:
  - `pages/local.js` monta as seções dentro de `#content` e deixa um `<div id="courts-slot">` e um `<div id="operators-slot">` vazios para a Tarefa 9;
  - expõe `reload()` dentro do módulo, que recarrega o local e redesenha tudo.

- [ ] **Step 1: Página de novo local**

`app/local-novo.html`:

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Cadastrar local · VarzeaPro</title>
  <meta name="theme-color" content="#0B0F1A">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <script type="module" src="/assets/js/pages/local-novo.js"></script>
</head>
<body>
  <main class="container container--text page stack">
    <h1>Cadastrar local</h1>
    <p class="muted">Cadastre o seu campo, quadra ou arena. A moderação confere os dados antes de o local aparecer na busca.</p>
    <form id="venue-form" class="panel stack" novalidate>
      <div class="field">
        <label for="f-name">Nome do local <span class="req" aria-hidden="true">*</span></label>
        <input id="f-name" name="name" required maxlength="60" autocomplete="off">
        <small class="field-error" data-error-for="name"></small>
      </div>
      <div class="field">
        <label for="f-region">Cidade <span class="req" aria-hidden="true">*</span></label>
        <select id="f-region" name="region_id" required></select>
        <small class="field-error" data-error-for="region_id"></small>
      </div>
      <button class="btn btn--primary btn--block" type="submit">Criar e continuar</button>
    </form>
    <section class="panel stack">
      <h2>Meus locais</h2>
      <ul id="my-venues" class="venue-mini-list"></ul>
    </section>
  </main>
</body>
</html>
```

`assets/js/pages/local-novo.js`:

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getRegions, createVenue, getMyVenues } from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { VENUE_STATUS_LABELS } from '../lib/venue.js';
import { venueManageHref } from '../lib/url.js';

boot();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions, mine] = await Promise.all([getMyRoles(), getRegions(), getMyVenues()]);
renderNavbar({ profile, roles });

const form = document.querySelector('#venue-form');
form.elements.namedItem('region_id').append(...regions.map((r) => h('option', { value: r.id }, `${r.name}/${r.state}`)));

document.querySelector('#my-venues').replaceChildren(...(mine.length
  ? mine.map((v) => h('li', {},
    h('a', { href: venueManageHref(v.id) }, v.name),
    h('span', { class: 'badge' }, VENUE_STATUS_LABELS[v.status] ?? v.status)))
  : [h('li', { class: 'muted' }, 'Você ainda não cadastrou nenhum local.')]));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(form);
  const name = form.elements.namedItem('name').value.trim();
  const regionId = Number(form.elements.namedItem('region_id').value) || null;
  const errors = {};
  if (name.length < 3 || name.length > 60) errors.name = 'Use de 3 a 60 caracteres.';
  if (!regionId) errors.region_id = 'Escolha a cidade.';
  if (Object.keys(errors).length) return showFieldErrors(form, errors);
  await withBusy(form, async () => {
    const created = await createVenue(name, regionId);
    window.location.replace(`${venueManageHref(created.id)}&novo=1`);
  }, 'venue-create');
});
```

- [ ] **Step 2: Página de gestão**

`app/local.html`:

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Meu local · VarzeaPro</title>
  <meta name="theme-color" content="#0B0F1A">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/assets/vendor/leaflet/leaflet.css">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <script type="module" src="/assets/js/pages/local.js"></script>
</head>
<body>
  <main id="content" class="container container--text page stack" aria-live="polite">
    <p class="muted">Carregando...</p>
  </main>
</body>
</html>
```

`assets/js/pages/local.js`:

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import {
  getMyRoles, getRegions, getVenueById, getVenuePrivate, updateVenue, setVenuePix, submitVenue, venuesNear,
} from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { createPinPicker } from '../components/venue-map.js';
import { createVenuePhotos } from '../components/venue-photos.js';
import { confirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { translateError } from '../core/errors.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { lookupCep } from '../lib/viacep.js';
import {
  normalizeCep, formatCep, normalizePhone, formatPhone, normalizePixKey, PIX_KEY_TYPES, VENUE_STATUS_LABELS,
  venueMissing, googleMapsUrl,
} from '../lib/venue.js';
import { venueHref } from '../lib/url.js';

boot();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions] = await Promise.all([getMyRoles(), getRegions()]);
renderNavbar({ profile, roles });

const root = document.querySelector('#content');
const venueId = Number(new URLSearchParams(window.location.search).get('id')) || null;
const LOCKED = ['pending', 'approved', 'suspended'];
let venue = null;
let pix = null;
let pinHandle = null;

const errorSlot = (name) => h('small', { class: 'field-error', 'data-error-for': name });
function textField(name, label, value, attrs = {}) {
  const id = `f-${name}`;
  return h('div', { class: 'field' },
    h('label', { for: id }, label),
    h('input', { id, name, value: value ?? '', ...attrs }),
    errorSlot(name));
}

function courtSummary() {
  return (venue.courts ?? []).map((c) => ({ active: c.active, hours: c.hours?.length ?? 0, prices: c.prices?.length ?? 0 }));
}

function statusPanel() {
  const locked = LOCKED.includes(venue.status);
  const missing = venueMissing({ venue: { ...venue, ...pix }, photos: venue.photos ?? [], courts: courtSummary() });
  const canSubmit = ['draft', 'rejected'].includes(venue.status);
  return h('section', { class: 'panel stack venue-status' },
    h('div', { class: 'venue-status__head' },
      h('h1', {}, venue.name),
      h('span', { class: `badge badge--${venue.status}` }, VENUE_STATUS_LABELS[venue.status] ?? venue.status)),
    venue.review_note && ['rejected', 'suspended'].includes(venue.status)
      ? h('p', { class: 'venue-status__note' }, `Moderação: ${venue.review_note}`) : null,
    venue.status === 'pending' ? h('p', { class: 'muted' }, 'Em análise pela moderação. Você recebe um aviso com o resultado.') : null,
    venue.status === 'approved' ? h('a', { class: 'btn btn--secondary', href: venueHref(venue.slug) }, 'Ver página pública') : null,
    canSubmit && missing.length
      ? h('div', {}, h('p', {}, 'Para enviar à moderação, falta:'), h('ul', { class: 'missing-list' }, missing.map((m) => h('li', {}, m))))
      : null,
    canSubmit
      ? h('button', { class: 'btn btn--primary btn--block', type: 'button', disabled: missing.length > 0, onclick: submit }, 'Enviar para análise')
      : null,
    locked ? h('p', { class: 'field-hint' }, 'Endereço, pino e foto da fachada ficam travados depois do envio.') : null);
}

async function submit() {
  try {
    const near = await venuesNear(venue.lat, venue.lng, venue.id);
    if (near.length) {
      const list = near.map((n) => `${n.name} (${[n.street, n.number].filter(Boolean).join(', ')}, ~${n.meters} m)`).join('; ');
      const ok = await confirmDialog({
        title: 'Já existe local perto daqui',
        message: `Encontramos: ${list}. Se for o mesmo lugar, não envie e fale com a moderação.`,
        confirmLabel: 'Enviar mesmo assim',
      });
      if (!ok) return;
    }
    await submitVenue(venue.id);
    showToast('Local enviado para análise.', 'success');
    await reload();
  } catch (err) {
    showToast(translateError(err), 'error');
  }
}

function addressSection() {
  const locked = LOCKED.includes(venue.status);
  let point = venue.lat != null ? { lat: venue.lat, lng: venue.lng } : null;
  const pinStatus = h('small', { class: 'field-hint', 'aria-live': 'polite' },
    point ? 'Pino marcado.' : 'Toque no mapa para marcar a entrada do local.');
  const mapBox = h('div', { class: 'venue-map' });
  const cepStatus = h('small', { class: 'field-hint', 'aria-live': 'polite' });
  const dis = locked ? { disabled: true } : {};

  const form = h('form', { class: 'panel stack', novalidate: true },
    h('h2', {}, '1. Endereço e pino'),
    textField('name', 'Nome do local', venue.name, { required: true, maxlength: '60' }),
    h('div', { class: 'field' },
      h('label', { for: 'f-region' }, 'Cidade'),
      h('select', { id: 'f-region', name: 'region_id', ...dis },
        regions.map((r) => h('option', { value: r.id, selected: r.id === venue.region_id }, `${r.name}/${r.state}`))),
      errorSlot('region_id')),
    h('div', { class: 'field cep-field' },
      h('label', { for: 'f-cep' }, 'CEP'),
      h('div', { class: 'cep-field__row' },
        h('input', { id: 'f-cep', name: 'cep', value: formatCep(venue.cep), inputmode: 'numeric', maxlength: '9', ...dis }),
        locked ? null : h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: fillFromCep }, 'Buscar')),
      cepStatus, errorSlot('cep')),
    textField('street', 'Rua', venue.street, { maxlength: '120', ...dis }),
    textField('number', 'Número', venue.number, { maxlength: '10', ...dis }),
    textField('complement', 'Complemento', venue.complement, { maxlength: '60' }),
    textField('neighborhood', 'Bairro', venue.neighborhood, { maxlength: '60', ...dis }),
    textField('city', 'Cidade (endereço)', venue.city, { maxlength: '60', ...dis }),
    textField('state', 'UF', venue.state, { maxlength: '2', ...dis }),
    h('div', { class: 'field' },
      h('span', { class: 'field-label' }, 'Pino no mapa'),
      mapBox,
      locked ? h('a', { href: googleMapsUrl(venue.lat, venue.lng), target: '_blank', rel: 'noopener' }, 'Abrir no Google Maps')
        : h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: useMyLocation }, 'Usar minha localização'),
      pinStatus, errorSlot('pin')),
    textField('phone', 'Telefone ou WhatsApp do local', formatPhone(venue.phone), { inputmode: 'tel', maxlength: '20' }),
    h('div', { class: 'field' },
      h('label', { for: 'f-description' }, 'Descrição'),
      h('textarea', { id: 'f-description', name: 'description', maxlength: '500', rows: '3' }, venue.description ?? ''),
      errorSlot('description')),
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Salvar dados'));

  async function fillFromCep() {
    const cep = normalizeCep(form.elements.namedItem('cep').value);
    if (!cep) {
      cepStatus.textContent = 'Digite os 8 números do CEP.';
      return;
    }
    cepStatus.textContent = 'Buscando...';
    const found = await lookupCep(cep);
    if (!found) {
      cepStatus.textContent = 'Não achamos esse CEP. Preencha o endereço à mão.';
      return;
    }
    for (const key of ['street', 'neighborhood', 'city', 'state']) {
      if (found[key]) form.elements.namedItem(key).value = found[key];
    }
    cepStatus.textContent = 'Endereço preenchido. Confira e informe o número.';
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      pinStatus.textContent = 'Seu navegador não informa a localização. Marque no mapa.';
      return;
    }
    pinStatus.textContent = 'Buscando sua localização...';
    navigator.geolocation.getCurrentPosition(
      (pos) => pinHandle?.moveTo({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => { pinStatus.textContent = 'Não deu para pegar sua localização. Marque no mapa.'; },
      { enableHighAccuracy: true, timeout: 10000 });
  }

  queueMicrotask(async () => {
    try {
      pinHandle?.destroy();
      pinHandle = await createPinPicker(mapBox, {
        value: point,
        onChange: (p) => {
          if (locked) return;
          point = p;
          pinStatus.textContent = 'Pino marcado. Salve os dados para gravar.';
        },
      });
    } catch {
      mapBox.replaceChildren(h('p', { class: 'map-error' }, 'Não deu para carregar o mapa.'));
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const get = (name) => form.elements.namedItem(name).value.trim();
    const rawCep = get('cep');
    const rawPhone = get('phone');
    const values = {
      name: get('name'), region_id: Number(get('region_id')), cep: rawCep ? normalizeCep(rawCep) : null,
      street: get('street') || null, number: get('number') || null, complement: get('complement') || null,
      neighborhood: get('neighborhood') || null, city: get('city') || null, state: get('state').toUpperCase() || null,
      lat: point?.lat ?? null, lng: point?.lng ?? null, phone: rawPhone ? normalizePhone(rawPhone) : null,
      description: form.elements.namedItem('description').value.trim() || null,
    };
    const errors = {};
    if (values.name.length < 3 || values.name.length > 60) errors.name = 'Use de 3 a 60 caracteres.';
    if (rawCep && !values.cep) errors.cep = 'CEP com 8 números.';
    if (values.state && !/^[A-Z]{2}$/.test(values.state)) errors.state = 'Use a sigla do estado, por exemplo SP.';
    if (rawPhone && !values.phone) errors.phone = 'Telefone com DDD, fixo ou celular.';
    if (Object.keys(errors).length) return showFieldErrors(form, errors);
    await withBusy(form, async () => {
      await updateVenue(venue.id, values);
      showToast('Dados salvos.', 'success');
      await reload();
    }, 'venue-save');
  });

  return form;
}

function photosSection() {
  const photos = createVenuePhotos({
    venueId: venue.id, photos: venue.photos ?? [], locked: LOCKED.includes(venue.status),
    onChange: (list) => {
      venue.photos = list;
      root.querySelector('.venue-status')?.replaceWith(statusPanel());
    },
  });
  return h('section', { class: 'panel stack' }, h('h2', {}, '2. Fotos'), photos.el);
}

function pixSection() {
  const form = h('form', { class: 'panel stack', novalidate: true },
    h('h2', {}, '3. Pix para receber dos times'),
    h('p', { class: 'field-hint' }, 'O pagamento vai direto para esta chave. A chave só aparece para você, seus operadores e quem tiver reserva confirmada.'),
    h('div', { class: 'field' },
      h('label', { for: 'f-pix-type' }, 'Tipo de chave'),
      h('select', { id: 'f-pix-type', name: 'pix_type' },
        Object.entries(PIX_KEY_TYPES).map(([value, label]) => h('option', { value, selected: pix?.pix_key_type === value }, label)))),
    textField('pix_key', 'Chave Pix', pix?.pix_key ?? '', { autocomplete: 'off', maxlength: '77' }),
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Salvar Pix'));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const type = form.elements.namedItem('pix_type').value;
    const key = normalizePixKey(type, form.elements.namedItem('pix_key').value);
    if (!key) return showFieldErrors(form, { pix_key: 'Chave inválida para o tipo escolhido.' });
    await withBusy(form, async () => {
      await setVenuePix(venue.id, type, key);
      showToast('Pix salvo.', 'success');
      await reload();
    }, 'venue-pix');
  });
  return form;
}

function render() {
  root.replaceChildren(
    statusPanel(),
    addressSection(),
    photosSection(),
    pixSection(),
    h('div', { id: 'courts-slot' }),
    h('div', { id: 'operators-slot' }));
}

async function reload() {
  venue = await getVenueById(venueId);
  pix = await getVenuePrivate(venueId);
  render();
}

venue = venueId ? await getVenueById(venueId) : null;
if (!venue || venue.owner_id !== profile.id) {
  root.replaceChildren(h('div', { class: 'panel stack' },
    h('h1', {}, 'Local não encontrado'),
    h('p', { class: 'muted' }, 'Só o dono gerencia o local.'),
    h('a', { class: 'btn btn--secondary', href: '/app/local-novo.html' }, 'Meus locais')));
} else {
  pix = await getVenuePrivate(venueId);
  render();
  if (new URLSearchParams(window.location.search).get('novo') === '1') {
    showToast('Local criado. Complete as seções e envie para análise.', 'success');
    history.replaceState(null, '', `/app/local.html?id=${venueId}`);
  }
}
```


- [ ] **Step 3: CSS**

No fim de `assets/css/components.css`:

```css
/* Locais */
.venue-mini-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-2); }
.venue-mini-list li { display: flex; justify-content: space-between; gap: var(--s-2); align-items: center; }
.venue-status__head { display: flex; flex-wrap: wrap; gap: var(--s-2); align-items: center; justify-content: space-between; }
.venue-status__note { border-left: 3px solid var(--gold); padding-left: var(--s-2); }
.missing-list { margin: var(--s-1) 0 0; padding-left: var(--s-4); color: var(--text-2); }
.badge--draft { border-color: var(--border); }
.badge--pending { border-color: var(--info); color: var(--info); }
.badge--approved { border-color: var(--neon); color: var(--neon); }
.badge--rejected, .badge--suspended { border-color: var(--danger); color: var(--danger); }
.cep-field__row { display: flex; gap: var(--s-2); }
.cep-field__row input { flex: 1; min-width: 0; }
```

- [ ] **Step 4: Testes e conferência**

Run: `npm test` e `node --check assets/js/pages/local.js` e `node --check assets/js/pages/local-novo.js`
Expected: PASS e sem saída.

Conferência em produção, depois da entrega (o controlador pede ao usuário, ou usa uma sessão de teste):
1. `/app/local-novo.html`: criar "Arena Teste" leva a `/app/local.html?id=…` com o toast.
2. O CEP `07090-010` mais "Buscar" preenche a rua e o bairro.
3. "Usar minha localização" ou um clique no mapa marca o pino, e "Salvar dados" grava.
4. Enviar a fachada e mais uma foto.
5. Salvar um Pix CPF válido.
6. O painel de status lista só "Uma quadra ativa com horário e preço" como pendência; a quadra vem na Tarefa 9.
7. A 375 px, sem rolagem horizontal.

- [ ] **Step 5: Commit e entrega**

```bash
git add app/local-novo.html app/local.html assets/js/pages/local-novo.js assets/js/pages/local.js assets/css/components.css
git commit -m "feat: add venue creation and owner management page

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.

---

### Task 9: Quadras, agenda, preços, exceções e operadores na gestão

**Files:**
- Create: `assets/js/components/venue-courts.js`
- Modify: `assets/js/pages/local.js` (preencher `#courts-slot` e `#operators-slot`)
- Modify: `assets/css/components.css` (bloco "Quadras do local")

**Interfaces:**
- Consumes:
  - de `core/api.js`: `saveCourt`, `setCourtHours`, `setCourtPeaks`, `setCourtPrices`, `addCourtExtra`, `removeCourtExtra`, `addCourtBlock`, `removeCourtBlock`, `addVenueOperator`, `removeVenueOperator`;
  - `createRangesEditor`, `createPricePicker` (Tarefa 6);
  - de `lib/venue.js`: `MODALITIES` de `lib/team.js` (`campo`, `society`, `futsal`), `WEEKDAY_LABELS`;
  - de `lib/schedule.js`: `saoPauloToday`, `fromMinutes`, `SLOT_STEP`.
- Produces: `createVenueCourts({ venue, onChange }): HTMLElement`, com uma seção "4. Quadras, agenda e preços"; `onChange` é chamado depois de cada gravação e deve recarregar a página.

- [ ] **Step 1: Componente das quadras**

`assets/js/components/venue-courts.js`:

```js
// Quadras do local: dados, grade semanal, pico, preços, horários extras e bloqueios.
import { h } from './dom.js';
import { showToast, notifyError } from './toast.js';
import { createRangesEditor } from './schedule-editor.js';
import { createPricePicker } from './price-picker.js';
import {
  saveCourt, setCourtHours, setCourtPeaks, setCourtPrices, addCourtExtra, removeCourtExtra, addCourtBlock, removeCourtBlock,
} from '../core/api.js';
import { MODALITIES } from '../lib/team.js';
import { saoPauloToday, fromMinutes, SLOT_STEP } from '../lib/schedule.js';

const TIMES = Array.from({ length: 1440 / SLOT_STEP + 1 }, (_, i) => fromMinutes(i * SLOT_STEP));
const short = (t) => String(t ?? '').slice(0, 5);
const when = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

async function run(action, success, context, onChange) {
  try {
    await action();
    showToast(success, 'success');
    await onChange();
  } catch (err) {
    notifyError(err, context);
  }
}

function timeSelect(name, label, value) {
  return h('select', { name, 'aria-label': label }, TIMES.map((t) => h('option', { value: t, selected: t === value }, t)));
}

function courtForm(venue, court, onChange) {
  const form = h('form', { class: 'court-form', novalidate: true },
    h('input', { name: 'name', value: court?.name ?? '', maxlength: '30', 'aria-label': 'Nome da quadra', placeholder: 'Ex.: Campo 1' }),
    h('select', { name: 'modality', 'aria-label': 'Modalidade' },
      Object.entries(MODALITIES).map(([value, m]) => h('option', { value, selected: court?.modality === value }, m.label))),
    court ? h('label', { class: 'court-form__active' },
      h('input', { type: 'checkbox', name: 'active', checked: court.active }), ' Ativa') : null,
    h('button', { class: 'btn btn--secondary btn--sm', type: 'submit' }, court ? 'Salvar' : 'Adicionar quadra'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = form.elements.namedItem('name').value.trim();
    if (name.length < 2) {
      showToast('Dê um nome à quadra (2 a 30 caracteres).', 'error');
      return;
    }
    run(() => saveCourt(venue.id, {
      id: court?.id, name, modality: form.elements.namedItem('modality').value,
      active: court ? form.elements.namedItem('active').checked : true,
    }), court ? 'Quadra salva.' : 'Quadra adicionada.', 'court-save', onChange);
  });
  return form;
}

function extrasBlock(court, onChange) {
  const today = saoPauloToday();
  const form = h('form', { class: 'inline-form', novalidate: true },
    h('input', { type: 'date', name: 'day', min: today, 'aria-label': 'Data' }),
    timeSelect('starts', 'Início', '08:00'),
    timeSelect('ends', 'Fim', '12:00'),
    h('button', { class: 'btn btn--ghost btn--sm', type: 'submit' }, 'Abrir horário extra'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const get = (n) => form.elements.namedItem(n).value;
    if (!get('day')) return showToast('Escolha a data.', 'error');
    return run(() => addCourtExtra(court.id, { day: get('day'), starts: get('starts'), ends: get('ends') }),
      'Horário extra aberto.', 'court-extra', onChange);
  });
  const upcoming = (court.extras ?? []).filter((e) => e.day >= today).sort((a, b) => a.day.localeCompare(b.day));
  return h('div', { class: 'stack' },
    h('h4', {}, 'Horários extras'),
    h('p', { class: 'field-hint' }, 'Abre a quadra numa data fora da grade semanal.'),
    h('ul', { class: 'exception-list' }, upcoming.length ? upcoming.map((e) => h('li', {},
      `${e.day.split('-').reverse().join('/')} · ${short(e.starts)} às ${short(e.ends)}`,
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => run(() => removeCourtExtra(e.id), 'Horário removido.', 'court-extra', onChange) }, 'Remover')))
      : [h('li', { class: 'muted' }, 'Nenhum.')]),
    form);
}

function blocksBlock(court, onChange) {
  const form = h('form', { class: 'inline-form', novalidate: true },
    h('input', { type: 'datetime-local', name: 'starts', 'aria-label': 'Início do bloqueio', step: '1800' }),
    h('input', { type: 'datetime-local', name: 'ends', 'aria-label': 'Fim do bloqueio', step: '1800' }),
    h('input', { name: 'reason', maxlength: '120', placeholder: 'Motivo (opcional)', 'aria-label': 'Motivo' }),
    h('button', { class: 'btn btn--ghost btn--sm', type: 'submit' }, 'Bloquear'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const get = (n) => form.elements.namedItem(n).value;
    if (!get('starts') || !get('ends')) return showToast('Informe início e fim.', 'error');
    // datetime-local vem sem fuso: a agenda é sempre de São Paulo.
    const iso = (v) => new Date(`${v}:00-03:00`).toISOString();
    return run(() => addCourtBlock(court.id, { startsAt: iso(get('starts')), endsAt: iso(get('ends')), reason: get('reason') }),
      'Horário bloqueado.', 'court-block', onChange);
  });
  const upcoming = (court.blocks ?? []).filter((b) => new Date(b.ends_at) > new Date())
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return h('div', { class: 'stack' },
    h('h4', {}, 'Bloqueios'),
    h('p', { class: 'field-hint' }, 'Fecha a quadra num período, por exemplo feriado ou manutenção.'),
    h('ul', { class: 'exception-list' }, upcoming.length ? upcoming.map((b) => h('li', {},
      `${when(b.starts_at)} até ${when(b.ends_at)}${b.reason ? ` · ${b.reason}` : ''}`,
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => run(() => removeCourtBlock(b.id), 'Bloqueio removido.', 'court-block', onChange) }, 'Remover')))
      : [h('li', { class: 'muted' }, 'Nenhum.')]),
    form);
}

function courtCard(venue, court, onChange) {
  const hours = createRangesEditor({ title: 'Horário de funcionamento', ranges: court.hours ?? [], startKey: 'opens', endKey: 'closes' });
  const peaks = createRangesEditor({ title: 'Horário de pico', ranges: court.peaks ?? [], startKey: 'starts', endKey: 'ends', emptyLabel: 'Sem pico' });
  const prices = createPricePicker({ prices: court.prices ?? [] });

  const saveSchedule = () => {
    if (!hours.valid() || !peaks.valid()) {
      showToast('Confira os horários: o fim depois do início e sem faixas sobrepostas.', 'error');
      return;
    }
    const list = prices.read();
    if (!list.length) {
      showToast('Marque ao menos uma duração com preço.', 'error');
      return;
    }
    run(async () => {
      await setCourtHours(court.id, hours.read());
      await setCourtPeaks(court.id, peaks.read());
      await setCourtPrices(court.id, list);
    }, 'Agenda e preços salvos.', 'court-schedule', onChange);
  };

  return h('details', { class: 'court-card', open: !(court.hours?.length) },
    h('summary', {}, h('strong', {}, court.name), ` · ${MODALITIES[court.modality]?.label ?? court.modality}`,
      court.active ? null : h('span', { class: 'badge' }, 'Inativa')),
    h('div', { class: 'stack' },
      courtForm(venue, court, onChange),
      hours.el, peaks.el, prices.el,
      h('button', { class: 'btn btn--primary btn--block', type: 'button', onclick: saveSchedule }, 'Salvar agenda e preços'),
      extrasBlock(court, onChange),
      blocksBlock(court, onChange)));
}

export function createVenueCourts({ venue, onChange }) {
  return h('section', { class: 'panel stack' },
    h('h2', {}, '4. Quadras, agenda e preços'),
    h('p', { class: 'field-hint' }, 'Cada quadra tem a própria grade, o pico e os preços por jogador.'),
    (venue.courts ?? []).map((court) => courtCard(venue, court, onChange)),
    h('div', { class: 'stack' }, h('h3', {}, 'Nova quadra'), courtForm(venue, null, onChange)));
}
```


- [ ] **Step 2: Operadores e ligação na página**

Em `assets/js/pages/local.js`:
- Acrescente aos imports:

```js
import { createVenueCourts } from '../components/venue-courts.js';
import { addVenueOperator, removeVenueOperator } from '../core/api.js';
```

- Acrescente a função antes de `render()`:

```js
function operatorsSection() {
  const operators = (venue.operators ?? []).map((o) => o.profile).filter(Boolean);
  const form = h('form', { class: 'inline-form', novalidate: true },
    h('input', { name: 'username', placeholder: '@usuario', autocomplete: 'off', 'aria-label': 'Usuário do operador' }),
    h('button', { class: 'btn btn--secondary btn--sm', type: 'submit', disabled: operators.length >= 3 }, 'Adicionar'));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const username = form.elements.namedItem('username').value.trim().replace(/^@/, '').toLowerCase();
    if (!username) return;
    await withBusy(form, async () => {
      await addVenueOperator(venue.id, username);
      showToast('Operador adicionado.', 'success');
      await reload();
    }, 'venue-operator');
  });
  return h('section', { class: 'panel stack' },
    h('h2', {}, '5. Operadores'),
    h('p', { class: 'field-hint' }, 'Até 3 pessoas que fazem o check-in e marcam pagamentos na quadra. Elas não mexem em agenda nem preço.'),
    h('ul', { class: 'venue-mini-list' }, operators.length ? operators.map((p) => h('li', {},
      `@${p.username}`,
      h('button', {
        class: 'btn btn--ghost btn--sm', type: 'button',
        onclick: async () => {
          try {
            await removeVenueOperator(venue.id, p.id);
            showToast('Operador removido.', 'success');
            await reload();
          } catch (err) {
            notifyError(err, 'venue-operator');
          }
        },
      }, 'Remover')))
      : [h('li', { class: 'muted' }, 'Nenhum operador.')]),
    form);
}
```

- Em `render()`, troque `h('div', { id: 'courts-slot' }), h('div', { id: 'operators-slot' })` por:

```js
    createVenueCourts({ venue, onChange: reload }),
    operatorsSection());
```

- Troque o import de `../components/toast.js` por `import { showToast, notifyError } from '../components/toast.js';`.

- [ ] **Step 3: CSS**

No fim de `assets/css/components.css`:

```css
/* Quadras do local */
.court-card { border: 1px solid var(--border); border-radius: var(--r-md); padding: var(--s-3); background: var(--bg-2); }
.court-card > summary { cursor: pointer; display: flex; flex-wrap: wrap; gap: var(--s-2); align-items: center; }
.court-card[open] > summary { margin-bottom: var(--s-3); }
.court-form, .inline-form { display: flex; flex-wrap: wrap; gap: var(--s-2); align-items: center; }
.court-form input[name='name'], .inline-form input[name='reason'], .inline-form input[name='username'] { flex: 1 1 160px; min-width: 0; }
.court-form select, .inline-form select, .inline-form input[type='date'], .inline-form input[type='datetime-local'] { width: auto; }
.court-form__active { display: flex; gap: var(--s-1); align-items: center; }
.court-form__active input { width: auto; min-height: auto; accent-color: var(--neon); }
.exception-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-1); }
.exception-list li { display: flex; flex-wrap: wrap; gap: var(--s-2); align-items: center; justify-content: space-between; font-size: .9rem; }
```

- [ ] **Step 4: Testes e conferência**

Run: `npm test` e `node --check assets/js/components/venue-courts.js` e `node --check assets/js/pages/local.js`
Expected: PASS e sem saída.

Conferência em produção (depois da entrega):
1. Na "Arena Teste" da Tarefa 8, adicionar "Campo 1 · Society".
2. Grade: quarta das 18:00 às 22:00 e sábado das 08:00 às 24:00.
3. Pico: quarta das 19:00 às 22:00.
4. Preços: 1 h a R$ 10 / R$ 15 e 2 h a R$ 20 / R$ 25. "Salvar agenda e preços" grava tudo.
5. O painel de status passa a liberar "Enviar para análise".
6. Abrir um horário extra para amanhã, das 08:00 às 12:00, e removê-lo.
7. Bloquear um intervalo e removê-lo.
8. Adicionar um operador por @username e removê-lo.
9. Faixas sobrepostas mostram o aviso e não gravam.
10. A 375 px, sem rolagem horizontal.

- [ ] **Step 5: Commit e entrega**

```bash
git add assets/js/components/venue-courts.js assets/js/pages/local.js assets/css/components.css
git commit -m "feat: manage courts, schedule, prices and operators per venue

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.

---

### Task 10: Busca de quadras e página do local

**Files:**
- Create: `app/quadras.html`, `assets/js/pages/quadras.js`
- Create: `app/quadra.html`, `assets/js/pages/quadra.js`
- Create: `assets/js/components/venue-card.js`
- Modify: `assets/css/components.css` (bloco "Busca e página do local")

**Interfaces:**
- Consumes: `listVenues`, `getVenueBySlug`, `getCourtBusy`, `getRegions`, `getMyRoles` (Tarefa 4); `createVenuesMap`, `createPinPicker` não é usado aqui; `freeStarts`, `priceFor`, `saoPauloToday`, `addDays`, `weekdayOf` (Tarefa 2); `formatCents`, `DURATIONS`, `DURATION_LABELS`, `googleMapsUrl`, `formatPhone`, `WEEKDAY_LABELS` (Tarefa 1); `venueSlugFromLocation`, `venueHref`, `venueManageHref` (Tarefa 1).
- Produces:
  - `renderVenueCard(venue, { regionName })` devolve um `<li>`.
  - Na página do local, `#booking-slot` fica vazio, para a 3B colocar o formulário de pedido.

- [ ] **Step 1: Cartão de local**

`assets/js/components/venue-card.js`:

```js
import { h } from './dom.js';
import { MODALITIES } from '../lib/team.js';
import { venueHref } from '../lib/url.js';

export function renderVenueCard(venue, { regionName = '' } = {}) {
  const photo = (venue.photos ?? []).find((p) => p.kind === 'facade') ?? venue.photos?.[0];
  const modalities = [...new Set((venue.courts ?? []).filter((c) => c.active).map((c) => MODALITIES[c.modality]?.label))]
    .filter(Boolean).join(', ');
  return h('li', { class: 'venue-card' },
    h('a', { class: 'venue-card__link', href: venueHref(venue.slug) },
      photo ? h('img', { class: 'venue-card__photo', src: photo.url, alt: `Foto do ${venue.name}`, loading: 'lazy' })
        : h('span', { class: 'venue-card__photo venue-card__photo--empty', 'aria-hidden': 'true' }),
      h('span', { class: 'venue-card__body' },
        h('strong', {}, venue.name),
        h('span', { class: 'muted' }, [venue.neighborhood, regionName].filter(Boolean).join(' · ')),
        modalities ? h('span', { class: 'venue-card__tags' }, modalities) : null)));
}
```

- [ ] **Step 2: Página de busca**

`app/quadras.html`: copie o `<head>` de `app/local.html` (com o CSS do Leaflet), troque o `<title>` por `Quadras · VarzeaPro` e o script por `/assets/js/pages/quadras.js`, e use este `<body>`:

```html
<body>
  <main class="container page stack">
    <div class="page-head">
      <h1>Quadras</h1>
      <a class="btn btn--secondary btn--sm" href="/app/local-novo.html">Cadastrar meu local</a>
    </div>
    <form id="filters" class="panel filters" role="search">
      <div class="field">
        <label for="f-search">Buscar</label>
        <input id="f-search" name="search" type="search" placeholder="Nome ou bairro" autocomplete="off">
      </div>
      <div class="field">
        <label for="f-region">Cidade</label>
        <select id="f-region" name="region"></select>
      </div>
      <div class="field">
        <label for="f-modality">Modalidade</label>
        <select id="f-modality" name="modality"></select>
      </div>
      <button class="btn btn--secondary" type="submit">Filtrar</button>
    </form>
    <div class="view-toggle" role="group" aria-label="Visualização">
      <button id="view-list" class="btn btn--ghost btn--sm" type="button" aria-pressed="true">Lista</button>
      <button id="view-map" class="btn btn--ghost btn--sm" type="button" aria-pressed="false">Mapa</button>
    </div>
    <ul id="venue-list" class="venue-list" aria-live="polite"></ul>
    <div id="venue-map" class="venue-map venue-map--tall" hidden></div>
    <button id="more-btn" class="btn btn--ghost btn--block" type="button" hidden>Carregar mais</button>
  </main>
</body>
```

`assets/js/pages/quadras.js`:

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getRegions, listVenues } from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { renderVenueCard } from '../components/venue-card.js';
import { createVenuesMap } from '../components/venue-map.js';
import { notifyError } from '../components/toast.js';
import { MODALITIES } from '../lib/team.js';
import { venueHref } from '../lib/url.js';

boot();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions] = await Promise.all([getMyRoles(), getRegions()]);
renderNavbar({ profile, roles });

const PAGE_SIZE = 30;
const form = document.querySelector('#filters');
const list = document.querySelector('#venue-list');
const mapBox = document.querySelector('#venue-map');
const moreButton = document.querySelector('#more-btn');
const listButton = document.querySelector('#view-list');
const mapButton = document.querySelector('#view-map');
const field = (name) => form.elements.namedItem(name);
const regionName = (id) => regions.find((r) => r.id === id)?.name ?? '';
let offset = 0;
let loaded = [];
let mapHandle = null;

field('region').append(h('option', { value: '' }, 'Todas as cidades'),
  ...regions.map((r) => h('option', { value: r.id }, `${r.name}/${r.state}`)));
field('modality').append(h('option', { value: '' }, 'Todas'),
  ...Object.entries(MODALITIES).map(([value, m]) => h('option', { value }, m.label)));

async function load({ reset }) {
  if (reset) {
    offset = 0;
    loaded = [];
    list.replaceChildren();
  }
  try {
    const venues = await listVenues({
      regionId: Number(field('region').value) || null, modality: field('modality').value || null,
      search: field('search').value, limit: PAGE_SIZE, offset,
    });
    loaded = [...loaded, ...venues];
    list.append(...venues.map((v) => renderVenueCard(v, { regionName: regionName(v.region_id) })));
    if (reset && venues.length === 0) list.append(h('li', { class: 'muted' }, 'Nenhuma quadra encontrada com esses filtros.'));
    offset += venues.length;
    moreButton.hidden = venues.length < PAGE_SIZE;
    if (!mapBox.hidden) await showMap();
  } catch (err) {
    notifyError(err, 'venue-list');
  }
}

async function showMap() {
  mapHandle?.destroy();
  mapBox.replaceChildren();
  try {
    mapHandle = await createVenuesMap(mapBox, loaded, { onSelect: (v) => { window.location.href = venueHref(v.slug); } });
  } catch {
    mapBox.replaceChildren(h('p', { class: 'map-error' }, 'Não deu para carregar o mapa.'));
  }
}

function setView(map) {
  listButton.setAttribute('aria-pressed', String(!map));
  mapButton.setAttribute('aria-pressed', String(map));
  list.hidden = map;
  mapBox.hidden = !map;
  if (map) showMap();
}

listButton.addEventListener('click', () => setView(false));
mapButton.addEventListener('click', () => setView(true));
form.addEventListener('submit', (event) => {
  event.preventDefault();
  load({ reset: true });
});
moreButton.addEventListener('click', () => load({ reset: false }));
load({ reset: true });
```

- [ ] **Step 3: Página do local**

`app/quadra.html`: copie o `<head>` de `app/local.html` (com o CSS do Leaflet), troque o `<title>` por `Quadra · VarzeaPro` e o script por `/assets/js/pages/quadra.js`, e use `<body><main id="content" class="container container--text page stack" aria-live="polite"><p class="muted">Carregando...</p></main></body>`.

`assets/js/pages/quadra.js`:

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getVenueBySlug, getCourtBusy } from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { createVenuesMap } from '../components/venue-map.js';
import { notifyError } from '../components/toast.js';
import { MODALITIES } from '../lib/team.js';
import { formatCents, DURATIONS, DURATION_LABELS, googleMapsUrl, formatPhone, WEEKDAY_LABELS, formatCep } from '../lib/venue.js';
import { freeStarts, priceFor, saoPauloToday, addDays, weekdayOf } from '../lib/schedule.js';
import { venueSlugFromLocation, venueManageHref } from '../lib/url.js';

boot();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const roles = await getMyRoles();
renderNavbar({ profile, roles });

const root = document.querySelector('#content');
const slug = venueSlugFromLocation(window.location.pathname, window.location.search);
const venue = slug ? await getVenueBySlug(slug) : null;

function priceTable(court) {
  const rows = DURATIONS.map((m) => court.prices?.find((p) => p.minutes === m)).filter(Boolean);
  if (!rows.length) return h('p', { class: 'muted' }, 'Sem preços cadastrados.');
  return h('table', { class: 'price-table' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Duração'), h('th', {}, 'Normal'), h('th', {}, 'Pico'))),
    h('tbody', {}, rows.map((p) => h('tr', {},
      h('td', {}, DURATION_LABELS[p.minutes]), h('td', {}, formatCents(p.price_cents)), h('td', {}, formatCents(p.peak_price_cents))))),
    h('caption', { class: 'field-hint' }, 'Valor por jogador.'));
}

function agenda(court) {
  const today = saoPauloToday();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const offered = DURATIONS.filter((m) => court.prices?.some((p) => p.minutes === m));
  let day = today;
  let minutes = offered[0];
  const slots = h('ul', { class: 'slot-list', 'aria-live': 'polite' });
  const dayButtons = days.map((d) => h('button', {
    class: 'chip', type: 'button', 'aria-pressed': String(d === day),
    onclick: () => { day = d; refresh(); },
  }, i18nDay(d, today)));
  const durationSelect = h('select', { 'aria-label': 'Duração', onchange: () => { minutes = Number(durationSelect.value); refresh(); } },
    offered.map((m) => h('option', { value: m }, DURATION_LABELS[m])));

  async function refresh() {
    dayButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(days[i] === day)));
    if (!minutes) {
      slots.replaceChildren(h('li', { class: 'muted' }, 'Sem durações com preço.'));
      return;
    }
    slots.replaceChildren(h('li', { class: 'muted' }, 'Carregando...'));
    try {
      const from = new Date(`${day}T00:00:00-03:00`).toISOString();
      const to = new Date(`${addDays(day, 1)}T00:00:00-03:00`).toISOString();
      const busy = await getCourtBusy(court.id, from, to);
      const free = freeStarts({ date: day, minutes, hours: court.hours, extras: court.extras, peaks: court.peaks, busy });
      slots.replaceChildren(...(free.length ? free.map((s) => h('li', { class: `slot${s.isPeak ? ' slot--peak' : ''}` },
        h('strong', {}, s.start), h('small', {}, formatCents(priceFor(court.prices, minutes, s.isPeak))),
        s.isPeak ? h('small', {}, 'pico') : null))
        : [h('li', { class: 'muted' }, 'Nenhum horário livre nesse dia.')]));
    } catch (err) {
      notifyError(err, 'court-agenda');
    }
  }

  refresh();
  return h('div', { class: 'stack agenda' },
    h('div', { class: 'chips day-chips' }, dayButtons),
    h('label', { class: 'agenda__duration' }, 'Duração ', durationSelect),
    slots);
}

function i18nDay(date, today) {
  if (date === today) return 'Hoje';
  if (date === addDays(today, 1)) return 'Amanhã';
  const [, month, dayNumber] = date.split('-');
  return `${WEEKDAY_LABELS[weekdayOf(date)].slice(0, 3)} ${dayNumber}/${month}`;
}

if (!venue) {
  root.replaceChildren(h('div', { class: 'panel stack' },
    h('h1', {}, 'Quadra não encontrada'),
    h('p', { class: 'muted' }, 'O endereço pode estar errado ou o local não está disponível.'),
    h('a', { class: 'btn btn--secondary', href: '/app/quadras.html' }, 'Ver quadras')));
} else {
  document.title = `${venue.name} · VarzeaPro`;
  const mapBox = h('div', { class: 'venue-map' });
  const address = [venue.street, venue.number, venue.complement, venue.neighborhood, `${venue.city}/${venue.state}`, formatCep(venue.cep)]
    .filter(Boolean).join(', ');
  root.replaceChildren(
    h('section', { class: 'stack' },
      h('div', { class: 'page-head' },
        h('h1', {}, venue.name),
        venue.owner_id === profile.id ? h('a', { class: 'btn btn--secondary btn--sm', href: venueManageHref(venue.id) }, 'Gerenciar') : null),
      h('ul', { class: 'venue-gallery' }, (venue.photos ?? []).map((p) => h('li', {},
        h('img', { src: p.url, alt: p.kind === 'facade' ? `Fachada do ${venue.name}` : `Foto do ${venue.name}`, loading: 'lazy' })))),
      venue.description ? h('p', {}, venue.description) : null,
      h('p', { class: 'muted' }, address),
      h('div', { class: 'venue-actions' },
        h('a', { class: 'btn btn--secondary btn--sm', href: googleMapsUrl(venue.lat, venue.lng), target: '_blank', rel: 'noopener' }, 'Como chegar'),
        venue.phone ? h('a', { class: 'btn btn--ghost btn--sm', href: `tel:+55${venue.phone}` }, formatPhone(venue.phone)) : null),
      mapBox),
    ...(venue.courts ?? []).filter((c) => c.active).map((court) => h('section', { class: 'panel stack' },
      h('h2', {}, court.name, h('span', { class: 'badge' }, MODALITIES[court.modality]?.label ?? court.modality)),
      priceTable(court),
      h('h3', {}, 'Horários livres'),
      agenda(court))),
    h('div', { id: 'booking-slot' }));
  createVenuesMap(mapBox, [venue]).catch(() => mapBox.replaceChildren(h('p', { class: 'map-error' }, 'Não deu para carregar o mapa.')));
}
```

- [ ] **Step 4: CSS**

No fim de `assets/css/components.css`:

```css
/* Busca e página do local */
.page-head { display: flex; flex-wrap: wrap; gap: var(--s-2); align-items: center; justify-content: space-between; }
.view-toggle { display: flex; gap: var(--s-2); }
.view-toggle [aria-pressed='true'] { border-color: var(--neon); color: var(--neon); }
.venue-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-3); }
.venue-card { border: 1px solid var(--border); border-radius: var(--r-md); background: var(--surface); }
.venue-card__link { display: flex; gap: var(--s-3); align-items: center; padding: var(--s-2); color: var(--text); text-decoration: none; min-width: 0; }
.venue-card__link:hover strong { color: var(--neon); }
.venue-card__photo { width: 72px; height: 72px; flex: 0 0 72px; border-radius: var(--r-sm); object-fit: cover; background: var(--bg-2); }
.venue-card__body { display: grid; gap: 2px; min-width: 0; }
.venue-card__tags { font-size: .8rem; color: var(--neon); }
.venue-gallery { list-style: none; margin: 0; padding: 0; display: flex; gap: var(--s-2); overflow-x: auto; scroll-snap-type: x mandatory; }
.venue-gallery li { flex: 0 0 auto; scroll-snap-align: start; }
.venue-gallery img { width: 200px; height: 200px; object-fit: cover; border-radius: var(--r-md); background: var(--bg-2); }
.venue-actions { display: flex; flex-wrap: wrap; gap: var(--s-2); }
.price-table { width: 100%; border-collapse: collapse; caption-side: bottom; }
.price-table th, .price-table td { text-align: left; padding: var(--s-1) var(--s-2); border-bottom: 1px solid var(--border); }
.day-chips { overflow-x: auto; flex-wrap: nowrap; padding-bottom: var(--s-1); }
.day-chips .chip { flex: 0 0 auto; }
.agenda__duration select { width: auto; display: inline-block; }
.slot-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: var(--s-2); }
.slot { display: grid; gap: 2px; justify-items: center; padding: var(--s-2); border: 1px solid var(--border); border-radius: var(--r-sm); }
.slot--peak { border-color: var(--gold); }
.slot--peak small:last-child { color: var(--gold); }
```

- [ ] **Step 5: Testes e conferência**

Run: `npm test` e `node --check` nos três arquivos JS novos.
Expected: PASS e sem saída.

Conferência em produção (depois de aprovar a "Arena Teste" na Tarefa 11, ou com um local já aprovado):
- `/app/quadras.html` lista o local com foto, bairro e modalidade;
- os filtros funcionam, e "Mapa" mostra o marcador, cujo popup leva à página do local;
- `/quadra/{slug}` mostra galeria, endereço, "Como chegar", mapa, tabela de preços e os dias "Hoje", "Amanhã" e seguintes;
- numa quarta, a 1 h mostra inícios das 18:00 às 21:00, com "pico" a partir das 19:00;
- um bloqueio cadastrado tira os horários afetados;
- a 375 px, sem rolagem horizontal; sem sessão, a página leva ao login e volta.

- [ ] **Step 6: Commit e entrega**

```bash
git add app/quadras.html app/quadra.html assets/js/pages/quadras.js assets/js/pages/quadra.js assets/js/components/venue-card.js assets/css/components.css
git commit -m "feat: add courts search with map and public venue page with free slots

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.

---

### Task 11: Moderação de locais, navbar e auditoria

**Files:**
- Create: `app/moderacao.html`, `assets/js/pages/moderacao.js`
- Modify: `assets/js/core/guard.js` (nova `requireAnyRole`)
- Modify: `assets/js/components/modal.js` (nova `promptDialog`)
- Modify: `assets/js/core/api.js` (nova `getVenuesByStatus`)
- Modify: `assets/js/components/navbar.js` (links "Quadras" e "Moderação")
- Modify: `assets/js/pages/master.js` (rótulos e nome do local na auditoria)
- Modify: `assets/css/components.css` (bloco "Moderação")

**Interfaces:**
- Consumes: `reviewVenue`, `setVenueStatus`, `venuesNear`, `getRegions` (Tarefa 4); `googleMapsUrl`, `formatCep` (Tarefa 1).
- Produces:
  - `requireAnyRole(roles: string[]): Promise<roles>` bloqueia a página com "Acesso negado" se o usuário não tiver nenhum dos papéis.
  - `promptDialog({ title, label, confirmLabel, required, danger }): Promise<string | null>`.
  - `getVenuesByStatus(status)` devolve, como `getPendingVenues`, os locais visíveis pela RLS com aquele status.

- [ ] **Step 1: Guard, diálogo e API**

Em `assets/js/core/guard.js`, depois de `requireRole`:

```js
export async function requireAnyRole(wanted) {
  const roles = await getMyRoles();
  if (!roles.some((r) => wanted.includes(r.role))) {
    renderBlocked('Acesso negado', 'Você não tem permissão para ver esta página.', false);
    return halt();
  }
  return roles;
}
```

Em `assets/js/components/modal.js`, no fim:

```js
export function promptDialog({ title, label, confirmLabel = 'Confirmar', required = false, danger = false }) {
  return new Promise((resolve) => {
    const input = h('textarea', { id: 'f-prompt', rows: '3', maxlength: '500' });
    const ok = h('button', { class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`, value: 'ok', disabled: required }, confirmLabel);
    input.addEventListener('input', () => { ok.disabled = required && !input.value.trim(); });
    const dialog = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog', class: 'stack' },
        h('h2', { class: 'dialog__title' }, title),
        h('div', { class: 'field' }, h('label', { for: 'f-prompt' }, label), input),
        h('div', { class: 'dialog__actions' },
          h('button', { class: 'btn btn--ghost', value: 'cancel' }, 'Cancelar'),
          ok)));
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'ok' ? input.value.trim() : null);
      dialog.remove();
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
```

Em `assets/js/core/api.js`, troque `getPendingVenues` por:

```js
export async function getVenuesByStatus(status) {
  return unwrap(await supabase.from('venues')
    .select(`${VENUE_COLUMNS},photos:venue_photos(url,kind,position),owner:profiles!venues_owner_id_fkey(username)`)
    .eq('status', status).order('submitted_at')).map(sortVenue);
}

export const getPendingVenues = () => getVenuesByStatus('pending');
```

- [ ] **Step 2: Página de moderação**

`app/moderacao.html`: copie o `<head>` de `app/times.html` (sem Leaflet), troque o `<title>` por `Moderação · VarzeaPro` e o script por `/assets/js/pages/moderacao.js`, e use:

```html
<body>
  <main class="container page stack">
    <h1>Moderação de locais</h1>
    <section class="panel stack">
      <h2>Aguardando análise</h2>
      <ul id="pending-list" class="moderation-list" aria-live="polite"></ul>
    </section>
    <section class="panel stack">
      <h2>Aprovados</h2>
      <ul id="approved-list" class="moderation-list"></ul>
    </section>
    <section class="panel stack">
      <h2>Suspensos</h2>
      <ul id="suspended-list" class="moderation-list"></ul>
    </section>
  </main>
</body>
```

`assets/js/pages/moderacao.js`:

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding, requireAnyRole } from '../core/guard.js';
import { getRegions, getVenuesByStatus, reviewVenue, setVenueStatus, venuesNear } from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { confirmDialog, promptDialog } from '../components/modal.js';
import { showToast, notifyError } from '../components/toast.js';
import { googleMapsUrl, formatCep } from '../lib/venue.js';
import { venueHref } from '../lib/url.js';

boot();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const roles = await requireAnyRole(['master', 'moderator']);
renderNavbar({ profile, roles });

const regions = await getRegions();
const regionName = (id) => regions.find((r) => r.id === id)?.name ?? '';
const lists = {
  pending: document.querySelector('#pending-list'),
  approved: document.querySelector('#approved-list'),
  suspended: document.querySelector('#suspended-list'),
};

async function act(action, success) {
  try {
    await action();
    showToast(success, 'success');
    await loadAll();
  } catch (err) {
    notifyError(err, 'venue-moderation');
  }
}

function address(v) {
  return [v.street, v.number, v.complement, v.neighborhood, `${v.city ?? ''}/${v.state ?? ''}`, formatCep(v.cep)].filter(Boolean).join(', ');
}

function pendingCard(v) {
  const near = h('p', { class: 'field-hint' }, 'Procurando locais próximos...');
  venuesNear(v.lat, v.lng, v.id)
    .then((rows) => {
      near.textContent = rows.length
        ? `Possíveis duplicatas: ${rows.map((n) => `${n.name} (${n.status === 'approved' ? 'aprovado' : 'em análise'}, ~${n.meters} m)`).join('; ')}`
        : 'Nenhum outro local a menos de 100 m.';
      near.classList.toggle('moderation-alert', rows.length > 0);
    })
    .catch(() => { near.textContent = 'Não deu para checar duplicatas.'; });
  return h('li', { class: 'moderation-card' },
    h('div', { class: 'moderation-card__photos' }, (v.photos ?? []).map((p) => h('figure', {},
      h('img', { src: p.url, alt: p.kind === 'facade' ? 'Fachada' : 'Foto', loading: 'lazy' }),
      h('figcaption', {}, p.kind === 'facade' ? 'Fachada' : 'Foto')))),
    h('strong', {}, v.name),
    h('span', { class: 'muted' }, `${regionName(v.region_id)} · por @${v.owner?.username ?? '?'}`),
    h('span', {}, address(v)),
    h('a', { href: googleMapsUrl(v.lat, v.lng), target: '_blank', rel: 'noopener' }, 'Conferir no Google Maps'),
    near,
    h('div', { class: 'moderation-card__actions' },
      h('button', {
        class: 'btn btn--primary btn--sm', type: 'button',
        onclick: async () => {
          if (await confirmDialog({ title: 'Aprovar local', message: `${v.name} vai aparecer na busca.`, confirmLabel: 'Aprovar' })) {
            await act(() => reviewVenue(v.id, true, null), 'Local aprovado.');
          }
        },
      }, 'Aprovar'),
      h('button', {
        class: 'btn btn--ghost btn--sm', type: 'button',
        onclick: async () => {
          const note = await promptDialog({ title: 'Recusar local', label: 'O que o dono precisa ajustar?', confirmLabel: 'Recusar', required: true, danger: true });
          if (note) await act(() => reviewVenue(v.id, false, note), 'Local recusado.');
        },
      }, 'Recusar')));
}

function approvedCard(v) {
  return h('li', { class: 'moderation-row' },
    h('a', { href: venueHref(v.slug) }, v.name), h('span', { class: 'muted' }, regionName(v.region_id)),
    h('button', {
      class: 'btn btn--ghost btn--sm', type: 'button',
      onclick: async () => {
        const note = await promptDialog({ title: 'Suspender local', label: 'Motivo da suspensão', confirmLabel: 'Suspender', required: true, danger: true });
        if (note) await act(() => setVenueStatus(v.id, 'suspended', note), 'Local suspenso.');
      },
    }, 'Suspender'));
}

function suspendedCard(v) {
  return h('li', { class: 'moderation-row' },
    h('strong', {}, v.name), h('span', { class: 'muted' }, v.review_note ?? ''),
    h('button', {
      class: 'btn btn--secondary btn--sm', type: 'button',
      onclick: async () => {
        if (await confirmDialog({ title: 'Reativar local', message: `${v.name} volta à busca.`, confirmLabel: 'Reativar' })) {
          await act(() => setVenueStatus(v.id, 'approved', null), 'Local reativado.');
        }
      },
    }, 'Reativar'));
}

async function loadAll() {
  const [pending, approved, suspended] = await Promise.all(['pending', 'approved', 'suspended'].map(getVenuesByStatus));
  const fill = (el, rows, card, empty) => el.replaceChildren(...(rows.length ? rows.map(card) : [h('li', { class: 'muted' }, empty)]));
  fill(lists.pending, pending, pendingCard, 'Nenhum local aguardando.');
  fill(lists.approved, approved, approvedCard, 'Nenhum local aprovado.');
  fill(lists.suspended, suspended, suspendedCard, 'Nenhum local suspenso.');
}

loadAll().catch((err) => notifyError(err, 'venue-moderation'));
```

- [ ] **Step 3: Navbar e auditoria**

Em `assets/js/components/navbar.js`, troque a linha `const isMaster = …` por:

```js
  const isMaster = roles.some((r) => r.role === 'master');
  const canModerate = roles.some((r) => r.role === 'master' || r.role === 'moderator');
```

e, dentro de `h('nav', …)`, depois de `link('/app/times.html', 'Times'),`:

```js
      link('/app/quadras.html', 'Quadras'),
```

e, antes de `isMaster ? link('/app/master.html', 'Master') : null,`:

```js
      canModerate ? link('/app/moderacao.html', 'Moderação') : null,
```

Em `assets/js/pages/master.js`, acrescente ao `ACTION_LABELS`:

```js
  venue_create: 'criou o local', venue_submit: 'enviou para análise o local', venue_approve: 'aprovou o local',
  venue_reject: 'recusou o local', venue_suspend: 'suspendeu o local', venue_reactivate: 'reativou o local',
  venue_operator_add: 'adicionou operador no local', venue_operator_remove: 'removeu operador do local',
  court_update: 'mexeu na agenda do local',
```

e, em `loadAudit`, troque `const targetName = entry.payload?.team_name` (e as duas linhas seguintes) por:

```js
    const groupName = entry.payload?.team_name ?? entry.payload?.venue_name;
    const targetName = groupName
      ? `${groupName}${player}`
      : (target?.username ? `@${target.username}` : entry.target_id?.slice(0, 8));
```

- [ ] **Step 4: CSS**

No fim de `assets/css/components.css`:

```css
/* Moderação */
.moderation-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-3); }
.moderation-card { display: grid; gap: var(--s-1); padding: var(--s-3); border: 1px solid var(--border); border-radius: var(--r-md); }
.moderation-card__photos { display: flex; gap: var(--s-2); overflow-x: auto; }
.moderation-card__photos figure { margin: 0; flex: 0 0 auto; display: grid; gap: 2px; justify-items: center; font-size: .75rem; color: var(--text-2); }
.moderation-card__photos img { width: 96px; height: 96px; object-fit: cover; border-radius: var(--r-sm); }
.moderation-card__actions { display: flex; flex-wrap: wrap; gap: var(--s-2); margin-top: var(--s-1); }
.moderation-alert { color: var(--gold); }
.moderation-row { display: flex; flex-wrap: wrap; gap: var(--s-2); align-items: center; justify-content: space-between; }
```

- [ ] **Step 5: Testes e conferência**

Run: `npm test` e `node --check` em `assets/js/pages/moderacao.js`, `assets/js/core/guard.js`, `assets/js/components/modal.js`, `assets/js/components/navbar.js` e `assets/js/pages/master.js`.
Expected: PASS e sem saída.

Conferência em produção (conta master do usuário):
- a navbar mostra "Quadras" e "Moderação", e `/app/moderacao.html` lista a "Arena Teste" em "Aguardando análise", com fotos, endereço, link do Google Maps e o resultado da checagem de duplicatas;
- "Recusar" exige motivo, e o dono vê o aviso no sino;
- reenviar e "Aprovar" fazem o local aparecer em "Aprovados" e na busca;
- "Suspender" com motivo tira o local da busca, e "Reativar" devolve;
- `/app/master.html` → "Últimas ações" mostra as ações com o nome do local;
- uma conta comum que abre `/app/moderacao.html` vê "Acesso negado".

- [ ] **Step 6: Commit e entrega**

```bash
git add app/moderacao.html assets/js/pages/moderacao.js assets/js/core/guard.js assets/js/components/modal.js assets/js/core/api.js assets/js/components/navbar.js assets/js/pages/master.js assets/css/components.css
git commit -m "feat: add venue moderation page and courts navigation

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.
