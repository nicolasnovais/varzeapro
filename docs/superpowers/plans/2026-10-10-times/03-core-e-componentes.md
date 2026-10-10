# Parte 3: Core e componentes (Tarefas 6 e 7)

---

### Task 6: Mensagens de erro e acesso a times e notificações em `api.js`

**Files:**
- Modify: `assets/js/core/errors.js`
- Modify: `assets/js/core/api.js`
- Test: `tests/errors.test.js`

**Interfaces:**
- Consumes: RPCs e tabelas das Tarefas 3 a 5.
- Produces (`core/errors.js`): `MESSAGES` ganha as chaves `VP_*` da Fase 2 e `CONFLICT`; `translateError` reconhece violações de índice únicas de times e pedidos.
- Produces (`core/api.js`), todas `async` e lançando o erro do Supabase:
  - `EDITABLE_FIELDS` passa a incluir `'email_notifications'`.
  - `listTeams({ regionId, modality, search, limit, offset })` → linhas de `list_teams`.
  - `getTeamBySlug(slug)` → time ou `null`.
  - `getTeamMembers(teamId)` → `[{ id, role, status, joined_at, joined_via, refuse_until, reserved_until, profile }]`.
  - `getMembershipOf(profileId)`, `getMyMembership()` → `{ role, refuse_until, team }` ou `null`.
  - `getMyReservation()` → `{ reserved_until, team: { id, slug, name } }` ou `null`.
  - `createTeam(values)` → `{ id, slug }`; `updateTeam(teamId, values)`; `uploadTeamCrest(teamId, blob)` → URL; `clearTeamCrest(teamId)`.
  - `getMyPendingRequest(teamId)` → `{ id, created_at }` ou `null`.
  - `dissolveTeam(teamId)`, `includePlayer(teamId, username)`, `respondInclusion(teamId, accept)` → `team_id|null`, `releaseReservation(teamId, profileId)`, `removePlayer(teamId, profileId)`, `leaveTeam(teamId)`, `setVice(teamId, profileId, isVice)`, `transferCaptaincy(teamId, profileId)`.
  - `requestJoin(teamId)` → id, `answerRequest(requestId, approve)`, `cancelRequest(requestId)`, `getTeamRequests(teamId)` → `[{ id, created_at, requester }]`.
  - `createInvite(teamId)` → código, `revokeInvite(code)`, `getTeamInvites(teamId)` → convites ativos, `invitePreview(code)` → linha única, `joinByInvite(code)` → slug.
  - `getNotifications({ limit, offset })`, `countUnreadNotifications()` → número, `markNotificationsRead(ids = null)`, `subscribeNotifications(profileId, onInsert)` → função que cancela a inscrição.
  - `values` de time: `{ name, tag, modality, region_id, neighborhood, founded_year, color_primary, color_secondary }`.

- [ ] **Step 1: Escrever os testes que falham**

