# Parte 6: Páginas logadas (Tarefas 13 a 16)

As páginas de `app/` usam o modelo de `<head>` da Parte 5, indicado por `[HEAD: TITULO / PAGINA]`. A navbar é inserida por `renderNavbar`. Pré-requisito: `config.js` preenchido e migrações aplicadas.

---

### Task 13: Onboarding em três passos

**Files:**
- Create: `app/onboarding.html`, `assets/js/pages/onboarding.js`

**Interfaces:**
- Consumes: `boot`, `requireAuth`, `halt`, `getRegions`, `updateMyProfile`, `uploadMyAvatar`, `acceptTerms`, `completeOnboarding`, `isUsernameAvailable`, `basicsFieldset`, `readBasics`, `attributesFieldset`, `readAttributes`, `termsField`, `createAvatarUpload`, `renderPlayerCard`, `h`, `showToast`, `clearFieldErrors`, `showFieldErrors`, `withBusy`, `validateBasics`, `validatePositionFoot`, `validateAttributes`, `isEmpty`, `attrsFromProfile`

- [ ] **Step 1: `app/onboarding.html`**

```html
<!-- [HEAD: Criar minha carta / onboarding] -->
<body>
  <main class="container page">
    <div class="stack onboarding-shell">
      <h1>Criar minha carta</h1>
      <p id="step-label" class="muted">Passo 1 de 3</p>
      <div class="steps" aria-hidden="true">
        <span class="steps__dot is-active"></span><span class="steps__dot"></span><span class="steps__dot"></span>
      </div>
      <div id="onboarding" class="panel"></div>
    </div>
  </main>
</body>
</html>
```

- [ ] **Step 2: `assets/js/pages/onboarding.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, halt } from '../core/guard.js';
import {
  getRegions, updateMyProfile, uploadMyAvatar, acceptTerms, completeOnboarding, isUsernameAvailable,
} from '../core/api.js';
import {
  basicsFieldset, readBasics, attributesFieldset, readAttributes, termsField,
} from '../components/profile-fields.js';
import { createAvatarUpload } from '../components/avatar-upload.js';
import { renderPlayerCard } from '../components/player-card.js';
import { showToast } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { validateBasics, validatePositionFoot, validateAttributes, isEmpty } from '../lib/validate.js';
import { attrsFromProfile } from '../lib/overall.js';

boot();

let { profile } = await requireAuth();
if (profile.onboarding_done) {
  window.location.replace('/app/painel.html');
  await halt();
}

const regions = await getRegions();
const root = document.querySelector('#onboarding');
const stepLabel = document.querySelector('#step-label');
const dots = document.querySelectorAll('.steps__dot');

const steps = [stepBasics, stepPhoto, stepAttributes];

function go(index) {
  stepLabel.textContent = `Passo ${index + 1} de 3`;
  dots.forEach((dot, i) => dot.classList.toggle('is-active', i <= index));
  root.replaceChildren(steps[index]());
  window.scrollTo({ top: 0 });
}

const backButton = (index) => h('button', { class: 'btn btn--ghost btn--block', type: 'button', onclick: () => go(index) }, 'Voltar');

function stepBasics() {
  const needsTerms = !profile.accepted_terms_at;
  const form = h('form', { class: 'stack', novalidate: true },
    basicsFieldset(profile, regions),
    needsTerms ? termsField() : null,
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Continuar'));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const values = readBasics(form);
    const errors = validateBasics(values);
    if (needsTerms && !form.terms.checked) errors.terms = 'Você precisa aceitar os termos para continuar.';
    if (!isEmpty(errors)) return showFieldErrors(form, errors);

    await withBusy(form, async () => {
      if (!(await isUsernameAvailable(values.username, profile.id))) {
        showFieldErrors(form, { username: 'Esse nome de usuário já está em uso.' });
        return;
      }
      if (needsTerms) await acceptTerms();
      profile = await updateMyProfile(values);
      go(1);
    }, 'onboarding-basics');
  });
  return form;
}

function stepPhoto() {
  const next = h('button', {
    class: 'btn btn--primary btn--block', type: 'button', disabled: !profile.avatar_url, onclick: () => go(2),
  }, 'Continuar');
  const upload = createAvatarUpload({
    currentUrl: profile.avatar_url,
    onProcessed: async (blob) => {
      profile = await uploadMyAvatar(blob);
      next.disabled = false;
      showToast('Foto salva!', 'success');
      return profile.avatar_url;
    },
  });
  return h('div', { class: 'stack' },
    h('h2', {}, 'Sua foto'),
    h('p', { class: 'muted' }, 'Use uma foto de rosto, bem iluminada. Ela aparece na sua carta e no seu perfil.'),
    upload.el,
    next,
    backButton(0));
}

function stepAttributes() {
  const preview = h('div', { class: 'editor__preview' });
  const form = h('form', { class: 'stack', novalidate: true });
  const refresh = () => {
    preview.replaceChildren(renderPlayerCard({ ...profile, ...readAttributes(form), overall: undefined }, { flippable: false }));
  };
  form.append(
    attributesFieldset(profile, refresh),
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Criar minha carta'),
    backButton(1));
  refresh();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const values = readAttributes(form);
    const errors = validatePositionFoot(values);
    const attrError = validateAttributes(values.position, attrsFromProfile(values));
    if (attrError) errors.attributes = attrError;
    if (!isEmpty(errors)) return showFieldErrors(form, errors);

    await withBusy(form, async () => {
      profile = await updateMyProfile(values);
      await completeOnboarding();
      window.location.replace('/app/painel.html?bemvindo=1');
    }, 'onboarding-attributes');
  });

  return h('div', { class: 'editor' }, preview, form);
}

go(0);
```

