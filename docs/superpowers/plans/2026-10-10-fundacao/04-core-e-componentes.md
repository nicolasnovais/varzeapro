# Parte 4: Núcleo e componentes (Tarefas 9 e 10)

Estes módulos dependem de navegador e do Supabase. A verificação automática é sintática (`node --check`); a funcional acontece nas páginas e no checklist manual.

---

### Task 9: Núcleo (`core/`) e utilitários de UI

**Files:**
- Create: `assets/js/core/config.js`, `assets/js/core/supabase.js`, `assets/js/core/auth.js`, `assets/js/core/api.js`, `assets/js/core/guard.js`
- Create: `assets/js/components/dom.js`, `assets/js/components/toast.js`, `assets/js/components/boot.js`, `assets/js/components/modal.js`, `assets/js/components/form-utils.js`

**Interfaces:**
- Consumes: `translateError` (`core/errors.js`), RPCs da Tarefa 7.
- Produces:
  - `dom.js`: `h(tag, attrs?, ...children): HTMLElement`
  - `toast.js`: `showToast(message, type?: 'info'|'success'|'error', ms?)`, `notifyError(err, context?)`
  - `boot.js`: `boot()` (faixa offline + captura de erros não tratados)
  - `modal.js`: `confirmDialog({ title, message, confirmLabel?, danger? }): Promise<boolean>`
  - `form-utils.js`: `clearFieldErrors(form)`, `showFieldErrors(form, errors)`, `withBusy(form, fn, context?)`
  - `supabase.js`: `supabase` (cliente)
  - `auth.js`: `signUp({ email, password, fullName })`, `signIn(email, password)`, `signInWithGoogle(nextPath?)`, `signOut()`, `isSigningOut()`, `sendPasswordReset(email)`, `updatePassword(password)`, `getSession()`, `waitForSession(ms?)`, `onAuthChange(cb)`
  - `api.js`: `EDITABLE_FIELDS`, `getMyProfile()`, `getProfileByUsername(username)`, `isUsernameAvailable(username, myId)`, `updateMyProfile(fields)`, `uploadMyAvatar(blob)`, `acceptTerms()`, `completeOnboarding()`, `getRegions()`, `getMyRoles()`, `adminListUsers({ search, limit, offset })`, `adminGrantRole(targetId, role, regionId?)`, `adminRevokeRole(targetId, role, regionId?)`, `adminSetBanned(targetId, banned)`, `getAuditLog(limit?)`
  - `guard.js`: `halt(): Promise<never>`, `loginUrlWithNext(): string`, `requireAuth(): Promise<{ session, profile }>`, `requireOnboarding(profile): Promise<void>`, `requireRole(role): Promise<Array<{ role, region_id }>>`

- [ ] **Step 1: `components/dom.js`**

```js
// Cria elementos sem innerHTML. Texto vira nó de texto, então dados do usuário não executam HTML.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}
```

- [ ] **Step 2: `components/toast.js`**

```js
import { h } from './dom.js';
import { translateError } from '../core/errors.js';

let host = null;

export function showToast(message, type = 'info', ms = 4000) {
  if (!host) {
    host = h('div', { class: 'toast-host', 'aria-live': 'polite' });
    document.body.append(host);
  }
  const el = h('div', { class: `toast toast--${type}`, role: type === 'error' ? 'alert' : 'status' }, message);
  host.append(el);
  setTimeout(() => {
    el.classList.add('toast--out');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

export function notifyError(err, context = 'app') {
  console.error(`[VarzeaPro:${context}]`, err);
  showToast(translateError(err), 'error', 6000);
}
```

- [ ] **Step 3: `components/boot.js`**

```js
import { h } from './dom.js';
import { notifyError } from './toast.js';

// Chamado no topo de toda página.
export function boot() {
  const bar = h('div', { class: 'offline-banner', role: 'status', hidden: true },
    'Sem conexão. O que você digitou continua aqui; salve quando a internet voltar.');
  document.body.append(bar);
  const update = () => { bar.hidden = navigator.onLine; };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();

  window.addEventListener('unhandledrejection', (event) => notifyError(event.reason, 'unhandled'));
  window.addEventListener('error', (event) => notifyError(event.error ?? event.message, 'error'));
}
```

