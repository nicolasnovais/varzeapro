# Parte 4: Páginas (Tarefas 8 a 11)

Todas as páginas seguem o molde da Fase 1: HTML estático com o `<head>` padrão, um script em `assets/js/pages/` que começa com `boot()`, `requireAuth()` e `requireOnboarding()`. Verifique cada tarefa com `npm run dev` em `http://localhost:3000`, logado com uma conta de teste, no celular (DevTools a 375 px) e no desktop. Localmente, use `/app/time.html?t={slug}` e `/app/convite.html?c={codigo}`; os caminhos bonitos só existem na Vercel.

---

### Task 8: Lista de times e criação de time

**Files:**
- Create: `assets/js/components/team-form.js`
- Create: `assets/js/components/crest-upload.js`
- Create: `app/times.html`, `assets/js/pages/times.js`
- Create: `app/time-novo.html`, `assets/js/pages/time-novo.js`

**Interfaces:**
- Consumes: `listTeams`, `requestJoin`, `cancelRequest`, `getMyMembership`, `createTeam`, `uploadTeamCrest` (Tarefa 6); `renderTeamCard`, `renderTeamCrest` (Tarefa 7); `validateTeam`, `MODALITIES`, `teamHref` (Tarefas 1 e 2).
- Produces:
  - `teamFieldset(team, regions, { lockModality = false }): HTMLFieldSetElement` com campos `name`, `tag`, `modality`, `region_id`, `neighborhood`, `founded_year`, `color_primary`, `color_secondary` (ids `f-name`, `f-tag`, `f-modality`, `f-region`, `f-neighborhood`, `f-founded`, `f-color1`, `f-color2`).
  - `readTeam(form): values` já normalizado (sigla e cores em maiúsculas, `region_id` número, `founded_year` número ou `null`).
  - `createCrestPicker({ onReady(blob), onClear(), hasCrest }): HTMLElement`.
  - Página de time recebe `?novo=1` depois da criação.

- [ ] **Step 1: Criar `assets/js/components/team-form.js`**

```js
import { h } from './dom.js';
import { GUARULHOS_NEIGHBORHOODS } from './profile-fields.js';
import { MODALITIES, DEFAULT_COLORS, normalizeTag, normalizeColor } from '../lib/team.js';

const errorSlot = (name) => h('small', { class: 'field-error', 'data-error-for': name });

function label(id, text, required) {
  return h('label', { for: id }, text, required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null);
}

export function teamFieldset(team, regions, { lockModality = false } = {}) {
  const t = team ?? {};
  return h('fieldset', { class: 'fieldset' },
    h('legend', {}, 'Dados do time'),
    h('div', { class: 'field' },
      label('f-name', 'Nome do time', true),
      h('input', { id: 'f-name', name: 'name', value: t.name ?? '', required: true, maxlength: '40', autocomplete: 'off' }),
      errorSlot('name')),
    h('div', { class: 'field' },
      label('f-tag', 'Sigla', true),
      h('input', {
        id: 'f-tag', name: 'tag', value: t.tag ?? '', required: true, maxlength: '3',
        autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false',
      }),
      h('small', { class: 'field-hint' }, '3 letras sem acento. Aparece no escudo gerado.'),
      errorSlot('tag')),
    h('div', { class: 'field' },
      label('f-modality', 'Modalidade', true),
      h('select', { id: 'f-modality', name: 'modality', required: true, disabled: lockModality },
        h('option', { value: '' }, 'Selecione'),
        Object.entries(MODALITIES).map(([value, m]) => h('option', { value, selected: t.modality === value },
          `${m.label} (até ${m.max} jogadores)`))),
      lockModality ? h('small', { class: 'field-hint' }, 'A modalidade não muda depois que o time é criado.') : null,
      errorSlot('modality')),
    h('div', { class: 'field' },
      label('f-region', 'Cidade', true),
      h('select', { id: 'f-region', name: 'region_id', required: true },
        regions.map((r) => h('option', {
          value: r.id, selected: String(r.id) === String(t.region_id ?? regions[0]?.id),
        }, `${r.name}/${r.state}`))),
      errorSlot('region_id')),
    h('div', { class: 'field' },
      label('f-neighborhood', 'Bairro', false),
      h('input', { id: 'f-neighborhood', name: 'neighborhood', value: t.neighborhood ?? '', maxlength: '60', list: 'team-neighborhoods' }),
      h('datalist', { id: 'team-neighborhoods' }, GUARULHOS_NEIGHBORHOODS.map((n) => h('option', { value: n }))),
      errorSlot('neighborhood')),
    h('div', { class: 'field' },
      label('f-founded', 'Ano de fundação', false),
      h('input', {
        id: 'f-founded', name: 'founded_year', type: 'number', inputmode: 'numeric',
        min: '1900', max: String(new Date().getFullYear()), value: t.founded_year ?? '',
      }),
      errorSlot('founded_year')),
    h('div', { class: 'color-pair' },
      h('div', { class: 'field' },
        label('f-color1', 'Cor principal', true),
        h('input', { id: 'f-color1', name: 'color_primary', type: 'color', value: (t.color_primary ?? DEFAULT_COLORS.primary).toLowerCase() }),
        errorSlot('color_primary')),
      h('div', { class: 'field' },
        label('f-color2', 'Cor secundária', true),
        h('input', { id: 'f-color2', name: 'color_secondary', type: 'color', value: (t.color_secondary ?? DEFAULT_COLORS.secondary).toLowerCase() }),
        errorSlot('color_secondary'))));
}

// Usa elements.namedItem porque form.name é o nome do próprio formulário.
export function readTeam(form) {
  const get = (name) => form.elements.namedItem(name).value;
  const year = get('founded_year').trim();
  return {
    name: get('name').trim(),
    tag: normalizeTag(get('tag')),
    modality: get('modality'),
    region_id: Number(get('region_id')) || null,
    neighborhood: get('neighborhood').trim(),
    founded_year: year ? Number(year) : null,
    color_primary: normalizeColor(get('color_primary')),
    color_secondary: normalizeColor(get('color_secondary')),
  };
}
```

- [ ] **Step 2: Criar `assets/js/components/crest-upload.js`**

```js
import { h } from './dom.js';
import { checkRawFile, processAvatar } from '../lib/image.js';
import { translateError } from '../core/errors.js';

// Escolhe e prepara a imagem do escudo (mesmo tratamento da foto de perfil).
export function createCrestPicker({ onReady, onClear, hasCrest = false }) {
  const input = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1' });
  const choose = h('button', { class: 'btn btn--secondary', type: 'button' }, hasCrest ? 'Trocar escudo' : 'Enviar escudo');
  const clear = h('button', { class: 'btn btn--ghost', type: 'button', hidden: !hasCrest }, 'Usar escudo gerado');
  const status = h('small', { class: 'field-hint', 'aria-live': 'polite' },
    'Opcional. Sem imagem, o app gera um escudo com a sigla e as cores.');

  choose.addEventListener('click', () => input.click());
  clear.addEventListener('click', async () => {
    clear.disabled = true;
    try {
      await onClear?.();
      clear.hidden = true;
      choose.textContent = 'Enviar escudo';
      status.textContent = 'Usando o escudo gerado.';
    } catch (err) {
      console.error('[VarzeaPro:crest]', err);
      status.textContent = translateError(err);
    } finally {
      clear.disabled = false;
    }
  });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = checkRawFile(file);
    if (problem) {
      status.textContent = problem;
      return;
    }
    choose.disabled = true;
    status.textContent = 'Preparando a imagem...';
    try {
      await onReady(await processAvatar(file));
      status.textContent = 'Escudo pronto.';
      clear.hidden = false;
      choose.textContent = 'Trocar escudo';
    } catch (err) {
      console.error('[VarzeaPro:crest]', err);
      status.textContent = translateError(err);
    } finally {
      choose.disabled = false;
    }
  });

  return h('div', { class: 'stack' }, h('div', { class: 'manage-row__actions' }, choose, clear), status, input);
}
```