Acrescente a `tests/errors.test.js`:
```js
test('erros de time da Fase 2', () => {
  assert.equal(translateError({ message: 'VP_TEAM_FULL' }), MESSAGES.VP_TEAM_FULL);
  assert.equal(translateError({ code: 'P0001', message: 'VP_NOT_TEAM_STAFF' }), 'Só o capitão ou um vice pode fazer isso.');
  assert.equal(translateError({ message: 'VP_INVITE_EXPIRED' }), 'Este convite expirou.');
  for (const key of [
    'VP_INVALID_TEAM', 'VP_TEAM_NAME_TAKEN', 'VP_ALREADY_CAPTAIN', 'VP_TARGET_IS_CAPTAIN', 'VP_ALREADY_MEMBER',
    'VP_INCLUSION_PENDING', 'VP_PLAYER_NOT_FOUND', 'VP_NOT_CAPTAIN', 'VP_NOT_MEMBER', 'VP_CAPTAIN_CANNOT_LEAVE',
    'VP_VICE_LIMIT', 'VP_REQUEST_PENDING', 'VP_REQUEST_CLOSED', 'VP_REFUSE_WINDOW_CLOSED', 'VP_INVITE_REVOKED',
    'VP_INVITE_NOT_FOUND', 'VP_TEAM_DISSOLVED',
  ]) {
    assert.ok(MESSAGES[key], `falta mensagem para ${key}`);
    assert.equal(translateError({ message: key }), MESSAGES[key]);
  }
});

test('índices únicos de times viram mensagens claras', () => {
  const dup = (index) => ({ code: '23505', message: `duplicate key value violates unique constraint "${index}"` });
  assert.equal(translateError(dup('teams_name_active')), MESSAGES.VP_TEAM_NAME_TAKEN);
  assert.equal(translateError(dup('requests_one_pending')), MESSAGES.VP_REQUEST_PENDING);
  assert.equal(translateError(dup('team_members_one_active')), MESSAGES.CONFLICT);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL em `erros de time da Fase 2` (`falta mensagem para VP_INVALID_TEAM`) e nos índices únicos.

- [ ] **Step 3: Implementar em `assets/js/core/errors.js`**

Dentro do objeto `MESSAGES`, depois de `VP_NOT_CONFIGURED`, acrescente:
```js
  CONFLICT: 'Alguém mexeu nesse elenco ao mesmo tempo. Atualize a página e tente de novo.',
  VP_INVALID_TEAM: 'Confira os dados do time.',
  VP_TEAM_NAME_TAKEN: 'Já existe um time com esse nome.',
  VP_TEAM_FULL: 'O elenco está cheio (máximo de 30 no campo, 20 no society e 15 no futsal).',
  VP_ALREADY_CAPTAIN: 'Você é capitão de outro time. Transfira a capitania ou dissolva o time antes.',
  VP_TARGET_IS_CAPTAIN: 'Esse jogador é capitão de outro time e não pode ser incluído.',
  VP_ALREADY_MEMBER: 'Esse jogador já está no time.',
  VP_INCLUSION_PENDING: 'Esse jogador tem uma inclusão em outro time ainda em aberto. Tente depois do prazo.',
  VP_PLAYER_NOT_FOUND: 'Nenhum jogador com esse @username.',
  VP_NOT_TEAM_STAFF: 'Só o capitão ou um vice pode fazer isso.',
  VP_NOT_CAPTAIN: 'Só o capitão pode fazer isso.',
  VP_NOT_MEMBER: 'Esse jogador não está no time.',
  VP_CAPTAIN_CANNOT_LEAVE: 'Transfira a capitania ou dissolva o time antes de sair.',
  VP_VICE_LIMIT: 'O time já tem 2 vices.',
  VP_REQUEST_PENDING: 'Você já tem um pedido pendente para esse time.',
  VP_REQUEST_CLOSED: 'Esse pedido já foi respondido ou cancelado.',
  VP_REFUSE_WINDOW_CLOSED: 'O prazo para recusar já passou.',
  VP_INVITE_EXPIRED: 'Este convite expirou.',
  VP_INVITE_REVOKED: 'Este convite foi cancelado pelo time.',
  VP_INVITE_NOT_FOUND: 'Convite não encontrado.',
  VP_TEAM_DISSOLVED: 'Este time não existe mais.',
```

Troque a linha do código `23505` em `translateError`:
```js
  if (err.code === '23505') return message.includes('username') ? MESSAGES.USERNAME_TAKEN : MESSAGES.DUPLICATE;
```
por:
```js
  if (err.code === '23505') {
    if (message.includes('username')) return MESSAGES.USERNAME_TAKEN;
    if (message.includes('teams_name_active')) return MESSAGES.VP_TEAM_NAME_TAKEN;
    if (message.includes('requests_one_pending')) return MESSAGES.VP_REQUEST_PENDING;
    if (message.includes('team_members_')) return MESSAGES.CONFLICT;
    return MESSAGES.DUPLICATE;
  }
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS em todos.

- [ ] **Step 5: Acrescentar times e notificações em `assets/js/core/api.js`**

Em `EDITABLE_FIELDS`, acrescente `'email_notifications'` ao fim da lista.