- [ ] **Step 3: Verificação**

Run: `node --check assets/js/pages/onboarding.js`
Expected: sem saída.

Com `npm run dev`, entre com a conta criada na Tarefa 12 e abra `/app/onboarding.html`:
1. Passo 1 vazio: erros em username, nome, apelido, data. Username `admin`: "reservado". Data futura: erro.
2. Passo 1 válido: avança; no Supabase (Table Editor → profiles) os campos aparecem.
3. Passo 2: "Continuar" desabilitado até enviar foto. Um PDF mostra "Escolha um arquivo de imagem". Uma foto de celular (vertical, 4 MB) vira quadrado e aparece; em Storage → avatars existe `{id}/avatar.webp` com menos de 2 MB.
4. Passo 3: arrastar atributos atualiza a carta ao vivo e o resumo "Soma X/360 · Overall Y/65"; acima do teto fica vermelho e o envio mostra erro.
5. Envio válido redireciona para `/app/painel.html?bemvindo=1` (painel chega na Tarefa 14).
6. Reabrir `/app/onboarding.html` depois de concluído redireciona para o painel.
7. Conta Google sem aceite: o passo 1 mostra a caixa de termos.

- [ ] **Step 4: Commit**

```bash
git add app/onboarding.html assets/js/pages/onboarding.js
git commit -m "feat: add three-step onboarding with live card preview" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: Painel e edição de perfil

**Files:**
- Create: `app/painel.html`, `app/perfil.html`, `assets/js/pages/painel.js`, `assets/js/pages/perfil.js`

**Interfaces:**
- Consumes: `boot`, `requireAuth`, `requireOnboarding`, `getMyRoles`, `getRegions`, `updateMyProfile`, `uploadMyAvatar`, `isUsernameAvailable`, `renderNavbar`, `renderPlayerCard`, `createAvatarUpload`, `basicsFieldset`, `readBasics`, `attributesFieldset`, `readAttributes`, `divisionForLevel`, `attrsFromProfile`, `showToast`, `withBusy`, `clearFieldErrors`, `showFieldErrors`, validações

- [ ] **Step 1: `app/painel.html`**

```html
<!-- [HEAD: Painel / painel] -->
<body>
  <main class="container page">
    <div class="grid-2">
      <section class="stack">
        <h1 id="hello">Painel</h1>
        <div id="my-card" class="editor__preview"></div>
      </section>
      <section class="stack">
        <div class="panel stack">
          <h2>Seu nível</h2>
          <p id="level-text" class="muted"></p>
          <div class="xp-bar" role="progressbar" aria-label="Progresso de XP" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div id="xp-fill" class="xp-bar__fill"></div>
          </div>
          <p class="field-hint">O XP chega com os jogos, na próxima fase do app.</p>
        </div>
        <div class="panel stack">
          <h2>Atalhos</h2>
          <nav id="shortcuts" class="shortcuts" aria-label="Atalhos"></nav>
        </div>
      </section>
    </div>
  </main>