- [ ] **Step 3: Criar `app/times.html`**

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Times · VarzeaPro</title>
  <meta name="description" content="VarzeaPro: sua carta de jogador, seu time e a várzea de Guarulhos num só lugar.">
  <meta name="theme-color" content="#0B0F1A">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <link rel="stylesheet" href="/assets/css/card.css">
  <script type="module" src="/assets/js/pages/times.js"></script>
</head>
<body>
  <main class="container page stack">
    <h1>Times</h1>
    <p id="captain-hint" class="muted" hidden></p>
    <a id="create-link" class="btn btn--primary" href="/app/time-novo.html">Criar time</a>
    <form id="filters" class="panel filters" role="search">
      <div class="field">
        <label for="f-search">Buscar</label>
        <input id="f-search" name="search" type="search" placeholder="Nome ou sigla" autocomplete="off">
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
    <ul id="team-list" class="team-list" aria-live="polite"></ul>
    <button id="more-btn" class="btn btn--ghost btn--block" type="button" hidden>Carregar mais</button>
  </main>
</body>
</html>
```

- [ ] **Step 4: Criar `assets/js/pages/times.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getRegions, getMyMembership, listTeams, requestJoin, cancelRequest } from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { renderTeamCard } from '../components/team-card.js';
import { confirmDialog } from '../components/modal.js';
import { showToast, notifyError } from '../components/toast.js';
import { MODALITIES } from '../lib/team.js';
import { teamHref } from '../lib/url.js';

boot();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions, membership] = await Promise.all([getMyRoles(), getRegions(), getMyMembership()]);
renderNavbar({ profile, roles });

const PAGE_SIZE = 30;
const form = document.querySelector('#filters');
const list = document.querySelector('#team-list');
const moreButton = document.querySelector('#more-btn');
const field = (name) => form.elements.namedItem(name);
let offset = 0;

if (new URLSearchParams(window.location.search).get('dissolvido') === '1') {
  showToast('Time dissolvido.', 'success');
  history.replaceState(null, '', '/app/times.html');
}

if (membership?.role === 'captain') {
  document.querySelector('#create-link').hidden = true;
  const hint = document.querySelector('#captain-hint');
  hint.hidden = false;
  hint.append('Você é capitão do ', h('a', { href: teamHref(membership.team.slug) }, membership.team.name), '.');
}

field('region').append(
  h('option', { value: '' }, 'Todas as cidades'),
  ...regions.map((r) => h('option', { value: r.id }, `${r.name}/${r.state}`)));
field('modality').append(
  h('option', { value: '' }, 'Todas'),
  ...Object.entries(MODALITIES).map(([value, m]) => h('option', { value }, m.label)));

const regionName = (id) => {
  const region = regions.find((r) => r.id === id);
  return region ? `${region.name}/${region.state}` : '';
};

function card(team) {
  const el = renderTeamCard(team, {
    regionName: regionName(team.region_id),
    onRequest: async () => {
      const message = membership
        ? `Se o ${team.name} aprovar, você sai do ${membership.team.name}.`
        : `O capitão do ${team.name} vai receber seu pedido.`;
      if (!(await confirmDialog({ title: 'Pedir para entrar', message, confirmLabel: 'Enviar pedido' }))) return;
      try {
        const requestId = await requestJoin(team.id);
        showToast('Pedido enviado!', 'success');
        el.replaceWith(card({ ...team, my_request_id: requestId }));
      } catch (err) {
        notifyError(err, 'request-join');
      }
    },
    onCancel: async () => {
      try {
        await cancelRequest(team.my_request_id);
        showToast('Pedido cancelado.', 'success');
        el.replaceWith(card({ ...team, my_request_id: null }));
      } catch (err) {
        notifyError(err, 'cancel-request');
      }
    },
  });
  return el;
}

async function load({ reset = false } = {}) {
  if (reset) {
    offset = 0;
    list.replaceChildren();
  }
  const teams = await listTeams({
    regionId: Number(field('region').value) || null,
    modality: field('modality').value || null,
    search: field('search').value.trim(),
    limit: PAGE_SIZE,
    offset,
  });
  list.append(...teams.map(card));
  if (reset && teams.length === 0) list.append(h('li', { class: 'muted' }, 'Nenhum time encontrado. Que tal criar o seu?'));
  offset += teams.length;
  moreButton.hidden = teams.length < PAGE_SIZE;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  load({ reset: true }).catch((err) => notifyError(err, 'teams-filter'));
});
moreButton.addEventListener('click', () => load().catch((err) => notifyError(err, 'teams-more')));
await load({ reset: true });
```

- [ ] **Step 5: Criar `app/time-novo.html`**

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Criar time · VarzeaPro</title>
  <meta name="description" content="VarzeaPro: sua carta de jogador, seu time e a várzea de Guarulhos num só lugar.">
  <meta name="theme-color" content="#0B0F1A">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <link rel="stylesheet" href="/assets/css/card.css">
  <script type="module" src="/assets/js/pages/time-novo.js"></script>
</head>
<body>
  <main class="container page">
    <h1>Criar time</h1>
    <div id="content" class="editor">
      <div class="stack">
        <div id="crest-preview" class="team-hero"></div>
        <section class="panel stack">
          <h2>Escudo</h2>
          <div id="crest-slot"></div>
        </section>
      </div>
      <form id="team-form" class="stack" novalidate></form>
    </div>
  </main>
</body>
</html>
```