No fim do arquivo:
```js
// Times
const TEAM_COLUMNS = [
  'id', 'slug', 'name', 'tag', 'modality', 'region_id', 'neighborhood', 'founded_year', 'crest_url',
  'color_primary', 'color_secondary', 'created_at',
].join(',');
const MEMBER_COLUMNS = `id,role,status,joined_at,joined_via,refuse_until,reserved_until,profile:profiles(${PUBLIC_COLUMNS})`;

function teamArgs(values) {
  return {
    p_name: values.name,
    p_tag: values.tag,
    p_region_id: values.region_id,
    p_neighborhood: values.neighborhood || null,
    p_founded_year: values.founded_year ?? null,
    p_color_primary: values.color_primary,
    p_color_secondary: values.color_secondary,
  };
}

export async function listTeams({ regionId = null, modality = null, search = '', limit = 30, offset = 0 } = {}) {
  return unwrap(await supabase.rpc('list_teams', {
    p_region: regionId, p_modality: modality, p_search: search, p_limit: limit, p_offset: offset,
  }));
}

export async function getTeamBySlug(slug) {
  return unwrap(await supabase.from('teams').select(TEAM_COLUMNS).eq('slug', slug).is('dissolved_at', null).maybeSingle());
}

export async function getTeamMembers(teamId) {
  return unwrap(await supabase.from('team_members').select(MEMBER_COLUMNS).eq('team_id', teamId).order('joined_at'));
}

export async function getMembershipOf(profileId) {
  return unwrap(await supabase
    .from('team_members')
    .select(`role,refuse_until,team:teams(${TEAM_COLUMNS})`)
    .eq('profile_id', profileId)
    .eq('status', 'active')
    .maybeSingle());
}

export async function getMyMembership() {
  return getMembershipOf(await myId());
}

// Vaga guardada do próprio usuário (existe só durante o prazo de recusa de uma inclusão).
export async function getMyReservation() {
  return unwrap(await supabase
    .from('team_members')
    .select('reserved_until,team:teams(id,slug,name)')
    .eq('profile_id', await myId())
    .eq('status', 'reserved')
    .maybeSingle());
}

export async function createTeam(values) {
  const rows = unwrap(await supabase.rpc('create_team', { ...teamArgs(values), p_modality: values.modality }));
  return rows[0];
}

export async function updateTeam(teamId, values) {
  unwrap(await supabase.rpc('update_team', { p_team: teamId, ...teamArgs(values) }));
}

export async function uploadTeamCrest(teamId, blob) {
  const path = `${teamId}/crest.webp`;
  unwrap(await supabase.storage.from('crests').upload(path, blob, {
    upsert: true, contentType: blob.type, cacheControl: '3600',
  }));
  const { data } = supabase.storage.from('crests').getPublicUrl(path);
  // ?v= força o navegador a buscar o escudo novo.
  const url = `${data.publicUrl}?v=${Date.now()}`;
  unwrap(await supabase.rpc('set_team_crest', { p_team: teamId, p_url: url }));
  return url;
}

export async function clearTeamCrest(teamId) {
  unwrap(await supabase.rpc('set_team_crest', { p_team: teamId, p_url: null }));
}

export async function dissolveTeam(teamId) {
  unwrap(await supabase.rpc('dissolve_team', { p_team: teamId }));
}

export async function includePlayer(teamId, username) {
  unwrap(await supabase.rpc('include_player', { p_team: teamId, p_username: username }));
}

export async function respondInclusion(teamId, accept) {
  return unwrap(await supabase.rpc('respond_inclusion', { p_team: teamId, p_accept: accept }));
}

export async function releaseReservation(teamId, profileId) {
  unwrap(await supabase.rpc('release_reservation', { p_team: teamId, p_profile: profileId }));
}

export async function removePlayer(teamId, profileId) {
  unwrap(await supabase.rpc('remove_player', { p_team: teamId, p_profile: profileId }));
}

export async function leaveTeam(teamId) {
  unwrap(await supabase.rpc('leave_team', { p_team: teamId }));
}

export async function setVice(teamId, profileId, isVice) {
  unwrap(await supabase.rpc('set_vice', { p_team: teamId, p_profile: profileId, p_is_vice: isVice }));
}

export async function transferCaptaincy(teamId, profileId) {
  unwrap(await supabase.rpc('transfer_captaincy', { p_team: teamId, p_profile: profileId }));
}

// Pedidos e convites
export async function requestJoin(teamId) {
  return unwrap(await supabase.rpc('request_join', { p_team: teamId }));
}

export async function answerRequest(requestId, approve) {
  unwrap(await supabase.rpc('answer_request', { p_request: requestId, p_approve: approve }));
}

export async function cancelRequest(requestId) {
  unwrap(await supabase.rpc('cancel_request', { p_request: requestId }));
}

export async function getTeamRequests(teamId) {
  return unwrap(await supabase
    .from('requests')
    .select(`id,created_at,requester:profiles!requests_requester_id_fkey(${PUBLIC_COLUMNS})`)
    .eq('team_id', teamId)
    .eq('status', 'pending')
    .order('created_at'));
}

export async function getMyPendingRequest(teamId) {
  const id = await myId();
  return unwrap(await supabase
    .from('requests')
    .select('id,created_at')
    .eq('team_id', teamId)
    .eq('requester_id', id)
    .eq('status', 'pending')
    .maybeSingle());
}

export async function createInvite(teamId) {
  return unwrap(await supabase.rpc('create_invite', { p_team: teamId }));
}

export async function revokeInvite(code) {
  unwrap(await supabase.rpc('revoke_invite', { p_code: code }));
}

export async function getTeamInvites(teamId) {
  return unwrap(await supabase
    .from('team_invites')
    .select('code,expires_at,uses')
    .eq('team_id', teamId)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false }));
}

export async function invitePreview(code) {
  const rows = unwrap(await supabase.rpc('invite_preview', { p_code: code }));
  return rows[0] ?? null;
}

export async function joinByInvite(code) {
  return unwrap(await supabase.rpc('join_by_invite', { p_code: code }));
}

// Notificações
export async function getNotifications({ limit = 10, offset = 0 } = {}) {
  return unwrap(await supabase
    .from('notifications')
    .select('id,type,payload,read_at,created_at')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1));
}

export async function countUnreadNotifications() {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

export async function markNotificationsRead(ids = null) {
  unwrap(await supabase.rpc('mark_notifications_read', { p_ids: ids }));
}

export function subscribeNotifications(profileId, onInsert) {
  const channel = supabase
    .channel(`notifications:${profileId}`)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `profile_id=eq.${profileId}` },
      (change) => onInsert(change.new))
    .subscribe();
  return () => supabase.removeChannel(channel);
}
```