</body>
</html>
```

- [ ] **Step 2: `assets/js/pages/painel.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles } from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { renderPlayerCard } from '../components/player-card.js';
import { showToast } from '../components/toast.js';
import { divisionForLevel } from '../lib/overall.js';

boot();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const roles = await getMyRoles();
renderNavbar({ profile, roles });

if (new URLSearchParams(window.location.search).get('bemvindo') === '1') {
  showToast('Sua carta está pronta! Bem-vindo à VarzeaPro.', 'success', 6000);
  history.replaceState(null, '', '/app/painel.html');
}

document.querySelector('#hello').textContent = `Fala, ${profile.nickname}!`;
document.querySelector('#my-card').append(renderPlayerCard(profile, { size: 'lg' }));

const division = divisionForLevel(profile.level);
document.querySelector('#level-text').textContent = `Nível ${profile.level} · ${division.label} · ${profile.xp} XP`;

const shortcut = (href, title, text, soon = false) => h('a', {
  class: `shortcut${soon ? ' is-soon' : ''}`, href: soon ? null : href, 'aria-disabled': soon ? 'true' : null,
}, h('strong', {}, title), h('span', {}, soon ? 'Em breve' : text));

const isMaster = roles.some((r) => r.role === 'master');
document.querySelector('#shortcuts').append(
  shortcut('/app/perfil.html', 'Editar perfil', 'Foto, dados e atributos'),
  shortcut(`/app/jogador.html?u=${encodeURIComponent(profile.username)}`, 'Minha carta', 'Perfil público'),
  shortcut('#', 'Times', '', true),
  shortcut('#', 'Quadras', '', true),
  shortcut('#', 'Ranking', '', true),
  isMaster ? shortcut('/app/master.html', 'Master', 'Usuários e moderação') : null);
```

- [ ] **Step 3: `app/perfil.html`**

```html
<!-- [HEAD: Meu perfil / perfil] -->
<body>
  <main class="container page">
    <h1>Meu perfil</h1>
    <div class="editor">
      <div id="preview" class="editor__preview"></div>
      <div class="stack">
        <section class="panel stack">
          <h2>Foto</h2>
          <div id="avatar-slot"></div>
        </section>
        <form id="profile-form" class="stack" novalidate></form>
      </div>
    </div>
  </main>
</body>
</html>
```

- [ ] **Step 4: `assets/js/pages/perfil.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getRegions, updateMyProfile, uploadMyAvatar, isUsernameAvailable } from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { renderPlayerCard } from '../components/player-card.js';
import { createAvatarUpload } from '../components/avatar-upload.js';
import { basicsFieldset, readBasics, attributesFieldset, readAttributes } from '../components/profile-fields.js';
import { showToast } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { validateBasics, validatePositionFoot, validateAttributes, isEmpty } from '../lib/validate.js';
import { attrsFromProfile } from '../lib/overall.js';

boot();

let { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions] = await Promise.all([getMyRoles(), getRegions()]);
renderNavbar({ profile, roles });