- [ ] **Step 4: `components/modal.js`**

```js
import { h } from './dom.js';

export function confirmDialog({ title, message, confirmLabel = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog', class: 'stack' },
        h('h2', { class: 'dialog__title' }, title),
        h('p', {}, message),
        h('div', { class: 'dialog__actions' },
          h('button', { class: 'btn btn--ghost', value: 'cancel' }, 'Cancelar'),
          h('button', { class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`, value: 'ok' }, confirmLabel))));
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'ok');
      dialog.remove();
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
```

- [ ] **Step 5: `components/form-utils.js`**

```js
import { notifyError } from './toast.js';

export function clearFieldErrors(form) {
  form.querySelectorAll('[data-error-for]').forEach((slot) => { slot.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
}

export function showFieldErrors(form, errors) {
  let first = null;
  for (const [name, message] of Object.entries(errors)) {
    const slot = form.querySelector(`[data-error-for="${name}"]`);
    if (slot) slot.textContent = message;
    const input = form.querySelector(`[name="${name}"]`);
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      first ??= input;
    }
  }
  first?.focus();
}

// Desabilita os botões do formulário enquanto fn roda e mostra erro traduzido se falhar.
export async function withBusy(form, fn, context = 'form') {
  const buttons = [...form.querySelectorAll('button')];
  buttons.forEach((b) => { b.disabled = true; });
  try {
    return await fn();
  } catch (err) {
    notifyError(err, context);
    return undefined;
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}
```

- [ ] **Step 6: `core/config.js` e `core/supabase.js`**

`core/config.js` (valores públicos por design; a segurança vem do RLS). Substitua pelos valores que o usuário informou no checkpoint da Tarefa 1:
```js
export const SUPABASE_URL = 'https://SEU-PROJETO.supabase.co';
export const SUPABASE_ANON_KEY = 'COLE-AQUI-A-ANON-KEY';
```

Se o usuário ainda não tiver informado, mantenha esses marcadores: `supabase.js` detecta e mostra aviso em vez de quebrar.

`core/supabase.js`:
```js
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

if (SUPABASE_URL.includes('SEU-PROJETO')) {
  console.error('[VarzeaPro] Configure SUPABASE_URL e SUPABASE_ANON_KEY em assets/js/core/config.js');
  throw new Error('VP_NOT_CONFIGURED');
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
```

- [ ] **Step 7: `core/auth.js`**

```js
import { supabase } from './supabase.js';

let signingOut = false;
const origin = () => window.location.origin;

export async function signUp({ email, password, fullName }) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, accepted_terms: 'true' },
      emailRedirectTo: `${origin()}/login.html?confirmado=1`,
    },
  });
  if (error) throw error;
  // Com confirmação ativa, o Supabase não acusa e-mail repetido: devolve usuário sem identidades.
  if (data.user && data.user.identities?.length === 0) throw new Error('User already registered');
  return data;
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signInWithGoogle(nextPath = '/app/painel.html') {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${origin()}${nextPath}` },
  });
  if (error) throw error;
}

export async function signOut() {
  signingOut = true;
  await supabase.auth.signOut();
  window.location.replace('/');
}

export function isSigningOut() {
  return signingOut;
}

export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin()}/nova-senha.html` });
  if (error) throw error;
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

// Espera a sessão vinda de um link de e-mail (recuperação de senha, confirmação).
export function waitForSession(ms = 4000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (session) => {
      if (done) return;
      done = true;
      subscription.unsubscribe();
      resolve(session);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) finish(session);
    });
    getSession().then((session) => { if (session) finish(session); });
    setTimeout(() => finish(null), ms);
  });
}

export function onAuthChange(callback) {
  return supabase.auth.onAuthStateChange((event, session) => callback(event, session));
}
```

- [ ] **Step 8: `core/api.js`**

```js
// Único ponto de acesso ao banco. Páginas nunca chamam o Supabase direto.
import { supabase } from './supabase.js';