- [ ] **Step 6: Conferir a sintaxe**

Run: `node --check assets/js/core/api.js && npm test`
Expected: sem saída do `node --check` e todos os testes passando. (O `api.js` importa o Supabase por URL e não roda no Node; a checagem de sintaxe basta aqui. O comportamento é verificado nas páginas.)

- [ ] **Step 7: Commit**

```bash
git add assets/js/core/errors.js assets/js/core/api.js tests/errors.test.js
git commit -m "feat(core): add team, request, invite and notification API with error messages" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Escudo, card de time, sino de avisos e navbar

**Files:**
- Create: `assets/js/components/team-crest.js`
- Create: `assets/js/components/team-card.js`
- Create: `assets/js/components/notification-bell.js`
- Modify: `assets/js/components/navbar.js`
- Modify: `assets/css/components.css` (bloco novo no fim)
- Create: `dev/team-preview.html` (prévia sem Supabase, não publicada)

**Interfaces:**
- Consumes: `lib/crest.js`, `lib/team.js`, `lib/url.js`, `lib/format.js`, `lib/notifications.js` (Tarefas 1 e 2); `core/api.js` (Tarefa 6).
- Produces:
  - `renderTeamCrest(team, { size = 'md' }): Element` (`size`: `xs`, `sm`, `md`, `lg`). Imagem se houver `crest_url`; senão, SVG gerado.
  - `renderTeamCard(team, { regionName, onRequest, onCancel }): HTMLLIElement`. `team` é uma linha de `list_teams`.
  - `renderNotificationItem(n, { pendingTeamId, onChange }): HTMLLIElement`. Mostra Aceitar/Recusar só se `n.type === 'team_inclusion'` e `n.payload.team_id === pendingTeamId`.
  - `pendingInclusionTeamId(): Promise<number|null>` e `confirmRefusal(teamName): Promise<boolean>` (diz se o jogador volta ao time anterior ou fica sem time).
  - `mountNotificationBell(host, profile): HTMLElement`.
  - `renderNavbar` ganha o link "Times" e o sino.

- [ ] **Step 1: Criar `assets/js/components/team-crest.js`**

```js
import { h } from './dom.js';
import { crestModel, CREST_SHIELD_PATH, CREST_STRIPE_PATH } from '../lib/crest.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  el.append(...children);
  return el;
}