- [ ] **Step 6: Criar `assets/js/pages/time-novo.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getRegions, getMyMembership, createTeam, uploadTeamCrest } from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { renderTeamCrest } from '../components/team-crest.js';
import { teamFieldset, readTeam } from '../components/team-form.js';
import { createCrestPicker } from '../components/crest-upload.js';
import { notifyError } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { validateTeam, isEmpty } from '../lib/validate.js';
import { teamHref } from '../lib/url.js';

boot();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions, membership] = await Promise.all([getMyRoles(), getRegions(), getMyMembership()]);
renderNavbar({ profile, roles });

const content = document.querySelector('#content');

if (membership?.role === 'captain') {
  content.replaceChildren(h('div', { class: 'panel stack' },
    h('p', {}, `Você já é capitão do ${membership.team.name}. Para criar outro time, transfira a capitania ou dissolva o time atual.`),
    h('a', { class: 'btn btn--secondary', href: teamHref(membership.team.slug) }, 'Ir para o meu time')));
} else {
  const form = document.querySelector('#team-form');
  const preview = document.querySelector('#crest-preview');
  let crestBlob = null;
  let crestUrl = null;

  function refresh() {
    const values = readTeam(form);
    preview.replaceChildren(
      renderTeamCrest({ ...values, name: values.name || 'seu time', crest_url: crestUrl }, { size: 'lg' }),
      h('strong', {}, values.name || 'Nome do time'));
  }

  form.append(
    teamFieldset(null, regions),
    membership ? h('p', { class: 'field-hint' }, `Ao criar o time, você sai do ${membership.team.name}.`) : null,
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Criar time'));

  document.querySelector('#crest-slot').append(createCrestPicker({
    onReady: (blob) => {
      crestBlob = blob;
      if (crestUrl) URL.revokeObjectURL(crestUrl);
      crestUrl = URL.createObjectURL(blob);
      refresh();
    },
    onClear: () => {
      crestBlob = null;
      if (crestUrl) URL.revokeObjectURL(crestUrl);
      crestUrl = null;
      refresh();
    },
  }));

  form.addEventListener('input', refresh);
  refresh();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const values = readTeam(form);
    const errors = validateTeam(values);
    if (!isEmpty(errors)) return showFieldErrors(form, errors);

    await withBusy(form, async () => {
      const team = await createTeam(values);
      if (crestBlob) {
        try {
          await uploadTeamCrest(team.id, crestBlob);
        } catch (err) {
          notifyError(err, 'crest-upload');
        }
      }
      window.location.replace(`${teamHref(team.slug)}&novo=1`);
    }, 'team-create');
  });
}
```

- [ ] **Step 7: Verificar no navegador**

Com `npm run dev`, logado:
1. `/app/times.html` lista times (vazia no começo) e os filtros funcionam.
2. "Criar time": o preview do escudo muda ao digitar sigla e cores; enviar sigla `ab` mostra erro no campo.
3. Criar "Teste Várzea" com sigla `TVZ` e uma imagem: leva a `/app/time.html?t=teste-varzea&novo=1` (a página do time chega na Tarefa 9; um 404 aqui é esperado).
4. Voltar a `/app/times.html`: o card mostra "Seu time" e o botão "Criar time" sumiu, com o aviso "Você é capitão do Teste Várzea".
5. Com outra conta, "Pedir para entrar" vira "Pedido enviado · cancelar" e o cancelamento volta ao estado inicial.

- [ ] **Step 8: Commit**

```bash
git add assets/js/components/team-form.js assets/js/components/crest-upload.js app/times.html assets/js/pages/times.js app/time-novo.html assets/js/pages/time-novo.js
git commit -m "feat: add team list with filters and team creation with crest" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Página do time com aba de gestão

**Files:**
- Create: `app/time.html`
- Create: `assets/js/pages/time.js`
- Modify: `vercel.json` (rewrite `/time/:slug`)

**Interfaces:**
- Consumes: quase todo `core/api.js` de times (Tarefa 6), `renderPlayerCard(profile, { size, flippable, team })` (o parâmetro `team` chega na Tarefa 11; até lá é ignorado), `renderTeamCrest`, `teamFieldset`, `readTeam`, `createCrestPicker`, `confirmDialog`.
- Produces: rota `/time/{slug}` e `/app/time.html?t={slug}`; âncora `#gestao` abre a aba de gestão; `?novo=1` e `?entrou=1` mostram toast de boas-vindas.

- [ ] **Step 1: Criar `app/time.html`**

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Time · VarzeaPro</title>
  <meta name="description" content="VarzeaPro: sua carta de jogador, seu time e a várzea de Guarulhos num só lugar.">
  <meta name="theme-color" content="#0B0F1A">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <link rel="stylesheet" href="/assets/css/card.css">
  <script type="module" src="/assets/js/pages/time.js"></script>
</head>
<body>
  <main class="container page">
    <div id="team" class="stack"></div>
  </main>
</body>
</html>
```

- [ ] **Step 2: Criar `assets/js/pages/time.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import {
  getMyRoles, getRegions, getTeamBySlug, getTeamMembers, getTeamRequests, getTeamInvites, getMyPendingRequest,
  includePlayer, respondInclusion, releaseReservation, removePlayer, leaveTeam, setVice, transferCaptaincy,
  requestJoin, cancelRequest, answerRequest, createInvite, revokeInvite, updateTeam, uploadTeamCrest, clearTeamCrest,
  dissolveTeam,
} from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { renderPlayerCard } from '../components/player-card.js';
import { renderTeamCrest } from '../components/team-crest.js';
import { teamFieldset, readTeam } from '../components/team-form.js';
import { createCrestPicker } from '../components/crest-upload.js';
import { confirmRefusal } from '../components/notification-bell.js';
import { confirmDialog } from '../components/modal.js';
import { showToast, notifyError } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { MODALITIES, ROLE_LABELS } from '../lib/team.js';
import { teamSlugFromLocation, teamShareUrl, inviteUrl } from '../lib/url.js';
import { formatDeadline, isOpen } from '../lib/format.js';
import { validateTeam, validateUsername, normalizeUsername, isEmpty } from '../lib/validate.js';

boot();

const { profile: me } = await requireAuth();
await requireOnboarding(me);
const [roles, regions] = await Promise.all([getMyRoles(), getRegions()]);
renderNavbar({ profile: me, roles });

const root = document.querySelector('#team');
const slug = teamSlugFromLocation(window.location.pathname, window.location.search);
let team = slug ? await getTeamBySlug(slug) : null;

const regionName = (id) => {
  const region = regions.find((r) => r.id === id);
  return region ? `${region.name}/${region.state}` : '';
};

const copy = (text) => navigator.clipboard.writeText(text)
  .then(() => showToast('Link copiado!', 'success'))
  .catch((err) => notifyError(err, 'clipboard'));

function button(label, variant, onClick) {
  const el = h('button', { class: `btn ${variant} btn--sm`, type: 'button' }, label);
  el.addEventListener('click', async () => {
    el.disabled = true;
    try {
      await onClick();
    } finally {
      el.disabled = false;
    }
  });
  return el;
}

// Roda a ação, mostra o resultado e redesenha a página com dados novos.
async function act(fn, success, context) {
  try {
    await fn();
    if (success) showToast(success, 'success');
    await reload();
  } catch (err) {
    notifyError(err, context);
  }
}

async function confirmAndAct(dialog, fn, success, context) {
  if (await confirmDialog(dialog)) await act(fn, success, context);
}

async function reload() {
  team = await getTeamBySlug(slug);
  if (!team) {
    window.location.replace('/app/times.html');
    return;
  }
  await render();
}

function playerLabel(p) {
  return h('a', { class: 'mini-team', href: `/app/jogador.html?u=${encodeURIComponent(p.username)}` },
    `${p.nickname} · @${p.username} · ${p.position ?? '—'} ${p.overall}`);
}

function heroSection(active, mine, modality) {
  const facts = [
    team.tag, modality?.label, regionName(team.region_id), team.neighborhood,
    team.founded_year ? `desde ${team.founded_year}` : null,
  ].filter(Boolean).join(' · ');
  return h('section', { class: 'panel stack' },
    h('div', { class: 'team-hero' },
      renderTeamCrest(team, { size: 'lg' }),
      h('div', { class: 'stack' },
        h('h1', {}, team.name),
        h('p', { class: 'muted' }, facts),
        h('p', {}, `Elenco: ${active.length} de ${modality?.max ?? '?'} · mínimo para jogo: ${modality?.min ?? '?'}`),
        mine ? h('span', { class: 'badge badge--neon' }, ROLE_LABELS[mine.role]) : null)),
    button('Copiar link do time', 'btn--secondary', () => copy(teamShareUrl(window.location.origin, team.slug))));
}