const PUBLIC_COLUMNS = [
  'id', 'username', 'full_name', 'nickname', 'region_id', 'neighborhood', 'position', 'foot', 'height_cm',
  'bio', 'avatar_url', 'attr_pac', 'attr_sho', 'attr_pas', 'attr_dri', 'attr_def', 'attr_phy',
  'overall', 'xp', 'level', 'created_at',
].join(',');

export const EDITABLE_FIELDS = [
  'username', 'full_name', 'nickname', 'birth_date', 'region_id', 'neighborhood', 'position', 'foot',
  'height_cm', 'bio', 'avatar_url', 'attr_pac', 'attr_sho', 'attr_pas', 'attr_dri', 'attr_def', 'attr_phy',
];

function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

async function myId() {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user?.id;
  if (!id) throw new Error('VP_FORBIDDEN');
  return id;
}

export async function getMyProfile() {
  const id = await myId();
  return unwrap(await supabase.from('profiles').select('*').eq('id', id).single());
}

export async function getProfileByUsername(username) {
  return unwrap(await supabase.from('profiles').select(PUBLIC_COLUMNS).eq('username', username).maybeSingle());
}

export async function isUsernameAvailable(username, ownId) {
  const row = unwrap(await supabase.from('profiles').select('id').eq('username', username).maybeSingle());
  return !row || row.id === ownId;
}

export async function updateMyProfile(fields) {
  const id = await myId();
  const allowed = Object.fromEntries(Object.entries(fields).filter(([key]) => EDITABLE_FIELDS.includes(key)));
  return unwrap(await supabase.from('profiles').update(allowed).eq('id', id).select('*').single());
}

export async function uploadMyAvatar(blob) {
  const id = await myId();
  const path = `${id}/avatar.webp`;
  unwrap(await supabase.storage.from('avatars').upload(path, blob, {
    upsert: true, contentType: blob.type, cacheControl: '3600',
  }));
  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  // ?v= força o navegador a buscar a foto nova.
  return updateMyProfile({ avatar_url: `${data.publicUrl}?v=${Date.now()}` });
}

export async function acceptTerms() {
  unwrap(await supabase.rpc('accept_terms'));
}

export async function completeOnboarding() {
  unwrap(await supabase.rpc('complete_onboarding'));
}

export async function getRegions() {
  return unwrap(await supabase.from('regions').select('id,name,state').eq('active', true).order('name'));
}

export async function getMyRoles() {
  const id = await myId();
  return unwrap(await supabase.from('platform_roles').select('role,region_id').eq('profile_id', id));
}

export async function adminListUsers({ search = '', limit = 50, offset = 0 } = {}) {
  return unwrap(await supabase.rpc('admin_list_users', { p_search: search, p_limit: limit, p_offset: offset }));
}

export async function adminGrantRole(targetId, role, regionId = null) {
  unwrap(await supabase.rpc('admin_grant_role', { p_target: targetId, p_role: role, p_region: regionId }));
}

export async function adminRevokeRole(targetId, role, regionId = null) {
  unwrap(await supabase.rpc('admin_revoke_role', { p_target: targetId, p_role: role, p_region: regionId }));
}

export async function adminSetBanned(targetId, banned) {
  unwrap(await supabase.rpc('admin_set_banned', { p_target: targetId, p_banned: banned }));
}

export async function getAuditLog(limit = 20) {
  return unwrap(await supabase
    .from('audit_log')
    .select('id,action,target_type,target_id,payload,created_at,actor:profiles!audit_log_actor_id_fkey(username)')
    .order('created_at', { ascending: false })
    .limit(limit));
}
```

- [ ] **Step 9: `core/guard.js`**

```js
import { getSession, onAuthChange, isSigningOut, signOut } from './auth.js';
import { getMyProfile, getMyRoles } from './api.js';
import { h } from '../components/dom.js';

// Promessa que nunca resolve: interrompe o script da página após um redirecionamento.
export function halt() {
  return new Promise(() => {});
}