export function renderTeamCrest(team, { size = 'md' } = {}) {
  const label = `Escudo do ${team?.name ?? 'time'}`;
  if (team?.crest_url) {
    return h('img', {
      class: `team-crest team-crest--${size}`, src: team.crest_url, alt: label, loading: 'lazy', referrerpolicy: 'no-referrer',
    });
  }
  const model = crestModel(team);
  return svg('svg', { class: `team-crest team-crest--${size}`, viewBox: '0 0 100 100', role: 'img', 'aria-label': label },
    svg('path', { d: CREST_SHIELD_PATH, fill: model.primary, stroke: model.secondary, 'stroke-width': 4 }),
    svg('path', { d: CREST_STRIPE_PATH, fill: model.secondary }),
    svg('text', {
      x: 50, y: 72, 'text-anchor': 'middle', 'font-family': 'Oswald, sans-serif', 'font-weight': 700,
      'font-size': 26, 'letter-spacing': 1, fill: model.ink,
    }, model.tag));
}
```

- [ ] **Step 2: Criar `assets/js/components/team-card.js`**

```js
import { h } from './dom.js';
import { renderTeamCrest } from './team-crest.js';
import { MODALITIES } from '../lib/team.js';
import { teamHref } from '../lib/url.js';

export function renderTeamCard(team, { regionName = '', onRequest, onCancel } = {}) {
  const full = team.roster_count >= team.roster_max;
  let action;
  if (team.is_mine) {
    action = h('span', { class: 'badge badge--neon' }, 'Seu time');
  } else if (team.my_request_id) {
    action = h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => onCancel?.(team) },
      'Pedido enviado · cancelar');
  } else {
    action = h('button', {
      class: 'btn btn--secondary btn--sm', type: 'button', disabled: full, onclick: () => onRequest?.(team),
    }, full ? 'Elenco cheio' : 'Pedir para entrar');
  }

  const details = [team.tag, MODALITIES[team.modality]?.label, regionName, team.neighborhood].filter(Boolean).join(' · ');
  return h('li', { class: 'team-card' },
    h('a', { class: 'team-card__link', href: teamHref(team.slug) },
      renderTeamCrest(team, { size: 'sm' }),
      h('span', { class: 'team-card__body' },
        h('strong', {}, team.name),
        h('span', { class: 'muted' }, details),
        h('span', { class: 'team-card__roster' }, `Elenco ${team.roster_count}/${team.roster_max}`))),
    action);
}
```

- [ ] **Step 3: Criar `assets/js/components/notification-bell.js`**

```js
import { h } from './dom.js';
import { showToast, notifyError } from './toast.js';
import { confirmDialog } from './modal.js';
import {
  getNotifications, countUnreadNotifications, markNotificationsRead, respondInclusion, subscribeNotifications,
  getMyMembership, getMyReservation,
} from '../core/api.js';
import { describeNotification } from '../lib/notifications.js';
import { timeAgo, isOpen } from '../lib/format.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function bellIcon() {
  const icon = document.createElementNS(SVG_NS, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3a1.5 1.5 0 0 0-3 0v1.16A7 7 0 0 0 5 11v5l-2 2v1h18v-1Z');
  path.setAttribute('fill', 'currentColor');
  icon.append(path);
  return icon;
}

// Time em que o usuário ainda pode recusar a inclusão, ou null.
export async function pendingInclusionTeamId() {
  const membership = await getMyMembership();
  return isOpen(membership?.refuse_until) ? membership.team?.id ?? null : null;
}

// Pergunta antes de recusar e diz para onde o jogador vai.
export async function confirmRefusal(teamName) {
  const reservation = await getMyReservation();
  const message = reservation?.team
    ? `Você sai do ${teamName} e volta ao ${reservation.team.name}.`
    : `Você sai do ${teamName} e fica sem time.`;
  return confirmDialog({ title: 'Recusar inclusão', message, confirmLabel: 'Recusar', danger: !reservation?.team });
}