async function viewerSection(mine) {
  if (mine && isOpen(mine.refuse_until)) {
    return h('section', { class: 'panel stack pending-banner' },
      h('h2', {}, 'Você foi incluído neste time'),
      h('p', { class: 'muted' },
        `Se não quiser ficar, recuse até ${formatDeadline(mine.refuse_until)}. Se você tinha vaga guardada no time anterior, volta para ele.`),
      h('div', { class: 'manage-row__actions' },
        button('Aceitar', 'btn--primary', () => act(() => respondInclusion(team.id, true), 'Bem-vindo ao time!', 'accept')),
        button('Recusar', 'btn--ghost', async () => {
          if (await confirmRefusal(team.name)) await act(() => respondInclusion(team.id, false), 'Inclusão recusada.', 'refuse');
        })));
  }
  if (mine) {
    if (mine.role === 'captain') return null;
    return h('section', { class: 'panel' },
      button('Sair do time', 'btn--ghost', () => confirmAndAct(
        { title: 'Sair do time', message: `Sair do ${team.name}? Para voltar, você vai precisar de um novo pedido ou convite.`, confirmLabel: 'Sair', danger: true },
        () => leaveTeam(team.id), 'Você saiu do time.', 'leave')));
  }
  const pending = await getMyPendingRequest(team.id);
  if (pending) {
    return h('section', { class: 'panel stack' },
      h('p', {}, 'Seu pedido para entrar está esperando a resposta do capitão.'),
      button('Cancelar pedido', 'btn--ghost', () => act(() => cancelRequest(pending.id), 'Pedido cancelado.', 'cancel-request')));
  }
  return h('section', { class: 'panel stack' },
    h('p', { class: 'muted' }, 'Quer jogar aqui? O capitão ou um vice aprova o pedido.'),
    button('Pedir para entrar', 'btn--primary', () => act(() => requestJoin(team.id), 'Pedido enviado!', 'request-join')));
}

function memberCard(m) {
  return h('li', {},
    h('a', { href: `/app/jogador.html?u=${encodeURIComponent(m.profile.username)}`, 'aria-label': `Ver a carta de ${m.profile.nickname}` },
      renderPlayerCard(m.profile, { size: 'sm', flippable: false, team })),
    isOpen(m.refuse_until) ? h('span', { class: 'badge badge--gold' }, 'pendente') : null);
}

function rosterSection(active, modality) {
  const byRole = (role) => active.filter((m) => m.role === role);
  const group = (title, list) => (list.length
    ? h('div', { class: 'stack' }, h('h3', {}, title), h('ul', { class: 'roster' }, list.map(memberCard)))
    : null);
  const missing = (modality?.min ?? 0) - active.length;
  return h('section', { class: 'panel stack' },
    h('h2', {}, 'Elenco'),
    group('Capitão', byRole('captain')),
    group(byRole('vice').length > 1 ? 'Vices' : 'Vice', byRole('vice')),
    group('Jogadores', byRole('player')),
    missing > 0 ? h('p', { class: 'field-hint' }, `Faltam ${missing} jogadores para o mínimo do ${modality.label.toLowerCase()}.`) : null);
}

function includePanel() {
  const form = h('form', { class: 'stack', novalidate: true },
    h('div', { class: 'field' },
      h('label', { for: 'f-include' }, 'Nome de usuário'),
      h('div', { class: 'input-prefix' },
        h('span', {}, '@'),
        h('input', { id: 'f-include', name: 'username', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '21' })),
      h('small', { class: 'field-hint' },
        'Entra na hora. O jogador tem 48 horas para recusar; se ele tinha time, a vaga dele lá fica guardada nesse prazo.'),
      h('small', { class: 'field-error', 'data-error-for': 'username' })),
    h('button', { class: 'btn btn--primary', type: 'submit' }, 'Incluir'));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const username = normalizeUsername(form.elements.namedItem('username').value);
    const error = validateUsername(username);
    if (error) return showFieldErrors(form, { username: error });
    await withBusy(form, async () => {
      await includePlayer(team.id, username);
      showToast(`@${username} incluído no time.`, 'success');
      await reload();
    }, 'include');
  });
  return h('div', { class: 'panel stack' }, h('h2', {}, 'Incluir jogador'), form);
}

function invitesPanel(invites) {
  const rows = invites.map((inv) => {
    const url = inviteUrl(window.location.origin, inv.code);
    const message = `Entra no ${team.name} no VarzeaPro: ${url}`;
    return h('li', { class: 'manage-row' },
      h('div', {},
        h('span', { class: 'invite-code' }, inv.code),
        h('small', { class: 'field-hint' },
          `Vale até ${formatDeadline(inv.expires_at)} · ${inv.uses} ${inv.uses === 1 ? 'entrada' : 'entradas'}`)),
      h('div', { class: 'manage-row__actions' },
        button('Copiar link', 'btn--secondary', () => copy(url)),
        h('a', {
          class: 'btn btn--secondary btn--sm', href: `https://wa.me/?text=${encodeURIComponent(message)}`,
          target: '_blank', rel: 'noopener',
        }, 'WhatsApp'),
        button('Revogar', 'btn--ghost', () => confirmAndAct(
          { title: 'Revogar convite', message: 'Quem tiver este link não vai mais conseguir entrar.', confirmLabel: 'Revogar', danger: true },
          () => revokeInvite(inv.code), 'Convite revogado.', 'revoke'))));
  });
  return h('div', { class: 'panel stack' },
    h('h2', {}, 'Links de convite'),
    h('p', { class: 'muted' }, 'Cole no grupo do WhatsApp. Quem abrir o link entra direto no time. Cada link vale 7 dias.'),
    rows.length ? h('ul', { class: 'manage-list' }, rows) : null,
    button('Gerar link de convite', 'btn--primary', () => act(() => createInvite(team.id), 'Link criado!', 'invite')));
}

function requestsPanel(requests) {
  const rows = requests.filter((r) => r.requester).map((r) => h('li', { class: 'manage-row' },
    playerLabel(r.requester),
    h('div', { class: 'manage-row__actions' },
      button('Aprovar', 'btn--primary', () => act(() => answerRequest(r.id, true), `@${r.requester.username} entrou no time.`, 'approve')),
      button('Recusar', 'btn--ghost', () => act(() => answerRequest(r.id, false), 'Pedido recusado.', 'reject')))));
  return h('div', { class: 'panel stack' },
    h('h2', {}, `Pedidos de entrada (${rows.length})`),
    rows.length ? h('ul', { class: 'manage-list' }, rows) : h('p', { class: 'muted' }, 'Nenhum pedido pendente.'));
}

function reservedPanel(reserved, isCaptain) {
  return h('div', { class: 'panel stack' },
    h('h2', {}, 'Vagas guardadas'),
    h('p', { class: 'muted' }, 'Jogadores incluídos em outro time. Se recusarem a inclusão no prazo, voltam para cá.'),
    h('ul', { class: 'manage-list' }, reserved.map((m) => h('li', { class: 'manage-row' },
      h('div', {}, playerLabel(m.profile), h('small', { class: 'field-hint' }, `Vaga guardada até ${formatDeadline(m.reserved_until)}`)),
      isCaptain ? button('Liberar vaga', 'btn--ghost', () => confirmAndAct(
        { title: 'Liberar vaga', message: `@${m.profile.username} não vai poder voltar se recusar a inclusão no outro time.`, confirmLabel: 'Liberar', danger: true },
        () => releaseReservation(team.id, m.profile.id), 'Vaga liberada.', 'release')) : null))));
}