const preview = document.querySelector('#preview');
const form = document.querySelector('#profile-form');

const draft = () => ({ ...profile, ...readBasics(form), ...readAttributes(form), overall: undefined });
const refresh = () => preview.replaceChildren(renderPlayerCard(draft(), { size: 'lg' }));

const upload = createAvatarUpload({
  currentUrl: profile.avatar_url,
  onProcessed: async (blob) => {
    profile = await uploadMyAvatar(blob);
    refresh();
    showToast('Foto atualizada!', 'success');
    return profile.avatar_url;
  },
});
document.querySelector('#avatar-slot').append(upload.el);

form.append(
  basicsFieldset(profile, regions),
  attributesFieldset(profile),
  h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Salvar alterações'));
form.addEventListener('input', refresh);
refresh();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(form);
  const basics = readBasics(form);
  const attributes = readAttributes(form);
  const errors = { ...validateBasics(basics), ...validatePositionFoot(attributes) };
  const attrError = validateAttributes(attributes.position, attrsFromProfile(attributes));
  if (attrError) errors.attributes = attrError;
  if (!isEmpty(errors)) return showFieldErrors(form, errors);

  await withBusy(form, async () => {
    if (basics.username !== profile.username && !(await isUsernameAvailable(basics.username, profile.id))) {
      showFieldErrors(form, { username: 'Esse nome de usuário já está em uso.' });
      return;
    }
    profile = await updateMyProfile({ ...basics, ...attributes });
    refresh();
    showToast('Perfil atualizado!', 'success');
  }, 'profile-save');
});
```

- [ ] **Step 5: Verificação**

Run: `node --check assets/js/pages/painel.js && node --check assets/js/pages/perfil.js`
Expected: sem saída.

Com `npm run dev` e a conta da Tarefa 13:
1. `/app/painel.html?bemvindo=1`: toast de boas-vindas, URL limpa, carta grande, "Nível 1 · Bronze · 0 XP", atalhos Times/Quadras/Ranking como "Em breve".
2. Conta sem onboarding abrindo `/app/painel.html` vai para `/app/onboarding.html`.
3. Sem login, `/app/perfil.html` vai para `/login.html?next=%2Fapp%2Fperfil.html`; depois do login volta ao perfil.
4. `/app/perfil.html`: mudar apelido ou atributos atualiza a carta ao vivo; "Salvar" mostra toast e persiste após recarregar.
5. Trocar a foto atualiza avatar e carta sem salvar o formulário.
6. Username de outra conta: erro "já está em uso".
7. Desligar a rede no DevTools: aparece a faixa vermelha; o formulário mantém o que foi digitado; salvar mostra "Sem conexão".

- [ ] **Step 6: Commit**

```bash
git add app/painel.html app/perfil.html assets/js/pages/painel.js assets/js/pages/perfil.js
git commit -m "feat: add player dashboard and profile editor" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 15: Perfil público do jogador

**Files:**
- Create: `app/jogador.html`, `assets/js/pages/jogador.js`

**Interfaces:**
- Consumes: `boot`, `requireAuth`, `requireOnboarding`, `getMyRoles`, `getRegions`, `getProfileByUsername`, `renderNavbar`, `renderPlayerCard`, `usernameFromLocation`, `POSITION_LABELS`, `FOOT_LABELS`, `divisionForLevel`, `showToast`, `notifyError`, `h`

- [ ] **Step 1: `app/jogador.html`**

```html
<!-- [HEAD: Jogador / jogador] -->
<body>
  <main class="container page">
    <div id="player" class="grid-2"></div>
  </main>
</body>
</html>
```