export function renderNotificationItem(n, { pendingTeamId = null, onChange } = {}) {
  const d = describeNotification(n);
  const canRespond = d.canRespond && n.payload?.team_id != null && n.payload.team_id === pendingTeamId;

  let actions = null;
  if (canRespond) {
    const accept = h('button', { class: 'btn btn--primary btn--sm', type: 'button' }, 'Aceitar');
    const refuse = h('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Recusar');
    const respond = async (yes) => {
      accept.disabled = true;
      refuse.disabled = true;
      try {
        const backTo = await respondInclusion(n.payload.team_id, yes);
        showToast(yes ? 'Bem-vindo ao time!' : (backTo ? 'Recusado. Você voltou ao seu time anterior.' : 'Inclusão recusada.'), 'success');
        onChange?.();
      } catch (err) {
        notifyError(err, 'respond-inclusion');
        accept.disabled = false;
        refuse.disabled = false;
      }
    };
    accept.addEventListener('click', () => respond(true));
    refuse.addEventListener('click', async () => {
      try {
        if (await confirmRefusal(n.payload.team_name ?? 'time')) await respond(false);
      } catch (err) {
        notifyError(err, 'refuse-inclusion');
      }
    });
    actions = h('div', { class: 'notif__actions' }, accept, refuse);
  }

  return h('li', { class: `notif${n.read_at ? '' : ' is-unread'}` },
    h('a', { class: 'notif__text', href: d.href }, d.text),
    h('time', { class: 'notif__time', datetime: n.created_at }, timeAgo(n.created_at)),
    actions);
}

export function mountNotificationBell(host, profile) {
  const badge = h('span', { class: 'bell__count', hidden: true });
  const button = h('button', { class: 'bell', type: 'button', 'aria-label': 'Avisos', 'aria-expanded': 'false' }, bellIcon(), badge);
  const list = h('ul', { class: 'notif-list' });
  const panel = h('div', { class: 'bell__panel', hidden: true },
    h('div', { class: 'bell__head' }, h('strong', {}, 'Avisos'), h('a', { href: '/app/notificacoes.html' }, 'Ver todos')),
    list);
  const wrap = h('div', { class: 'bell-wrap' }, button, panel);

  let unread = 0;
  const setCount = (count) => {
    unread = count;
    badge.hidden = count === 0;
    badge.textContent = count > 9 ? '9+' : String(count);
    button.setAttribute('aria-label', count ? `Avisos, ${count} não lidos` : 'Avisos');
  };

  async function load() {
    const [items, pendingTeamId] = await Promise.all([getNotifications({ limit: 10 }), pendingInclusionTeamId()]);
    list.replaceChildren(...(items.length
      ? items.map((n) => renderNotificationItem(n, { pendingTeamId, onChange: () => window.location.reload() }))
      : [h('li', { class: 'muted' }, 'Nenhum aviso ainda.')]));
  }

  async function open() {
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    try {
      await load();
      if (unread) {
        await markNotificationsRead();
        setCount(0);
      }
    } catch (err) {
      notifyError(err, 'bell');
    }
  }

  function close() {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }

  button.addEventListener('click', () => (panel.hidden ? open() : close()));
  document.addEventListener('click', (event) => { if (!wrap.contains(event.target)) close(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); });

  host.append(wrap);
  countUnreadNotifications().then(setCount).catch((err) => console.error('[VarzeaPro:bell]', err));
  subscribeNotifications(profile.id, (n) => {
    setCount(unread + 1);
    showToast(describeNotification(n).text, 'info', 6000);
    if (!panel.hidden) load().catch((err) => notifyError(err, 'bell'));
  });
  return wrap;
}
```

- [ ] **Step 4: Atualizar `assets/js/components/navbar.js`**

Substitua o arquivo inteiro por:
```js
import { h } from './dom.js';
import { signOut } from '../core/auth.js';
import { mountNotificationBell } from './notification-bell.js';