function membersPanel(active, isCaptain) {
  const others = active.filter((m) => m.profile.id !== me.id && m.role !== 'captain');
  const rows = others.map((m) => {
    const name = `@${m.profile.username}`;
    const actions = [];
    if (isCaptain) {
      actions.push(m.role === 'vice'
        ? button('Tirar vice', 'btn--ghost', () => act(() => setVice(team.id, m.profile.id, false), `${name} voltou a jogador.`, 'unset-vice'))
        : button('Tornar vice', 'btn--secondary', () => act(() => setVice(team.id, m.profile.id, true), `${name} agora é vice.`, 'set-vice')));
      actions.push(button('Passar capitania', 'btn--ghost', () => confirmAndAct(
        { title: 'Passar capitania', message: `${name} vira capitão e você passa a jogador. Só o novo capitão pode desfazer.`, confirmLabel: 'Passar capitania', danger: true },
        () => transferCaptaincy(team.id, m.profile.id), 'Capitania transferida.', 'transfer')));
    }
    if (isCaptain || m.role === 'player') {
      actions.push(button('Remover', 'btn--ghost', () => confirmAndAct(
        { title: 'Remover jogador', message: `Remover ${name} do ${team.name}?`, confirmLabel: 'Remover', danger: true },
        () => removePlayer(team.id, m.profile.id), `${name} removido.`, 'remove')));
    }
    const role = isOpen(m.refuse_until)
      ? `${ROLE_LABELS[m.role]} · pode recusar até ${formatDeadline(m.refuse_until)}`
      : ROLE_LABELS[m.role];
    return h('li', { class: 'manage-row' },
      h('div', {}, playerLabel(m.profile), h('small', { class: 'field-hint' }, role)),
      h('div', { class: 'manage-row__actions' }, actions));
  });
  return h('div', { class: 'panel stack' },
    h('h2', {}, 'Elenco'),
    rows.length ? h('ul', { class: 'manage-list' }, rows) : h('p', { class: 'muted' }, 'Ninguém além de você ainda.'));
}

function editPanel() {
  const form = h('form', { class: 'stack', novalidate: true },
    teamFieldset(team, regions, { lockModality: true }),
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Salvar time'));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const values = readTeam(form);
    const errors = validateTeam(values);
    if (!isEmpty(errors)) return showFieldErrors(form, errors);
    await withBusy(form, async () => {
      await updateTeam(team.id, values);
      showToast('Time atualizado!', 'success');
      await reload();
    }, 'team-save');
  });
  const picker = createCrestPicker({
    hasCrest: Boolean(team.crest_url),
    onReady: async (blob) => {
      await uploadTeamCrest(team.id, blob);
      showToast('Escudo atualizado!', 'success');
      await reload();
    },
    onClear: async () => {
      await clearTeamCrest(team.id);
      showToast('Usando o escudo gerado.', 'success');
      await reload();
    },
  });
  return h('div', { class: 'panel stack' },
    h('h2', {}, 'Editar time'),
    h('div', { class: 'team-hero' }, renderTeamCrest(team, { size: 'md' }), picker),
    form);
}

function confirmTypedName(name) {
  return new Promise((resolve) => {
    const input = h('input', { id: 'f-confirm-name', autocomplete: 'off' });
    const ok = h('button', { class: 'btn btn--danger', value: 'ok', disabled: true }, 'Dissolver');
    input.addEventListener('input', () => { ok.disabled = input.value.trim() !== name; });
    const dialog = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog', class: 'stack' },
        h('h2', { class: 'dialog__title' }, 'Dissolver time'),
        h('div', { class: 'field' }, h('label', { for: 'f-confirm-name' }, `Digite ${name} para confirmar`), input),
        h('div', { class: 'dialog__actions' },
          h('button', { class: 'btn btn--ghost', value: 'cancel' }, 'Cancelar'),
          ok)));
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'ok' && input.value.trim() === name);
      dialog.remove();
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

function dangerPanel() {
  return h('div', { class: 'panel stack' },
    h('h2', {}, 'Dissolver time'),
    h('p', { class: 'muted' }, 'O time some da lista, o elenco é avisado e os convites param de funcionar. Não dá para desfazer.'),
    button('Dissolver time', 'btn--danger', async () => {
      if (!(await confirmTypedName(team.name))) return;
      try {
        await dissolveTeam(team.id);
        window.location.replace('/app/times.html?dissolvido=1');
      } catch (err) {
        notifyError(err, 'dissolve');
      }
    }));
}

async function manageSection({ active, reserved, isCaptain }) {
  const [requests, invites] = await Promise.all([getTeamRequests(team.id), getTeamInvites(team.id)]);
  return h('section', { class: 'stack' },
    includePanel(),
    invitesPanel(invites),
    requestsPanel(requests),
    reserved.length ? reservedPanel(reserved, isCaptain) : null,
    membersPanel(active, isCaptain),
    editPanel(),
    isCaptain ? dangerPanel() : null);
}