export function loginUrlWithNext() {
  return `/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
}

function renderBlocked(title, message, withLogout) {
  document.body.replaceChildren(
    h('main', { class: 'container container--narrow page' },
      h('div', { class: 'panel stack' },
        h('h1', {}, title),
        h('p', { class: 'muted' }, message),
        withLogout
          ? h('button', { class: 'btn btn--secondary btn--block', type: 'button', onclick: () => signOut() }, 'Sair')
          : h('a', { class: 'btn btn--secondary btn--block', href: '/app/painel.html' }, 'Voltar ao painel'))));
}

export async function requireAuth() {
  const session = await getSession();
  if (!session) {
    window.location.replace(loginUrlWithNext());
    return halt();
  }
  onAuthChange((event) => {
    if (event === 'SIGNED_OUT' && !isSigningOut()) window.location.replace(loginUrlWithNext());
  });
  const profile = await getMyProfile();
  if (profile.banned) {
    renderBlocked('Conta suspensa', 'Sua conta foi suspensa pela moderação. Se acha que foi engano, escreva para varzeapro.master@gmail.com.', true);
    return halt();
  }
  return { session, profile };
}

export async function requireOnboarding(profile) {
  if (!profile.onboarding_done) {
    window.location.replace('/app/onboarding.html');
    await halt();
  }
}

export async function requireRole(role) {
  const roles = await getMyRoles();
  if (!roles.some((r) => r.role === role)) {
    renderBlocked('Acesso negado', 'Você não tem permissão para ver esta página.', false);
    return halt();
  }
  return roles;
}
```

- [ ] **Step 10: Verificação sintática**

Run:
```bash
for f in assets/js/core/*.js assets/js/components/*.js; do node --check "$f" || echo "ERRO em $f"; done
```
Expected: nenhuma linha `ERRO`. (`node --check` valida sintaxe sem resolver imports de rede.)

Run: `npm test`
Expected: PASS (nada quebrou nas libs).

- [ ] **Step 11: Commit**

```bash
git add assets/js/core assets/js/components
git commit -m "feat: add Supabase client, auth, data API, route guards and UI utilities" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Componentes de perfil (navbar, carta, upload, campos)

**Files:**
- Create: `assets/js/components/navbar.js`, `assets/js/components/player-card.js`, `assets/js/components/avatar-upload.js`, `assets/js/components/profile-fields.js`

**Interfaces:**
- Consumes: `h`, `signOut`, `translateError`, `lib/overall.js`, `lib/image.js`, `normalizeUsername`
- Produces:
  - `renderNavbar({ profile, roles })`: insere o cabeçalho no topo do `body`
  - `renderPlayerCard(profile, { flippable = true, size = 'md' }?): HTMLElement` (usa `profile.overall` se existir, senão calcula)
  - `createAvatarUpload({ currentUrl, onProcessed }): { el, reset() }`. `onProcessed(blob)` deve devolver a nova URL salva ou lançar erro.
  - `profile-fields.js`: `GUARULHOS_NEIGHBORHOODS`, `basicsFieldset(profile, regions)`, `readBasics(form)`, `attributesFieldset(profile, onChange?)`, `readAttributes(root)`, `termsField()`

- [ ] **Step 1: `components/navbar.js`**

```js
import { h } from './dom.js';
import { signOut } from '../core/auth.js';

export function renderNavbar({ profile, roles = [] }) {
  const isMaster = roles.some((r) => r.role === 'master');
  const link = (href, label) => h('a', {
    href,
    'aria-current': window.location.pathname === href ? 'page' : null,
  }, label);

  const header = h('header', { class: 'navbar' },
    h('a', { class: 'navbar__brand', href: '/app/painel.html' }, h('span', { class: 'brand-mark' }, 'VP'), 'VarzeaPro'),
    h('nav', { class: 'navbar__links', 'aria-label': 'Principal' },
      link('/app/painel.html', 'Painel'),
      link('/app/perfil.html', 'Perfil'),
      profile?.username ? link(`/app/jogador.html?u=${encodeURIComponent(profile.username)}`, 'Minha carta') : null,
      isMaster ? link('/app/master.html', 'Master') : null,
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => signOut() }, 'Sair')));
  document.body.prepend(header);
}
```

- [ ] **Step 2: `components/player-card.js`**

```js
import { h } from './dom.js';
import {
  ATTR_KEYS, ATTR_LABELS, POSITION_LABELS, FOOT_LABELS, attrsFromProfile, computeOverall, divisionForLevel,
} from '../lib/overall.js';