export function renderNavbar({ profile, roles = [] }) {
  const isMaster = roles.some((r) => r.role === 'master');
  const link = (href, label) => h('a', {
    href,
    'aria-current': window.location.pathname === href ? 'page' : null,
  }, label);
  const bellSlot = h('span', { class: 'navbar__bell' });

  const header = h('header', { class: 'navbar' },
    h('a', { class: 'navbar__brand', href: '/app/painel.html' }, h('span', { class: 'brand-mark' }, 'VP'), 'VarzeaPro'),
    h('nav', { class: 'navbar__links', 'aria-label': 'Principal' },
      link('/app/painel.html', 'Painel'),
      link('/app/times.html', 'Times'),
      link('/app/perfil.html', 'Perfil'),
      profile?.username ? link(`/app/jogador.html?u=${encodeURIComponent(profile.username)}`, 'Minha carta') : null,
      isMaster ? link('/app/master.html', 'Master') : null,
      bellSlot,
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => signOut() }, 'Sair')));
  document.body.prepend(header);
  if (profile?.id && profile.onboarding_done) mountNotificationBell(bellSlot, profile);
}
```

- [ ] **Step 5: Acrescentar estilos ao fim de `assets/css/components.css`**

```css
/* Escudo */
.team-crest { display: block; flex: none; object-fit: cover; border-radius: var(--r-sm); }
.team-crest--xs { width: 28px; height: 28px; }
.team-crest--sm { width: 48px; height: 48px; }
.team-crest--md { width: 72px; height: 72px; }
.team-crest--lg { width: 120px; height: 120px; }

/* Lista de times */
.filters { display: grid; gap: var(--s-3); }
@media (min-width: 720px) { .filters { grid-template-columns: 2fr 1fr 1fr auto; align-items: end; } }
.team-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-3); }
.team-card {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: var(--s-3); padding: var(--s-3) var(--s-4);
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-md);
}
.team-card__link { display: flex; align-items: center; gap: var(--s-3); flex: 1; min-width: 0; color: var(--text); text-decoration: none; }
.team-card__link:hover strong { color: var(--neon); }
.team-card__body { display: grid; gap: 2px; min-width: 0; }
.team-card__body strong { font-family: var(--font-display); text-transform: uppercase; letter-spacing: .03em; }
.team-card__body .muted { font-size: .85rem; overflow-wrap: anywhere; }
.team-card__roster { font-size: .8rem; color: var(--text-2); }

/* Página do time */
.team-hero { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-4); }
.team-hero h1 { margin: 0; overflow-wrap: anywhere; }
.roster { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--s-4); justify-items: center; }
.roster li { display: grid; gap: var(--s-2); justify-items: center; text-align: center; }
.roster .pcard--sm { --card-w: 150px; }
.tabs { display: flex; gap: var(--s-2); border-bottom: 1px solid var(--border); overflow-x: auto; }
.tabs button {
  min-height: 44px; padding: var(--s-2) var(--s-3);
  background: none; border: 0; border-bottom: 2px solid transparent;
  color: var(--text-2); font-weight: 600; cursor: pointer;
}
.tabs button[aria-selected='true'] { color: var(--neon); border-bottom-color: var(--neon); }
.manage-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-3); }
.manage-row {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: var(--s-2) var(--s-3); padding-bottom: var(--s-3); border-bottom: 1px solid var(--border);
}
.manage-row__actions { display: flex; flex-wrap: wrap; gap: var(--s-2); }
.invite-code { font-family: var(--font-display); letter-spacing: .12em; font-size: 1.1rem; overflow-wrap: anywhere; }
.color-pair { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-3); }
.field input[type='color'] { padding: 4px; height: 44px; }
.mini-team { display: inline-flex; align-items: center; gap: var(--s-2); color: var(--text); text-decoration: none; font-weight: 600; }
.pending-banner { border-color: var(--gold); }