- [ ] **Step 2: `assets/js/pages/jogador.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getRegions, getProfileByUsername } from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { renderPlayerCard } from '../components/player-card.js';
import { showToast, notifyError } from '../components/toast.js';
import { usernameFromLocation } from '../lib/url.js';
import { POSITION_LABELS, FOOT_LABELS, divisionForLevel } from '../lib/overall.js';

boot();

const { profile: me } = await requireAuth();
await requireOnboarding(me);
const [roles, regions] = await Promise.all([getMyRoles(), getRegions()]);
renderNavbar({ profile: me, roles });

const root = document.querySelector('#player');
const username = usernameFromLocation(window.location.pathname, window.location.search);
const player = username ? await getProfileByUsername(username) : null;

if (!player) {
  document.title = 'Jogador não encontrado · VarzeaPro';
  root.replaceChildren(h('div', { class: 'panel stack' },
    h('h1', {}, 'Jogador não encontrado'),
    h('p', { class: 'muted' }, 'Confira o nome de usuário ou volte ao painel.'),
    h('a', { class: 'btn btn--secondary', href: '/app/painel.html' }, 'Voltar ao painel')));
} else {
  document.title = `${player.nickname} · VarzeaPro`;
  const region = regions.find((r) => r.id === player.region_id);
  const division = divisionForLevel(player.level);
  const shareUrl = `${window.location.origin}/jogador/${player.username}`;
  const item = (label, value) => (value ? [h('dt', {}, label), h('dd', {}, String(value))] : []);

  root.replaceChildren(
    h('div', { class: 'editor__preview' }, renderPlayerCard(player, { size: 'lg' })),
    h('section', { class: 'panel stack' },
      h('h1', {}, player.nickname),
      h('p', { class: 'muted' }, `@${player.username}`),
      h('dl', { class: 'detail-list' },
        item('Nome', player.full_name),
        item('Posição', POSITION_LABELS[player.position]),
        item('Pé', FOOT_LABELS[player.foot]),
        item('Altura', player.height_cm ? `${player.height_cm} cm` : null),
        item('Cidade', region ? `${region.name}/${region.state}` : null),
        item('Bairro', player.neighborhood),
        item('Nível', `${player.level} · ${division.label}`),
        item('Overall', player.overall)),
      player.bio ? h('p', {}, player.bio) : null,
      h('button', {
        class: 'btn btn--secondary btn--block', type: 'button',
        onclick: () => navigator.clipboard.writeText(shareUrl)
          .then(() => showToast('Link copiado!', 'success'))
          .catch((err) => notifyError(err, 'clipboard')),
      }, 'Copiar link do perfil'),
      player.id === me.id ? h('a', { class: 'btn btn--primary btn--block', href: '/app/perfil.html' }, 'Editar perfil') : null));
}
```

- [ ] **Step 3: Verificação**

Run: `node --check assets/js/pages/jogador.js`
Expected: sem saída.

Com `npm run dev`:
1. `/app/jogador.html?u=SEU_USERNAME`: carta, detalhes, botão "Editar perfil".
2. Com uma segunda conta, abrir o perfil da primeira: sem "Editar perfil"; e-mail e data de nascimento não aparecem em lugar nenhum (confira também a resposta da rede no DevTools).
3. `?u=nao_existe`: "Jogador não encontrado".
4. "Copiar link" copia `http://localhost:3000/jogador/...` (o caminho bonito só funciona na Vercel).

- [ ] **Step 4: Commit**

```bash
git add app/jogador.html assets/js/pages/jogador.js
git commit -m "feat: add public player profile page" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 16: Painel master

**Files:**
- Create: `app/master.html`, `assets/js/pages/master.js`

**Interfaces:**
- Consumes: `boot`, `requireAuth`, `requireRole`, `getRegions`, `adminListUsers`, `adminGrantRole`, `adminRevokeRole`, `adminSetBanned`, `getAuditLog`, `renderNavbar`, `confirmDialog`, `showToast`, `notifyError`, `h`

- [ ] **Step 1: `app/master.html`**

```html
<!-- [HEAD: Master / master] -->
<body>
  <main class="container page stack">
    <h1>Painel master</h1>
    <section class="panel stack">
      <h2>Usuários</h2>
      <form id="search-form" class="stack" role="search">
        <div class="field">
          <label for="f-search">Buscar por nome, usuário ou e-mail</label>
          <input id="f-search" name="search" type="search" autocomplete="off">
        </div>
        <div class="field">
          <label for="f-region">Região para novos moderadores</label>
          <select id="f-region" name="region"></select>
        </div>
        <button class="btn btn--secondary" type="submit">Buscar</button>
      </form>
      <ul id="user-list" class="user-list"></ul>
      <button id="more-btn" class="btn btn--ghost btn--block" type="button" hidden>Carregar mais</button>
    </section>
    <section class="panel stack">
      <h2>Últimas ações</h2>
      <ul id="audit-list" class="audit-list"></ul>
    </section>
  </main>