const PLACEHOLDER = '/assets/img/avatar-placeholder.svg';

export function renderPlayerCard(profile, { flippable = true, size = 'md' } = {}) {
  const attrs = attrsFromProfile(profile);
  const overall = profile.overall ?? computeOverall(profile.position, attrs);
  const level = profile.level ?? 1;
  const division = divisionForLevel(level);
  const name = profile.nickname || profile.full_name || 'Jogador';

  const front = h('div', { class: 'pcard__face pcard__front' },
    h('div', { class: 'pcard__top' },
      h('div', { class: 'pcard__rating' },
        h('span', { class: 'pcard__overall' }, String(overall)),
        h('span', { class: 'pcard__pos' }, profile.position ?? '—')),
      h('img', {
        class: 'pcard__photo', src: profile.avatar_url || PLACEHOLDER, alt: `Foto de ${name}`, referrerpolicy: 'no-referrer',
      })),
    h('div', { class: 'pcard__name' }, name),
    h('ul', { class: 'pcard__attrs' },
      ATTR_KEYS.map((key) => h('li', {}, h('b', {}, String(attrs[key])), ' ', ATTR_LABELS[key]))),
    h('div', { class: 'pcard__foot' }, `Nv ${level} · ${division.label}`));

  const detail = (label, value) => (value ? h('li', {}, h('b', {}, label), ' ', String(value)) : null);
  const back = h('div', { class: 'pcard__face pcard__back' },
    h('p', { class: 'pcard__back-title' }, profile.full_name || name),
    h('ul', { class: 'pcard__back-list' },
      detail('@', profile.username),
      detail('Posição', POSITION_LABELS[profile.position]),
      detail('Pé', FOOT_LABELS[profile.foot]),
      detail('Altura', profile.height_cm ? `${profile.height_cm} cm` : null),
      detail('Bairro', profile.neighborhood),
      detail('Bio', profile.bio)));

  const card = h('div', {
    class: `pcard pcard--${division.key} pcard--${size}${flippable ? ' pcard--flippable' : ''}`,
  }, h('div', { class: 'pcard__inner' }, front, back));

  if (flippable) {
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Carta de ${name}. Toque para virar.`);
    const flip = () => card.classList.toggle('is-flipped');
    card.addEventListener('click', flip);
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        flip();
      }
    });
  }
  return card;
}
```

- [ ] **Step 3: `components/avatar-upload.js`**

```js
import { h } from './dom.js';
import { checkRawFile, processAvatar } from '../lib/image.js';
import { translateError } from '../core/errors.js';

const PLACEHOLDER = '/assets/img/avatar-placeholder.svg';

export function createAvatarUpload({ currentUrl, onProcessed }) {
  let savedUrl = currentUrl || PLACEHOLDER;
  let objectUrl = null;

  const img = h('img', { class: 'avatar-upload__img', src: savedUrl, alt: 'Sua foto de perfil' });
  const input = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1' });
  const button = h('button', { class: 'btn btn--secondary', type: 'button' }, currentUrl ? 'Trocar foto' : 'Escolher foto');
  const status = h('small', { class: 'field-hint', 'aria-live': 'polite' });

  const setPreview = (url) => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = url.startsWith('blob:') ? url : null;
    img.src = url;
  };
  const reset = () => setPreview(savedUrl);

  button.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = checkRawFile(file);
    if (problem) {
      status.textContent = problem;
      return;
    }
    button.disabled = true;
    status.textContent = 'Preparando a foto...';
    try {
      const blob = await processAvatar(file);
      setPreview(URL.createObjectURL(blob));
      status.textContent = 'Enviando...';
      savedUrl = await onProcessed(blob);
      status.textContent = 'Foto salva.';
      button.textContent = 'Trocar foto';
    } catch (err) {
      console.error('[VarzeaPro:avatar]', err);
      status.textContent = translateError(err);
      reset();
    } finally {
      button.disabled = false;
    }
  });

  const el = h('div', { class: 'avatar-upload' }, img, h('div', { class: 'stack' }, button, status), input);
  return { el, reset };
}
```

- [ ] **Step 4: `components/profile-fields.js`**

```js
import { h } from './dom.js';
import {
  POSITIONS, POSITION_LABELS, FOOT_LABELS, ATTR_KEYS, ATTR_LABELS, ATTR_NAMES, ATTR_MIN, ATTR_MAX, ATTR_DEFAULT,
  CAP, computeOverall, attrSum, attrsFromProfile,
} from '../lib/overall.js';
import { normalizeUsername } from '../lib/validate.js';

export const GUARULHOS_NEIGHBORHOODS = [
  'Bonsucesso', 'Cabuçu', 'Centro', 'Cumbica', 'Gopoúva', 'Jardim Maia', 'Macedo', 'Parque Cecap',
  'Picanço', 'Pimentas', 'Ponte Grande', 'São João', 'Taboão', 'Vila Augusta', 'Vila Galvão',
];

const errorSlot = (name) => h('small', { class: 'field-error', 'data-error-for': name });

function label(id, text, required) {
  return h('label', { for: id }, text, required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null);
}

function field({ name, text, type = 'text', value, required = false, hint, ...attrs }) {
  const id = `f-${name}`;
  return h('div', { class: 'field' },
    label(id, text, required),
    h('input', { id, name, type, value: value ?? '', required, ...attrs }),
    hint ? h('small', { class: 'field-hint' }, hint) : null,
    errorSlot(name));
}

function selectField({ name, text, options, value, required = false }) {
  const id = `f-${name}`;
  return h('div', { class: 'field' },
    label(id, text, required),
    h('select', { id, name, required },
      h('option', { value: '' }, 'Selecione'),
      options.map(([optionValue, optionText]) => h('option', {
        value: optionValue, selected: String(optionValue) === String(value ?? ''),
      }, optionText))),
    errorSlot(name));
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function basicsFieldset(profile, regions) {
  const bio = h('textarea', { id: 'f-bio', name: 'bio', maxlength: '160', rows: '3' }, profile.bio ?? '');
  const counter = h('small', { class: 'field-hint' });
  const updateCounter = () => { counter.textContent = `${bio.value.length}/160`; };
  bio.addEventListener('input', updateCounter);
  updateCounter();

  return h('fieldset', { class: 'fieldset' },
    h('legend', {}, 'Seus dados'),
    h('div', { class: 'field' },
      label('f-username', 'Nome de usuário', true),
      h('div', { class: 'input-prefix' },
        h('span', {}, '@'),
        h('input', {
          id: 'f-username', name: 'username', value: profile.username ?? '', required: true,
          autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: '20',
        })),
      h('small', { class: 'field-hint' }, 'Endereço do seu perfil. Letras minúsculas, números e _.'),
      errorSlot('username')),
    field({ name: 'full_name', text: 'Nome completo', value: profile.full_name, required: true, autocomplete: 'name', maxlength: '80' }),
    field({ name: 'nickname', text: 'Apelido na carta', value: profile.nickname, required: true, maxlength: '20', hint: 'Como a várzea te conhece.' }),
    field({ name: 'birth_date', text: 'Data de nascimento', type: 'date', value: profile.birth_date, required: true, min: '1940-01-01', max: todayIso() }),
    selectField({
      name: 'region_id', text: 'Cidade', required: true,
      options: regions.map((r) => [r.id, `${r.name}/${r.state}`]),
      value: profile.region_id ?? regions[0]?.id,
    }),
    field({ name: 'neighborhood', text: 'Bairro', value: profile.neighborhood, list: 'neighborhoods', maxlength: '60' }),
    h('datalist', { id: 'neighborhoods' }, GUARULHOS_NEIGHBORHOODS.map((n) => h('option', { value: n }))),
    field({ name: 'height_cm', text: 'Altura (cm)', type: 'number', value: profile.height_cm, min: '120', max: '230', inputmode: 'numeric' }),
    h('div', { class: 'field' }, label('f-bio', 'Bio', false), bio, counter, errorSlot('bio')));
}

export function readBasics(form) {
  const data = new FormData(form);
  const str = (key) => String(data.get(key) ?? '').trim();
  return {
    username: normalizeUsername(str('username')),
    full_name: str('full_name'),
    nickname: str('nickname'),
    birth_date: str('birth_date') || null,
    region_id: str('region_id') ? Number(str('region_id')) : null,
    neighborhood: str('neighborhood') || null,
    height_cm: str('height_cm') ? Number(str('height_cm')) : null,
    bio: str('bio') || null,
  };
}

export function readAttributes(root) {
  const value = (name) => root.querySelector(`[name="${name}"]`)?.value ?? '';
  const out = { position: value('position') || null, foot: value('foot') || null };
  for (const key of ATTR_KEYS) out[`attr_${key}`] = Number(value(`attr_${key}`)) || ATTR_DEFAULT;
  return out;
}

export function attributesFieldset(profile, onChange) {
  const summary = h('p', { class: 'attr-summary', 'aria-live': 'polite' });
  const rows = ATTR_KEYS.map((key) => {
    const id = `f-attr_${key}`;
    const current = profile[`attr_${key}`] ?? ATTR_DEFAULT;
    const output = h('output', { class: 'attr-row__value', for: id }, String(current));
    const input = h('input', { id, name: `attr_${key}`, type: 'range', min: ATTR_MIN, max: ATTR_MAX, value: current });
    input.addEventListener('input', () => { output.textContent = input.value; });
    return h('div', { class: 'attr-row' },
      h('label', { for: id }, h('strong', {}, ATTR_LABELS[key]), ' ', ATTR_NAMES[key]), input, output);
  });

  const fieldset = h('fieldset', { class: 'fieldset' },
    h('legend', {}, 'Posição e atributos'),
    selectField({
      name: 'position', text: 'Posição', required: true,
      options: POSITIONS.map((p) => [p, `${p} · ${POSITION_LABELS[p]}`]), value: profile.position,
    }),
    selectField({ name: 'foot', text: 'Pé dominante', required: true, options: Object.entries(FOOT_LABELS), value: profile.foot }),
    h('p', { class: 'field-hint' }, `Seja honesto: soma máxima ${CAP.sum} e overall inicial máximo ${CAP.overall}. Seus números vão evoluir jogando.`),
    rows,
    summary,
    errorSlot('attributes'));

  const updateSummary = () => {
    const values = readAttributes(fieldset);
    const attrs = attrsFromProfile(values);
    const sum = attrSum(attrs);
    const overall = computeOverall(values.position, attrs);
    summary.textContent = `Soma ${sum}/${CAP.sum} · Overall ${overall}/${CAP.overall}`;
    summary.classList.toggle('is-over', sum > CAP.sum || overall > CAP.overall);
  };
  const handle = () => {
    updateSummary();
    onChange?.();
  };
  fieldset.addEventListener('input', handle);
  fieldset.addEventListener('change', handle);
  updateSummary();
  return fieldset;
}

export function termsField() {
  return h('div', { class: 'field field--check' },
    h('label', {},
      h('input', { type: 'checkbox', name: 'terms' }),
      h('span', {}, 'Li e aceito os ',
        h('a', { href: '/termos.html', target: '_blank', rel: 'noopener' }, 'Termos de Uso'),
        ' e a ',
        h('a', { href: '/privacidade.html', target: '_blank', rel: 'noopener' }, 'Política de Privacidade'),
        '.')),
    errorSlot('terms'));
}
```

- [ ] **Step 5: Verificação**

Run:
```bash
for f in assets/js/components/*.js; do node --check "$f" || echo "ERRO em $f"; done
npm test
```
Expected: nenhuma linha `ERRO`; testes PASS.

Run: `npm run dev` e abra `http://localhost:3000/dev/card-preview.html`.
Expected: seis cartas (Bronze, Prata, Ouro, Elite, Lenda, Ícone), cada uma com overall 67, posição ATA, apelido CRAQUE, seis atributos e rodapé `Nv X · Divisão`. Ao passar o mouse ou clicar, a carta vira e mostra nome, @craque_gru, posição, pé, altura, bairro e bio. Teste também na largura de 375 px pelo DevTools. A prévia não carrega o Supabase, então funciona antes da configuração.

- [ ] **Step 6: Commit**

```bash
git add assets/js/components
git commit -m "feat(ui): add navbar, player card, avatar upload and profile fields" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