/* Sino de avisos */
.bell-wrap { position: relative; }
.bell {
  position: relative; display: grid; place-items: center;
  width: 44px; height: 44px; background: none; cursor: pointer;
  border: 1px solid var(--border); border-radius: var(--r-md); color: var(--text-2);
}
.bell:hover, .bell[aria-expanded='true'] { color: var(--neon); border-color: var(--neon); }
.bell svg { width: 20px; height: 20px; }
.bell__count {
  position: absolute; top: -6px; right: -6px;
  display: grid; place-items: center; min-width: 20px; height: 20px; padding: 0 5px;
  border-radius: 10px; background: var(--danger); color: #fff; font-size: .7rem; font-weight: 700;
}
.bell__count[hidden], .bell__panel[hidden] { display: none; }
.bell__panel {
  position: absolute; right: 0; top: calc(100% + 8px); z-index: 20;
  width: min(360px, calc(100vw - 32px)); max-height: 70vh; overflow-y: auto;
  padding: var(--s-4); background: var(--surface);
  border: 1px solid var(--border); border-radius: var(--r-lg); box-shadow: var(--shadow-card);
}
@media (max-width: 600px) {
  .bell__panel { position: fixed; left: 16px; right: 16px; top: 72px; width: auto; }
}
.bell__head { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--s-3); }
.notif-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-3); }
.notif { display: grid; gap: var(--s-1); padding: var(--s-3); border-radius: var(--r-md); background: var(--bg-2); border-left: 3px solid transparent; }
.notif.is-unread { border-left-color: var(--neon); }
.notif__text { color: var(--text); text-decoration: none; font-size: .9rem; }
.notif__text:hover { color: var(--neon); }
.notif__time { font-size: .75rem; color: var(--text-2); }
.notif__actions { display: flex; gap: var(--s-2); margin-top: var(--s-1); }
```

- [ ] **Step 6: Criar `dev/team-preview.html`**

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Prévia de times · VarzeaPro</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
</head>
<body>
  <main class="container page stack">
    <h1>Escudos</h1>
    <div id="crests" class="team-hero"></div>
    <h2>Cards</h2>
    <ul id="cards" class="team-list"></ul>
  </main>
  <script type="module">
    import { renderTeamCrest } from '/assets/js/components/team-crest.js';
    import { renderTeamCard } from '/assets/js/components/team-card.js';

    const teams = [
      { id: 1, slug: 'unidos-fc', name: 'Unidos FC', tag: 'UNI', modality: 'society', neighborhood: 'Pimentas', color_primary: '#00FF87', color_secondary: '#0B0F1A', roster_count: 12, roster_max: 20, my_request_id: null, is_mine: true },
      { id: 2, slug: 'leoes-da-vila', name: 'Leões da Vila', tag: 'LEO', modality: 'campo', neighborhood: '', color_primary: '#F5C542', color_secondary: '#B00020', roster_count: 30, roster_max: 30, my_request_id: null, is_mine: false },
      { id: 3, slug: 'noturno', name: 'Noturno Futsal', tag: 'NOT', modality: 'futsal', neighborhood: 'Centro', color_primary: '#0B0F1A', color_secondary: '#FFFFFF', roster_count: 6, roster_max: 15, my_request_id: 9, is_mine: false },
      { id: 4, slug: 'branco', name: 'Time Branco com nome bem comprido para testar quebra', tag: 'BRA', modality: 'society', neighborhood: 'Vila Galvão', color_primary: '#FFFFFF', color_secondary: '#4DA3FF', roster_count: 3, roster_max: 20, my_request_id: null, is_mine: false },
    ];
    document.querySelector('#crests').append(...['xs', 'sm', 'md', 'lg'].flatMap((size) => teams.map((t) => renderTeamCrest(t, { size }))));
    document.querySelector('#cards').append(...teams.map((t) => renderTeamCard(t, {
      regionName: 'Guarulhos/SP', onRequest: (x) => alert(`pedir ${x.name}`), onCancel: (x) => alert(`cancelar ${x.name}`),
    })));
  </script>
</body>
</html>
```

- [ ] **Step 7: Verificar no navegador**

Run: `npm run dev` e abra `http://localhost:3000/dev/team-preview.html`.
Expected: 16 escudos com a sigla legível em todas as cores; cards com "Seu time", "Elenco cheio" (desativado), "Pedido enviado · cancelar" e "Pedir para entrar"; nada de rolagem horizontal a 375 px (DevTools). Depois abra `http://localhost:3000/app/painel.html` logado e confira o link "Times" e o sino na navbar (o contador só aparece com avisos não lidos).

- [ ] **Step 8: Commit**

```bash
git add assets/js/components/team-crest.js assets/js/components/team-card.js assets/js/components/notification-bell.js assets/js/components/navbar.js assets/css/components.css dev/team-preview.html
git commit -m "feat(ui): add team crest, team card, notification bell and Times link" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