</body>
</html>
```

- [ ] **Step 2: `assets/js/pages/master.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireRole } from '../core/guard.js';
import {
  getRegions, adminListUsers, adminGrantRole, adminRevokeRole, adminSetBanned, getAuditLog,
} from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { confirmDialog } from '../components/modal.js';
import { showToast, notifyError } from '../components/toast.js';

boot();

const { profile } = await requireAuth();
const roles = await requireRole('master');
renderNavbar({ profile, roles });

const PAGE_SIZE = 50;
const ROLE_LABELS = { master: 'Master', moderator: 'Moderador', partner: 'Parceiro' };
const ACTION_LABELS = {
  grant_role: 'concedeu papel', revoke_role: 'removeu papel', ban: 'baniu', unban: 'reativou',
};

const regions = await getRegions();
const searchForm = document.querySelector('#search-form');
const regionSelect = document.querySelector('#f-region');
const list = document.querySelector('#user-list');
const moreButton = document.querySelector('#more-btn');
const auditList = document.querySelector('#audit-list');

regionSelect.append(
  ...regions.map((r) => h('option', { value: r.id }, `${r.name}/${r.state}`)),
  h('option', { value: '' }, 'Global (todas as regiões)'));

const knownUsers = new Map();
let offset = 0;

function selectedRegion() {
  return regionSelect.value ? Number(regionSelect.value) : null;
}

async function runAction({ title, message, danger = false, action, success }) {
  if (!(await confirmDialog({ title, message, confirmLabel: 'Confirmar', danger }))) return;
  try {
    await action();
    showToast(success, 'success');
    await Promise.all([loadUsers({ reset: true }), loadAudit()]);
  } catch (err) {
    notifyError(err, 'master-action');
  }
}

function userRow(user) {
  const isMasterUser = user.roles.includes('master');
  const isModerator = user.roles.includes('moderator');
  const isPartner = user.roles.includes('partner');
  const name = user.username ? `@${user.username}` : '(sem username)';

  const actions = isMasterUser ? [] : [
    h('button', {
      class: 'btn btn--secondary btn--sm', type: 'button',
      onclick: () => runAction(isModerator
        ? { title: 'Remover moderador', message: `Remover ${name} da moderação?`, action: () => adminRevokeRole(user.id, 'moderator'), success: 'Moderador removido.' }
        : { title: 'Nomear moderador', message: `Nomear ${name} moderador?`, action: () => adminGrantRole(user.id, 'moderator', selectedRegion()), success: 'Moderador nomeado.' }),
    }, isModerator ? 'Remover moderador' : 'Tornar moderador'),
    h('button', {
      class: 'btn btn--secondary btn--sm', type: 'button',
      onclick: () => runAction(isPartner
        ? { title: 'Remover parceiro', message: `Remover ${name} dos parceiros?`, action: () => adminRevokeRole(user.id, 'partner'), success: 'Parceiro removido.' }
        : { title: 'Aprovar parceiro', message: `Aprovar ${name} como parceiro?`, action: () => adminGrantRole(user.id, 'partner'), success: 'Parceiro aprovado.' }),
    }, isPartner ? 'Remover parceiro' : 'Tornar parceiro'),
    h('button', {
      class: `btn btn--sm ${user.banned ? 'btn--secondary' : 'btn--danger'}`, type: 'button',
      onclick: () => runAction(user.banned
        ? { title: 'Reativar conta', message: `Reativar a conta de ${name}?`, action: () => adminSetBanned(user.id, false), success: 'Conta reativada.' }
        : { title: 'Banir conta', message: `Banir ${name}? A pessoa perde o acesso ao app.`, danger: true, action: () => adminSetBanned(user.id, true), success: 'Conta banida.' }),
    }, user.banned ? 'Reativar' : 'Banir'),
  ];

  return h('li', { class: 'user-row' },
    h('div', {},
      h('strong', {}, user.full_name || '(sem nome)'), ' ',
      h('span', { class: 'muted' }, name)),
    user.email ? h('small', { class: 'muted' }, user.email) : null,
    h('div', { class: 'user-row__actions' },
      user.roles.map((role) => h('span', { class: `badge ${role === 'master' ? 'badge--gold' : 'badge--neon'}` }, ROLE_LABELS[role] ?? role)),
      user.banned ? h('span', { class: 'badge badge--danger' }, 'Banido') : null,
      user.onboarding_done ? null : h('span', { class: 'badge' }, 'Perfil incompleto')),
    actions.length ? h('div', { class: 'user-row__actions' }, actions) : null);
}