async function render() {
  const members = await getTeamMembers(team.id);
  const active = members.filter((m) => m.status === 'active' && m.profile);
  const reserved = members.filter((m) => m.status === 'reserved' && m.profile);
  const mine = active.find((m) => m.profile.id === me.id) ?? null;
  const isCaptain = mine?.role === 'captain';
  const isStaff = isCaptain || mine?.role === 'vice';
  const modality = MODALITIES[team.modality];
  document.title = `${team.name} · VarzeaPro`;

  const top = [heroSection(active, mine, modality), await viewerSection(mine)].filter(Boolean);
  const rosterPanel = rosterSection(active, modality);
  if (!isStaff) {
    root.replaceChildren(...top, rosterPanel);
    return;
  }

  const managePanel = await manageSection({ active, reserved, isCaptain });
  const tabs = [['elenco', 'Elenco', rosterPanel], ['gestao', 'Gestão', managePanel]];
  const tabButtons = tabs.map(([id, label, panel]) => {
    panel.id = `panel-${id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `tab-${id}`);
    const tab = h('button', { type: 'button', role: 'tab', id: `tab-${id}`, 'aria-controls': `panel-${id}` }, label);
    tab.addEventListener('click', () => select(id));
    return tab;
  });
  function select(id) {
    tabs.forEach(([tabId, , panel], i) => {
      const on = tabId === id;
      tabButtons[i].setAttribute('aria-selected', String(on));
      panel.hidden = !on;
    });
    history.replaceState(null, '', window.location.pathname + window.location.search + (id === 'gestao' ? '#gestao' : ''));
  }
  root.replaceChildren(...top, h('div', { class: 'tabs', role: 'tablist' }, tabButtons), rosterPanel, managePanel);
  select(window.location.hash === '#gestao' ? 'gestao' : 'elenco');
}

if (!team) {
  document.title = 'Time não encontrado · VarzeaPro';
  root.replaceChildren(h('div', { class: 'panel stack' },
    h('h1', {}, 'Time não encontrado'),
    h('p', { class: 'muted' }, 'O link pode estar errado ou o time foi dissolvido.'),
    h('a', { class: 'btn btn--secondary', href: '/app/times.html' }, 'Ver times')));
} else {
  await render();
  const params = new URLSearchParams(window.location.search);
  if (params.get('novo') === '1') showToast('Time criado! Agora chame a galera pelo link de convite.', 'success', 6000);
  if (params.get('entrou') === '1') showToast(`Bem-vindo ao ${team.name}!`, 'success', 6000);
  if (params.has('novo') || params.has('entrou')) {
    history.replaceState(null, '', `/app/time.html?t=${encodeURIComponent(team.slug)}${window.location.hash}`);
  }
}
```

Observação: nesta página, quando o usuário está em `/time/{slug}` (Vercel), `window.location.search` é vazio e o `replaceState` final troca para `/app/time.html?t=…`, que funciona igual.

- [ ] **Step 3: Acrescentar o rewrite em `vercel.json`**

Troque o bloco `"rewrites"` por:
```json
  "rewrites": [
    { "source": "/jogador/:username", "destination": "/app/jogador.html" },
    { "source": "/time/:slug", "destination": "/app/time.html" }
  ],
```
Confira que o JSON continua válido: `node -e "JSON.parse(require('fs').readFileSync('vercel.json','utf8'))"` não imprime nada.

- [ ] **Step 4: Verificar no navegador**

Com duas contas (A capitã do time da Tarefa 8, B sem time):
1. A abre `/app/time.html?t=teste-varzea`: vê escudo, dados, a aba Elenco com a própria carta e a aba Gestão.
2. A inclui `@B`: toast de sucesso; B aparece com o selo "pendente". B abre a página do time e vê a faixa "Você foi incluído" com Aceitar e Recusar.
3. B recusa: some do elenco. A inclui de novo e B aceita: o selo some.
4. A gera um link de convite: aparecem o código, "Copiar link", "WhatsApp" (abre `wa.me` em outra aba) e "Revogar".
5. A torna B vice; B (vice) vê a aba Gestão, mas sem "Tornar vice", "Passar capitania" nem "Dissolver".
6. A edita o nome do time; o slug da URL continua o mesmo. A troca o escudo e volta ao escudo gerado.
7. Uma conta C sem time pede para entrar: o pedido aparece em "Pedidos de entrada" para A, que aprova.
8. A passa a capitania para B e confirma: A vira jogador; B vê "Dissolver time".
9. `/app/time.html?t=nao-existe` mostra "Time não encontrado".

- [ ] **Step 5: Commit**

```bash
git add app/time.html assets/js/pages/time.js vercel.json
git commit -m "feat: add team page with roster, join flow and management tab" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Convite por link, página de notificações e volta do onboarding

**Files:**
- Create: `app/convite.html`, `assets/js/pages/convite.js`
- Create: `app/notificacoes.html`, `assets/js/pages/notificacoes.js`
- Modify: `assets/js/pages/onboarding.js` (aceita `?next=`)
- Modify: `vercel.json` (rewrite `/convite/:code`)

**Interfaces:**
- Consumes: `invitePreview`, `joinByInvite`, `getMyMembership`, `getNotifications`, `markNotificationsRead` (Tarefa 6); `renderNotificationItem`, `pendingInclusionTeamId` (Tarefa 7); `inviteCodeFromLocation`, `teamHref`, `safeNextPath` (Tarefa 2 e Fase 1).
- Produces: rotas `/convite/{codigo}` e `/app/convite.html?c={codigo}`; `/app/onboarding.html?next={caminho interno}`.

- [ ] **Step 1: Fazer o onboarding respeitar `?next=`**

Em `assets/js/pages/onboarding.js`, acrescente ao bloco de imports:
```js
import { safeNextPath } from '../lib/url.js';
```

Logo depois de `boot();`, acrescente:
```js
const nextPath = safeNextPath(new URLSearchParams(window.location.search).get('next'), null);
```

Troque:
```js
  window.location.replace('/app/painel.html');
```
por:
```js
  window.location.replace(nextPath ?? '/app/painel.html');
```

E troque:
```js
      window.location.replace('/app/painel.html?bemvindo=1');
```
por:
```js
      window.location.replace(nextPath ?? '/app/painel.html?bemvindo=1');
```

- [ ] **Step 2: Criar `app/convite.html`**

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Convite · VarzeaPro</title>
  <meta name="description" content="VarzeaPro: sua carta de jogador, seu time e a várzea de Guarulhos num só lugar.">
  <meta name="theme-color" content="#0B0F1A">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <script type="module" src="/assets/js/pages/convite.js"></script>
</head>
<body>
  <main class="container container--narrow page">
    <div id="invite" class="panel stack"></div>
  </main>
</body>
</html>
```

- [ ] **Step 3: Criar `assets/js/pages/convite.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, halt } from '../core/guard.js';
import { getMyRoles, getMyMembership, invitePreview, joinByInvite } from '../core/api.js';
import { translateError } from '../core/errors.js';
import { renderNavbar } from '../components/navbar.js';
import { renderTeamCrest } from '../components/team-crest.js';
import { notifyError } from '../components/toast.js';
import { MODALITIES } from '../lib/team.js';
import { inviteCodeFromLocation, teamHref } from '../lib/url.js';
import { formatDeadline } from '../lib/format.js';

boot();

const code = inviteCodeFromLocation(window.location.pathname, window.location.search);
const { profile } = await requireAuth();
if (!profile.onboarding_done) {
  const here = window.location.pathname + window.location.search;
  window.location.replace(`/app/onboarding.html?next=${encodeURIComponent(here)}`);
  await halt();
}
const [roles, membership] = await Promise.all([getMyRoles(), getMyMembership()]);
renderNavbar({ profile, roles });

const root = document.querySelector('#invite');

function problem(title, message) {
  root.replaceChildren(
    h('h1', {}, title),
    h('p', { class: 'muted' }, message),
    h('a', { class: 'btn btn--secondary btn--block', href: '/app/times.html' }, 'Ver times'));
}

async function main() {
  if (!code) return problem('Convite inválido', 'Confira o link que você recebeu.');
  let team;
  try {
    team = await invitePreview(code);
  } catch (err) {
    return problem('Não deu para abrir o convite', translateError(err));
  }
  if (!team) return problem('Convite não encontrado', 'Peça um link novo ao capitão.');

  document.title = `Convite: ${team.name} · VarzeaPro`;
  const modality = MODALITIES[team.modality];
  const already = membership?.team?.id === team.team_id;
  const blockedCaptain = membership?.role === 'captain' && !already;
  const full = team.roster_count >= team.roster_max;

  let note = null;
  if (blockedCaptain) {
    note = `Você é capitão do ${membership.team.name}. Transfira a capitania ou dissolva o time antes de entrar em outro.`;
  } else if (membership && !already) {
    note = `Ao entrar, você sai do ${membership.team.name}.`;
  } else if (full) {
    note = 'O elenco está cheio.';
  }

  const join = h('button', { class: 'btn btn--primary btn--block', type: 'button', disabled: blockedCaptain || full }, 'Entrar no time');
  join.addEventListener('click', async () => {
    join.disabled = true;
    try {
      const slug = await joinByInvite(code);
      window.location.replace(`${teamHref(slug)}&entrou=1`);
    } catch (err) {
      notifyError(err, 'join-invite');
      join.disabled = false;
    }
  });

  root.replaceChildren(
    h('div', { class: 'team-hero' },
      renderTeamCrest({ ...team, id: team.team_id }, { size: 'md' }),
      h('div', {},
        h('p', { class: 'muted' }, 'Você foi convidado para o'),
        h('h1', {}, team.name))),
    h('p', {}, `${modality?.label ?? ''} · elenco ${team.roster_count}/${team.roster_max} · convite válido até ${formatDeadline(team.expires_at)}`),
    note ? h('p', { class: 'field-hint' }, note) : null,
    already
      ? h('a', { class: 'btn btn--secondary btn--block', href: teamHref(team.slug) }, 'Você já está neste time. Ver o time')
      : join);
}

await main();
```

- [ ] **Step 4: Criar `app/notificacoes.html`**

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Avisos · VarzeaPro</title>
  <meta name="description" content="VarzeaPro: sua carta de jogador, seu time e a várzea de Guarulhos num só lugar.">
  <meta name="theme-color" content="#0B0F1A">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <script type="module" src="/assets/js/pages/notificacoes.js"></script>
</head>
<body>
  <main class="container container--text page stack">
    <h1>Avisos</h1>
    <ul id="notif-list" class="notif-list" aria-live="polite"></ul>
    <button id="more-btn" class="btn btn--ghost btn--block" type="button" hidden>Carregar mais</button>
  </main>
</body>
</html>
```

- [ ] **Step 5: Criar `assets/js/pages/notificacoes.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getNotifications, markNotificationsRead } from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { renderNotificationItem, pendingInclusionTeamId } from '../components/notification-bell.js';
import { notifyError } from '../components/toast.js';

boot();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const roles = await getMyRoles();
renderNavbar({ profile, roles });

const PAGE_SIZE = 20;
const list = document.querySelector('#notif-list');
const moreButton = document.querySelector('#more-btn');
const pendingTeamId = await pendingInclusionTeamId();
let offset = 0;

async function load() {
  const items = await getNotifications({ limit: PAGE_SIZE, offset });
  list.append(...items.map((n) => renderNotificationItem(n, { pendingTeamId, onChange: () => window.location.reload() })));
  if (offset === 0 && items.length === 0) list.append(h('li', { class: 'muted' }, 'Nenhum aviso ainda.'));
  offset += items.length;
  moreButton.hidden = items.length < PAGE_SIZE;
}

moreButton.addEventListener('click', () => load().catch((err) => notifyError(err, 'notifications-more')));
await load();
// Os destaques de não lido ficam nesta visita; no banco, tudo passa a lido.
await markNotificationsRead().catch((err) => notifyError(err, 'notifications-read'));
```

- [ ] **Step 6: Acrescentar o rewrite em `vercel.json`**

Troque o bloco `"rewrites"` por:
```json
  "rewrites": [
    { "source": "/jogador/:username", "destination": "/app/jogador.html" },
    { "source": "/time/:slug", "destination": "/app/time.html" },
    { "source": "/convite/:code", "destination": "/app/convite.html" }
  ],
```
Confira que o JSON continua válido: `node -e "JSON.parse(require('fs').readFileSync('vercel.json','utf8'))"` não imprime nada.

- [ ] **Step 7: Verificar no navegador**

1. A (capitã) gera um link. Em janela anônima, abra `http://localhost:3000/app/convite.html?c={codigo}`: vai ao login; depois do login, volta ao convite.
2. Uma conta nova sem onboarding abre o convite: vai ao onboarding e, ao concluir, volta ao convite (não ao painel).
3. "Entrar no time" leva à página do time com o toast "Bem-vindo ao …".
4. Abrir o convite de novo mostra "Você já está neste time".
5. Código errado (`?c=ABCDEFGHJK`) mostra "Convite não encontrado". Após "Revogar", o mesmo link mostra "Este convite foi cancelado pelo time."
6. `/app/notificacoes.html` lista os avisos com tempo relativo; uma inclusão com prazo aberto mostra Aceitar e Recusar. O sino zera o contador depois de abrir.

- [ ] **Step 8: Commit**

```bash
git add app/convite.html assets/js/pages/convite.js app/notificacoes.html assets/js/pages/notificacoes.js assets/js/pages/onboarding.js vercel.json
git commit -m "feat: add invite link page, notifications page and onboarding return path" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Meu time no painel, escudo na carta, opt-out de e-mail e rótulos do master

**Files:**
- Modify: `assets/js/components/player-card.js`
- Modify: `assets/css/card.css` (regra nova no fim)
- Modify: `app/painel.html`, `assets/js/pages/painel.js`
- Modify: `assets/js/pages/jogador.js`
- Modify: `app/perfil.html`, `assets/js/pages/perfil.js`
- Modify: `assets/js/pages/master.js`

**Interfaces:**
- Consumes: `getMyMembership`, `getMembershipOf`, `updateMyProfile` (com `email_notifications`) da Tarefa 6; `renderTeamCrest` (Tarefa 7); `ROLE_LABELS`, `teamHref`, `formatDeadline`, `isOpen`.
- Produces: `renderPlayerCard(profile, { flippable, size, team })` mostra o escudo de `team` (ou nada, se `team` faltar).

- [ ] **Step 1: Escudo na carta**

Em `assets/js/components/player-card.js`, acrescente o import:
```js
import { renderTeamCrest } from './team-crest.js';
```

Troque a assinatura:
```js
export function renderPlayerCard(profile, { flippable = true, size = 'md' } = {}) {
```
por:
```js
export function renderPlayerCard(profile, { flippable = true, size = 'md', team = null } = {}) {
```

E troque o bloco do rating:
```js
      h('div', { class: 'pcard__rating' },
        h('span', { class: 'pcard__overall' }, String(overall)),
        h('span', { class: 'pcard__pos' }, profile.position ?? '—')),
```
por:
```js
      h('div', { class: 'pcard__rating' },
        h('span', { class: 'pcard__overall' }, String(overall)),
        h('span', { class: 'pcard__pos' }, profile.position ?? '—'),
        team ? renderTeamCrest(team, { size: 'xs' }) : null),
```

No fim de `assets/css/card.css`:
```css
.pcard__rating .team-crest { width: calc(var(--card-w) * .13); height: calc(var(--card-w) * .13); margin-top: calc(var(--card-w) * .03); }
```

- [ ] **Step 2: Bloco "Meu time" no painel**

Em `app/painel.html`, dentro da segunda `<section class="stack">`, antes do painel "Seu nível", acrescente:
```html
        <div id="my-team" class="panel stack"></div>
```

Em `assets/js/pages/painel.js`:

Troque o import de `api.js`:
```js
import { getMyRoles } from '../core/api.js';
```
por:
```js
import { getMyRoles, getMyMembership } from '../core/api.js';
```

Acrescente aos imports:
```js
import { renderTeamCrest } from '../components/team-crest.js';
import { ROLE_LABELS } from '../lib/team.js';
import { teamHref } from '../lib/url.js';
import { formatDeadline, isOpen } from '../lib/format.js';
```

Troque:
```js
const roles = await getMyRoles();
```
por:
```js
const [roles, membership] = await Promise.all([getMyRoles(), getMyMembership()]);
```

Troque:
```js
document.querySelector('#my-card').append(renderPlayerCard(profile, { size: 'lg' }));
```
por:
```js
document.querySelector('#my-card').append(renderPlayerCard(profile, { size: 'lg', team: membership?.team }));

const myTeam = document.querySelector('#my-team');
if (membership?.team) {
  const { team } = membership;
  myTeam.append(
    h('h2', {}, 'Meu time'),
    h('a', { class: 'mini-team', href: teamHref(team.slug) }, renderTeamCrest(team, { size: 'sm' }), team.name),
    h('p', { class: 'muted' }, ROLE_LABELS[membership.role]),
    isOpen(membership.refuse_until)
      ? h('p', { class: 'field-hint' }, `Você foi incluído e pode recusar até ${formatDeadline(membership.refuse_until)}. `,
        h('a', { href: teamHref(team.slug) }, 'Responder'))
      : null);
  if (isOpen(membership.refuse_until)) myTeam.classList.add('pending-banner');
} else {
  myTeam.append(
    h('h2', {}, 'Meu time'),
    h('p', { class: 'muted' }, 'Você ainda não tem time.'),
    h('div', { class: 'manage-row__actions' },
      h('a', { class: 'btn btn--primary btn--sm', href: '/app/times.html' }, 'Procurar times'),
      h('a', { class: 'btn btn--secondary btn--sm', href: '/app/time-novo.html' }, 'Criar time')));
}
```

Troque o atalho:
```js
  shortcut('#', 'Times', '', true),
```
por:
```js
  shortcut('/app/times.html', 'Times', 'Encontre ou crie seu time'),
```

- [ ] **Step 3: Time na página pública do jogador**

Em `assets/js/pages/jogador.js`:

Troque:
```js
import { getMyRoles, getRegions, getProfileByUsername } from '../core/api.js';
```
por:
```js
import { getMyRoles, getRegions, getProfileByUsername, getMembershipOf } from '../core/api.js';
import { renderTeamCrest } from '../components/team-crest.js';
import { teamHref } from '../lib/url.js';
```

Logo depois de `const player = username ? await getProfileByUsername(username) : null;`, acrescente:
```js
const membership = player ? await getMembershipOf(player.id) : null;
```

Troque:
```js
    h('div', { class: 'editor__preview' }, renderPlayerCard(player, { size: 'lg' })),
```
por:
```js
    h('div', { class: 'editor__preview' }, renderPlayerCard(player, { size: 'lg', team: membership?.team })),
```

E, logo depois de `h('p', { class: 'muted' }, \`@${player.username}\`),`, acrescente:
```js
      membership?.team
        ? h('a', { class: 'mini-team', href: teamHref(membership.team.slug) },
          renderTeamCrest(membership.team, { size: 'xs' }), membership.team.name)
        : null,
```

- [ ] **Step 4: Opt-out de e-mail no perfil**

Em `app/perfil.html`, depois da `<section ... aria-labelledby="security-title">` inteira, acrescente:
```html
        <section class="panel stack" aria-labelledby="notif-title">
          <h2 id="notif-title">Notificações</h2>
          <div class="field field--check">
            <label for="f-email-notif">
              <input id="f-email-notif" type="checkbox">
              Receber e-mails de avisos importantes: inclusão em time, pedidos de entrada e capitania.
            </label>
          </div>
          <p class="field-hint">Os outros avisos aparecem só no sino do app.</p>
        </section>
```

Em `assets/js/pages/perfil.js`, acrescente ao import de `api.js` a função `getMyMembership`:
```js
import { getMyRoles, getRegions, updateMyProfile, uploadMyAvatar, isUsernameAvailable, getMyMembership } from '../core/api.js';
```

Troque:
```js
const [roles, regions] = await Promise.all([getMyRoles(), getRegions()]);
```
por:
```js
const [roles, regions, membership] = await Promise.all([getMyRoles(), getRegions(), getMyMembership()]);
```

Troque:
```js
const refresh = () => preview.replaceChildren(renderPlayerCard(draft(), { size: 'lg' }));
```
por:
```js
const refresh = () => preview.replaceChildren(renderPlayerCard(draft(), { size: 'lg', team: membership?.team }));
```

No fim do arquivo:
```js
const emailToggle = document.querySelector('#f-email-notif');
emailToggle.checked = profile.email_notifications !== false;
emailToggle.addEventListener('change', async () => {
  emailToggle.disabled = true;
  try {
    profile = await updateMyProfile({ email_notifications: emailToggle.checked });
    showToast(emailToggle.checked ? 'E-mails de aviso ligados.' : 'E-mails de aviso desligados.', 'success');
  } catch (err) {
    emailToggle.checked = !emailToggle.checked;
    notifyError(err, 'email-notifications');
  } finally {
    emailToggle.disabled = false;
  }
});
```
E troque `import { showToast } from '../components/toast.js';` por `import { showToast, notifyError } from '../components/toast.js';`.

- [ ] **Step 5: Rótulos das ações de time no master**

Em `assets/js/pages/master.js`, troque o objeto `ACTION_LABELS` por:
```js
const ACTION_LABELS = {
  grant_role: 'concedeu papel', revoke_role: 'removeu papel', ban: 'baniu', unban: 'reativou',
  team_create: 'criou o time', team_update: 'editou o time', team_crest: 'trocou o escudo do',
  team_dissolve: 'dissolveu o time', team_include: 'incluiu jogador no', team_inclusion_accept: 'aceitou entrar no',
  team_inclusion_refuse: 'recusou entrar no', team_release_reservation: 'liberou vaga no', team_remove: 'removeu jogador do',
  team_leave: 'saiu do', team_set_vice: 'mudou vice no', team_transfer_captaincy: 'passou a capitania do',
  team_request: 'pediu para entrar no', team_request_answer: 'respondeu pedido no', team_request_cancel: 'cancelou pedido no',
  team_invite_create: 'criou convite do', team_invite_revoke: 'revogou convite do', team_join_invite: 'entrou por convite no',
};
```

Em `loadAudit`, troque:
```js
    const targetName = target?.username ? `@${target.username}` : entry.target_id?.slice(0, 8);
```
por:
```js
    const player = entry.payload?.player ? ` (@${entry.payload.player})` : '';
    const targetName = entry.payload?.team_name
      ? `${entry.payload.team_name}${player}`
      : (target?.username ? `@${target.username}` : entry.target_id?.slice(0, 8));
```

- [ ] **Step 6: Rodar testes e verificar no navegador**

Run: `npm test`
Expected: PASS em todos.

No navegador:
1. Painel de quem tem time: bloco "Meu time" com escudo e papel; a carta mostra o escudo pequeno abaixo da posição. Quem não tem time vê "Procurar times" e "Criar time". O atalho "Times" está ativo.
2. Durante o prazo de recusa, o bloco fica com borda dourada e o link "Responder".
3. `/app/jogador.html?u={username}` mostra o escudo na carta e o link para o time.
4. Perfil → Notificações: desmarcar mostra "E-mails de aviso desligados." e o estado persiste ao recarregar.
5. Master → "Últimas ações" mostra frases como "@ana incluiu jogador no Teste Várzea (@beto)".

- [ ] **Step 7: Commit**

```bash
git add assets/js/components/player-card.js assets/css/card.css app/painel.html assets/js/pages/painel.js assets/js/pages/jogador.js app/perfil.html assets/js/pages/perfil.js assets/js/pages/master.js
git commit -m "feat: show team on dashboard and cards, add email opt-out and team audit labels" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