async function loadUsers({ reset = false } = {}) {
  if (reset) {
    offset = 0;
    list.replaceChildren();
  }
  const users = await adminListUsers({ search: searchForm.search.value.trim(), limit: PAGE_SIZE, offset });
  users.forEach((user) => knownUsers.set(user.id, user));
  list.append(...users.map(userRow));
  if (reset && users.length === 0) list.append(h('li', { class: 'muted' }, 'Nenhum usuário encontrado.'));
  offset += users.length;
  moreButton.hidden = users.length < PAGE_SIZE;
}

async function loadAudit() {
  const entries = await getAuditLog(20);
  auditList.replaceChildren(...(entries.length ? entries.map((entry) => {
    const target = knownUsers.get(entry.target_id);
    const targetName = target?.username ? `@${target.username}` : entry.target_id?.slice(0, 8);
    const role = entry.payload?.role ? ` (${ROLE_LABELS[entry.payload.role] ?? entry.payload.role})` : '';
    return h('li', {},
      h('time', { datetime: entry.created_at }, new Date(entry.created_at).toLocaleString('pt-BR')),
      `@${entry.actor?.username ?? 'sistema'} ${ACTION_LABELS[entry.action] ?? entry.action} ${targetName}${role}`);
  }) : [h('li', {}, 'Nenhuma ação registrada ainda.')]));
}

searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  loadUsers({ reset: true }).catch((err) => notifyError(err, 'master-search'));
});
moreButton.addEventListener('click', () => loadUsers().catch((err) => notifyError(err, 'master-more')));

await loadUsers({ reset: true });
await loadAudit();
```

- [ ] **Step 3: Verificação**

Run: `node --check assets/js/pages/master.js`
Expected: sem saída.

Com `npm run dev`:
1. Conta comum abrindo `/app/master.html`: "Acesso negado". O link "Master" não aparece na navbar.
2. Entrar com `varzeapro.master@gmail.com` (e-mail confirmado): a navbar mostra "Master"; a página lista usuários com e-mail; a linha do master não tem botões.
3. "Tornar moderador" em outra conta: diálogo, toast, selo "Moderador", entrada em "Últimas ações".
4. "Banir": a conta banida, ao entrar, vê "Conta suspensa" e só consegue sair; outros usuários deixam de ver o perfil dela.
5. "Reativar" devolve o acesso.
6. Busca por parte do e-mail filtra a lista.

- [ ] **Step 4: Commit**

```bash
git add app/master.html assets/js/pages/master.js
git commit -m "feat: add master panel for roles, bans and audit log" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
