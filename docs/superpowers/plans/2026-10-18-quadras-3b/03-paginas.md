# Fase 3B · Parte 3: páginas (Tarefas 4 a 7)

Leia antes `00-overview.md`. As Tarefas 1 a 3 já estão na `main`, e a migração `0008` está aplicada.

Todas as telas usam o visual da Fundação Neon: `hud-panel`, `brk`, `mono`, `badge`, `chip`, `btn`, `openSheet`, `skeleton`/`emptyState`/`errorState`. Páginas novas seguem o cabeçalho padrão de `app/quadra.html`: as 7 folhas CSS, `shell-early.js` com `blocking="render"`, `<body class="has-shell">`.

---

### Task 4: Pedido de reserva na página da quadra

**Files:**
- Create: `assets/js/components/booking-sheet.js`
- Modify:
  - `assets/js/lib/schedule.js` e `tests/schedule.test.js` (`dayChipLabel`)
  - `assets/js/pages/quadra.js`
  - `assets/css/components.css`

**Interfaces:**
- Consumes:
  - `requestReservation` (Tarefa 3);
  - `PAYMENT_MODES` e `formatSlot` (Tarefa 1);
  - `reservationHref` (Tarefa 1);
  - `openSheet({ title, content, opener })`, de `components/sheet.js`;
  - `translateError(err)`, de `core/errors.js`;
  - `getMyMembership()`, de `core/api.js`.
- Produces:
  - `dayChipLabel(date, today)` em `lib/schedule.js` devolve `'Hoje' | 'Amanhã' | 'Qua 21/10'`.
  - `openBookingSheet({ venue, court, slot, minutes, priceCents, team, opener, onFail })`, onde `slot` é um item de `freeStarts` (`{ start, startsAt, endsAt, isPeak }`).

- [ ] **Step 1: Write the failing test**

Em `tests/schedule.test.js`, acrescente `dayChipLabel` ao import de `../assets/js/lib/schedule.js` e, no fim do arquivo:

```js
test('rótulo do dia nos chips da agenda', () => {
  assert.equal(dayChipLabel('2026-10-14', '2026-10-14'), 'Hoje');
  assert.equal(dayChipLabel('2026-10-15', '2026-10-14'), 'Amanhã');
  assert.equal(dayChipLabel('2026-10-17', '2026-10-14'), 'Sáb 17/10');
  assert.equal(dayChipLabel('2026-10-21', '2026-10-14'), 'Qua 21/10');
});
```

Run: `node --test tests/schedule.test.js`
Expected: FAIL (`dayChipLabel is not a function`).

- [ ] **Step 2: `dayChipLabel` em `assets/js/lib/schedule.js`**

No fim do arquivo, acrescente:

```js
const SHORT_WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// Rótulo dos chips de dia (agenda da quadra e reservas do local).
export function dayChipLabel(date, today) {
  if (date === today) return 'Hoje';
  if (date === addDays(today, 1)) return 'Amanhã';
  const [, month, day] = date.split('-');
  return `${SHORT_WEEKDAYS[weekdayOf(date)]} ${day}/${month}`;
}
```

Run: `node --test tests/schedule.test.js`
Expected: PASS.

- [ ] **Step 3: `assets/js/components/booking-sheet.js`**

```js
import { h } from './dom.js';
import { openSheet } from './sheet.js';
import { requestReservation } from '../core/api.js';
import { translateError } from '../core/errors.js';
import { formatCents, DURATION_LABELS } from '../lib/venue.js';
import { PAYMENT_MODES, formatSlot } from '../lib/reservation.js';
import { reservationHref } from '../lib/url.js';

// Folha de confirmação do pedido de reserva, aberta ao tocar num horário livre.
// O erro aparece dentro da folha: o toast fica atrás do fundo do <dialog>.
export function openBookingSheet({ venue, court, slot, minutes, priceCents, team, opener, onFail }) {
  let mode = 'each';
  const radios = Object.entries(PAYMENT_MODES).map(([value, label]) => h('label', { class: 'radio-card' },
    h('input', { type: 'radio', name: 'payment_mode', value, checked: value === mode, onchange: () => { mode = value; } }),
    h('span', {}, label)));
  const error = h('p', { class: 'field-error', role: 'alert' });
  const submit = h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Pedir reserva');
  const form = h('form', { class: 'stack', novalidate: true },
    h('dl', { class: 'booking-summary' },
      h('dt', {}, 'Local'), h('dd', {}, `${venue.name} · ${court.name}`),
      h('dt', {}, 'Horário'), h('dd', {}, formatSlot(slot.startsAt, minutes)),
      h('dt', {}, 'Duração'), h('dd', {}, DURATION_LABELS[minutes]),
      h('dt', {}, 'Valor'), h('dd', {}, `${formatCents(priceCents)} por jogador${slot.isPeak ? ' (pico)' : ''}`),
      h('dt', {}, 'Time'), h('dd', {}, team.name)),
    h('fieldset', { class: 'fieldset' }, h('legend', {}, 'Quem paga'), radios),
    h('p', { class: 'field-hint' }, 'O pagamento é na chegada, por Pix ou dinheiro, direto para o dono. O pedido fica aguardando a resposta dele.'),
    error,
    submit);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    error.textContent = '';
    try {
      const id = await requestReservation({ courtId: court.id, startsAt: slot.startsAt, minutes, paymentMode: mode });
      window.location.href = `${reservationHref(id)}&novo=1`;
    } catch (err) {
      console.error('[VarzeaPro:request-reservation]', err);
      error.textContent = translateError(err);
      submit.disabled = false;
      onFail?.();
    }
  });

  return openSheet({ title: 'Pedir reserva', content: form, opener });
}
```

- [ ] **Step 4: Ligar na página da quadra (`assets/js/pages/quadra.js`)**

1. **Imports:**
   - Troque `import { getMyRoles, getVenueBySlug, getCourtBusy } from '../core/api.js';` por `import { getMyRoles, getMyMembership, getVenueBySlug, getCourtBusy } from '../core/api.js';`.
   - Acrescente `import { openBookingSheet } from '../components/booking-sheet.js';`.
   - No import de `../lib/schedule.js`, troque `weekdayOf` por `dayChipLabel`. A lista fica `freeStarts, priceFor, saoPauloToday, addDays, dayChipLabel`.
2. **Dados do usuário:** troque as duas linhas

   ```js
   const roles = await getMyRoles();
   shell.setUser({ profile, roles });
   ```

   por:

   ```js
   const [roles, membership] = await Promise.all([getMyRoles(), getMyMembership()]);
   shell.setUser({ profile, roles, membership });
   const canBook = Boolean(membership?.team) && ['captain', 'vice'].includes(membership.role);
   const bookingHint = !membership?.team
     ? 'Entre num time para pedir reserva.'
     : canBook ? 'Toque num horário para pedir a reserva.' : 'Só o capitão ou um vice do time pede reserva.';
   ```

3. **Função antiga:** apague a função `i18nDay` inteira. Em `agenda`, troque `i18nDay(d, today)` por `dayChipLabel(d, today)`. No import de `../lib/venue.js`, tire `WEEKDAY_LABELS`, que só era usado por `i18nDay`.
4. **Horários clicáveis:** em `agenda`, troque o `slots.replaceChildren(...)` que monta a lista de horários livres (o que começa com `free.length ? free.map((s) => h('li', ...`) por:

   ```js
      slots.replaceChildren(...(free.length ? free.map((s) => {
        const price = priceFor(court.prices, minutes, s.isPeak);
        const content = [h('strong', {}, s.start), h('small', {}, formatCents(price)), s.isPeak ? h('small', {}, 'pico') : null];
        if (!canBook) return h('li', { class: `slot${s.isPeak ? ' slot--peak' : ''}` }, content);
        return h('li', { class: `slot slot--pick${s.isPeak ? ' slot--peak' : ''}` },
          h('button', {
            class: 'slot__button', type: 'button',
            'aria-label': `Pedir ${s.start}, ${formatCents(price)} por jogador${s.isPeak ? ', pico' : ''}`,
            onclick: (event) => openBookingSheet({
              venue, court, slot: s, minutes, priceCents: price, team: membership.team, opener: event.currentTarget, onFail: refresh,
            }),
          }, content));
      }) : [h('li', { class: 'muted' }, 'Nenhum horário livre nesse dia.')]));
   ```

5. **Dica:** no `return` de `agenda`, logo antes de `slots`, acrescente `h('p', { class: 'field-hint' }, bookingHint),`.

- [ ] **Step 5: Estilos (`assets/css/components.css`)**

No fim do bloco `/* Busca e página do local */` (depois de `.slot--peak small:last-child { ... }`), acrescente:

```css
.slot--pick { padding: 0; }
.slot__button {
  display: grid; gap: 2px; justify-items: center;
  width: 100%; min-height: 44px; padding: var(--s-2);
  border: 0; background: none; color: inherit; font: inherit; cursor: pointer;
}
.slot--pick:hover, .slot--pick:focus-within { border-color: var(--cyan); box-shadow: var(--glow-cyan); }
.booking-summary { display: grid; grid-template-columns: auto 1fr; gap: var(--s-1) var(--s-3); margin: 0; }
.booking-summary dt { color: var(--text-2); }
.booking-summary dd { margin: 0; font-weight: 600; }
.radio-card {
  display: flex; align-items: center; gap: var(--s-3);
  min-height: 44px; padding: 0 var(--s-3); margin-top: var(--s-2);
  border: 1px solid var(--line); cursor: pointer;
}
.radio-card:has(input:checked) { border-color: var(--cyan); background: rgba(0, 229, 255, .06); }
.radio-card input { width: auto; min-height: auto; accent-color: var(--cyan); }
```

- [ ] **Step 6: Verificar**

Run:

```bash
npm test
node --check assets/js/components/booking-sheet.js
node --check assets/js/pages/quadra.js
```

Expected: PASS e nenhum erro de sintaxe.

O fluxo logado (capitão tocando num horário, a folha abrindo, o pedido criado e o redirecionamento) fica para o checklist do usuário (Tarefa 8). Confira com `grep -n "i18nDay" assets/js/pages/quadra.js` que não sobrou referência à função removida.

- [ ] **Step 7: Commit e entrega**

```bash
git add assets/js/components/booking-sheet.js assets/js/lib/schedule.js assets/js/pages/quadra.js assets/css/components.css tests/schedule.test.js
git commit -m "feat: request a reservation from the court page

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Faça a rotina de entrega. A migração já está confirmada.

---

### Task 5: Página da reserva (`/app/reserva.html`)

**Files:**
- Create: `app/reserva.html`, `assets/js/pages/reserva.js`
- Modify: `assets/css/components.css`

**Interfaces:**
- Consumes:
  - De `core/api.js` (Tarefa 3): `getReservation`, `getReservationRoster`, `getTeamReservationStats`, `answerReservation`, `cancelReservation`, `addReservationGuest` e `removeReservationGuest`.
  - De `lib/reservation.js` (Tarefa 1): `STATUS_LABELS`, `PAYMENT_MODES`, `GUEST_LIMIT`, `isOpenReservation`, `teamCancelState`, `canAnswer` e `formatSlot`.
  - De `components/modal.js`: `confirmDialog({ title, message, confirmLabel, danger })` e `promptDialog({ title, label, confirmLabel, required, danger })`. O prompt devolve o texto, ou `null` se cancelado.
  - Também: `MESSAGES` de `core/errors.js`; `renderTeamCrest`; `skeleton`, `emptyState` e `errorState`; e `icon`.
- Produces: a página que `reservationHref(id)` abre.

- [ ] **Step 1: `app/reserva.html`**

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Reserva · VarzeaPro</title>
  <meta name="description" content="VarzeaPro: sua carta de jogador, seu time e a várzea de Guarulhos num só lugar.">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <meta name="theme-color" content="#05060C">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="apple-touch-icon" href="/assets/img/icons/apple-touch-icon.png">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <link rel="preload" href="/assets/fonts/chakra-petch-700.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/assets/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <link rel="stylesheet" href="/assets/css/hud.css">
  <link rel="stylesheet" href="/assets/css/shell.css">
  <link rel="stylesheet" href="/assets/css/states.css">
  <link rel="stylesheet" href="/assets/css/card.css">
  <script type="module" src="/assets/js/pages/shell-early.js" blocking="render"></script>
  <script type="module" src="/assets/js/pages/reserva.js"></script>
</head>
<body class="has-shell">
  <main id="content" class="container container--text page stack" aria-live="polite"></main>
</body>
</html>
```

- [ ] **Step 2: `assets/js/pages/reserva.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import {
  getMyRoles, getReservation, getReservationRoster, getTeamReservationStats, answerReservation, cancelReservation,
  addReservationGuest, removeReservationGuest,
} from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { renderTeamCrest } from '../components/team-crest.js';
import { confirmDialog, promptDialog } from '../components/modal.js';
import { showToast, notifyError } from '../components/toast.js';
import { skeleton, emptyState, errorState } from '../components/states.js';
import { icon } from '../components/icons.js';
import { MESSAGES } from '../core/errors.js';
import { formatCents, DURATION_LABELS, formatPhone } from '../lib/venue.js';
import { MODALITIES } from '../lib/team.js';
import {
  STATUS_LABELS, PAYMENT_MODES, GUEST_LIMIT, isOpenReservation, teamCancelState, canAnswer, formatSlot,
} from '../lib/reservation.js';
import { teamHref, venueHref } from '../lib/url.js';

boot();
const shell = mountAppShell();

const root = document.querySelector('#content');
root.setAttribute('aria-busy', 'true');
root.replaceChildren(skeleton('panel'), skeleton('list'));

const { profile } = await requireAuth();
await requireOnboarding(profile);
const roles = await getMyRoles();
shell.setUser({ profile, roles });

const params = new URLSearchParams(window.location.search);
const reservationId = Number(params.get('id')) || null;
const STATUS_BADGE = {
  pending: 'badge--pending', confirmed: 'badge--approved', rejected: 'badge--rejected', cancelled_team: 'badge--rejected',
  cancelled_owner: 'badge--rejected', no_show: 'badge--rejected', completed: 'badge--draft',
};
const ROLE_BADGE = { captain: 'Capitão', vice: 'Vice', player: 'Elenco' };

async function load() {
  const res = reservationId ? await getReservation(reservationId) : null;
  if (!res) return { res: null };
  const roster = await getReservationRoster(reservationId);
  const me = roster.find((p) => p.profile_id === profile.id);
  const isStaff = me?.origin === 'team' && ['captain', 'vice'].includes(me.role);
  const isOwner = res.court?.venue?.owner_id === profile.id;
  const stats = isOwner && canAnswer(res) ? await getTeamReservationStats(res.team_id) : null;
  return { res, roster, isStaff, isOwner, stats };
}

async function act(fn, message, button = null) {
  if (button) button.disabled = true;
  try {
    await fn();
    showToast(message, 'success');
    await refresh();
  } catch (err) {
    notifyError(err, 'reservation');
    if (button) button.disabled = false;
  }
}

function summary({ res }) {
  const venue = res.court?.venue;
  return h('section', { class: 'hud-panel brk stack' },
    h('div', { class: 'hud-panel__head' },
      h('h1', { class: 'reservation__title' }, venue?.name ?? 'Reserva'),
      h('span', { class: `badge ${STATUS_BADGE[res.status] ?? ''}` }, STATUS_LABELS[res.status] ?? res.status)),
    h('p', { class: 'mono reservation__slot' }, formatSlot(res.starts_at, res.minutes)),
    h('dl', { class: 'detail-list' },
      h('dt', {}, 'Quadra'),
      h('dd', {}, [res.court?.name, MODALITIES[res.court?.modality]?.label].filter(Boolean).join(' · ') || '—'),
      h('dt', {}, 'Duração'), h('dd', {}, DURATION_LABELS[res.minutes]),
      h('dt', {}, 'Valor'), h('dd', {}, `${formatCents(res.price_cents)} por jogador${res.is_peak ? ' (pico)' : ''}`),
      h('dt', {}, 'Pagamento'), h('dd', {}, `${PAYMENT_MODES[res.payment_mode]}. Na chegada, por Pix ou dinheiro.`),
      h('dt', {}, 'Time'),
      h('dd', {}, res.team
        ? h('a', { class: 'mini-team', href: teamHref(res.team.slug) }, renderTeamCrest(res.team, { size: 'xs' }), res.team.name)
        : '—')),
    res.status_reason ? h('p', { class: 'venue-status__note' }, `Motivo: ${res.status_reason}`) : null,
    venue ? h('div', { class: 'venue-actions' },
      h('a', { class: 'btn btn--secondary btn--sm', href: venueHref(venue.slug) }, 'Ver a quadra'),
      venue.phone ? h('a', { class: 'btn btn--ghost btn--sm', href: `tel:+55${venue.phone}` }, formatPhone(venue.phone)) : null)
      : null);
}

function actionsSection({ res, isStaff, isOwner, stats }) {
  const items = [];
  if (isOwner && canAnswer(res)) {
    if (stats) items.push(h('p', { class: 'mono' }, `HISTÓRICO DO TIME (180 DIAS): ${stats.completed} JOGOS · ${stats.no_show} FALTAS`));
    items.push(h('div', { class: 'manage-row__actions' },
      h('button', {
        class: 'btn btn--primary', type: 'button',
        onclick: (event) => act(() => answerReservation(res.id, true, null), 'Reserva confirmada.', event.currentTarget),
      }, 'Aceitar'),
      h('button', {
        class: 'btn btn--ghost', type: 'button',
        onclick: async (event) => {
          const button = event.currentTarget;
          const reason = await promptDialog({ title: 'Recusar pedido', label: 'Motivo (opcional)', confirmLabel: 'Recusar', danger: true });
          if (reason !== null) act(() => answerReservation(res.id, false, reason || null), 'Pedido recusado.', button);
        },
      }, 'Recusar')));
  }
  // O banco trata quem é capitão ou vice do time como "time", mesmo sendo o dono.
  if (isStaff) {
    const state = teamCancelState(res);
    const label = res.status === 'pending' ? 'Retirar pedido' : 'Cancelar reserva';
    if (state === 'ok') {
      items.push(h('button', {
        class: 'btn btn--danger', type: 'button',
        onclick: async (event) => {
          const button = event.currentTarget;
          const ok = await confirmDialog({ title: label, message: 'O dono da quadra vai ser avisado.', confirmLabel: label, danger: true });
          if (ok) act(() => cancelReservation(res.id, null), res.status === 'pending' ? 'Pedido retirado.' : 'Reserva cancelada.', button);
        },
      }, label));
    }
    if (state === 'too_late') items.push(h('p', { class: 'field-hint' }, MESSAGES.VP_CANCEL_TOO_LATE));
  } else if (isOwner && res.status === 'confirmed' && isOpenReservation(res)) {
    items.push(h('button', {
      class: 'btn btn--danger', type: 'button',
      onclick: async (event) => {
        const button = event.currentTarget;
        const reason = await promptDialog({
          title: 'Cancelar reserva', label: 'Motivo (o time vai ver)', confirmLabel: 'Cancelar reserva', required: true, danger: true,
        });
        if (reason) act(() => cancelReservation(res.id, reason), 'Reserva cancelada.', button);
      },
    }, 'Cancelar reserva'));
  }
  if (!items.length) return null;
  return h('section', { class: 'panel stack' }, h('h2', {}, 'Ações'), ...items);
}

function guestForm(res) {
  const input = h('input', {
    id: 'f-guest', name: 'username', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '21',
    placeholder: '@username',
  });
  const button = h('button', { class: 'btn btn--secondary', type: 'submit' }, 'Adicionar');
  const form = h('form', { class: 'inline-form', novalidate: true },
    h('label', { class: 'visually-hidden', for: 'f-guest' }, 'Convidado (@username)'), input, button);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const username = input.value.trim();
    if (username) act(() => addReservationGuest(res.id, username), 'Convidado na lista.', button);
  });
  return h('div', { class: 'stack' }, h('p', { class: 'field-hint' }, `Convidados precisam ter conta no app. Até ${GUEST_LIMIT} por reserva.`), form);
}

function rosterSection({ res, roster, isStaff }) {
  const teamCount = roster.filter((p) => p.origin === 'team').length;
  const guestCount = roster.length - teamCount;
  const open = isOpenReservation(res);
  const row = (p) => h('li', { class: 'roster-row' },
    h('img', {
      class: 'roster-row__avatar', src: p.avatar_url || '/assets/img/avatar-placeholder.svg', alt: '',
      referrerpolicy: 'no-referrer', loading: 'lazy',
    }),
    h('span', { class: 'roster-row__name' }, h('strong', {}, p.nickname ?? p.username), h('small', { class: 'muted' }, `@${p.username}`)),
    h('span', { class: 'badge' }, p.origin === 'guest' ? 'Convidado' : (ROLE_BADGE[p.role] ?? 'Elenco')),
    isStaff && open && p.origin === 'guest'
      ? h('button', {
        class: 'btn btn--ghost btn--sm', type: 'button', 'aria-label': `Remover @${p.username} da lista`,
        onclick: (event) => act(() => removeReservationGuest(res.id, p.profile_id), 'Convidado removido.', event.currentTarget),
      }, 'Remover')
      : null);
  return h('section', { class: 'panel stack', 'aria-labelledby': 'roster-title' },
    h('div', { class: 'hud-panel__head' },
      h('h2', { class: 'hud-panel__title', id: 'roster-title' }, 'Lista'),
      h('span', { class: 'hud-panel__meta' }, `${teamCount} do elenco · ${guestCount}/${GUEST_LIMIT} convidados`)),
    h('ul', { class: 'roster-list' }, roster.map(row)),
    isStaff && open && guestCount < GUEST_LIMIT ? guestForm(res) : null);
}

async function refresh() {
  try {
    const ctx = await load();
    root.removeAttribute('aria-busy');
    if (!ctx.res) {
      document.title = 'Reserva não encontrada · VarzeaPro';
      root.replaceChildren(h('div', { class: 'panel' }, emptyState({
        icon: icon('court'), title: 'Reserva não encontrada',
        text: 'O link pode estar errado ou você não faz parte desta reserva.',
        action: { label: 'Ver quadras', href: '/app/quadras.html' },
      })));
      return;
    }
    document.title = `Reserva · ${ctx.res.court?.venue?.name ?? 'VarzeaPro'}`;
    root.replaceChildren(...[summary(ctx), actionsSection(ctx), rosterSection(ctx)].filter(Boolean));
  } catch (err) {
    console.error('[VarzeaPro:reservation-load]', err);
    root.removeAttribute('aria-busy');
    root.replaceChildren(errorState({ error: err, onRetry: () => refresh() }));
  }
}

await refresh();
if (params.get('novo') === '1') {
  showToast('Pedido enviado! O dono da quadra vai responder.', 'achievement', 6000);
  history.replaceState(null, '', `/app/reserva.html?id=${reservationId}`);
}
```

- [ ] **Step 3: Estilos (`assets/css/components.css`)**

No fim do arquivo, acrescente:

```css
/* Reserva */
.reservation__title { margin: 0; font-size: clamp(1.3rem, 5vw, 1.8rem); overflow-wrap: anywhere; }
.reservation__slot { margin: 0; font-size: .9rem; }
.roster-list { list-style: none; margin: 0; padding: 0; display: grid; }
.roster-row {
  display: flex; align-items: center; gap: var(--s-3);
  min-height: 56px; padding: var(--s-2) 0;
  border-bottom: 1px dashed rgba(0, 229, 255, .15);
}
.roster-row__avatar { flex: none; width: 40px; height: 40px; border-radius: 50%; object-fit: cover; background: var(--bg-2); }
.roster-row__name { flex: 1; min-width: 0; display: grid; overflow-wrap: anywhere; }
```

- [ ] **Step 4: Verificar**

Run:

```bash
npm test
node --check assets/js/pages/reserva.js
```

Expected: PASS e nenhum erro.

Sem login, abra https://varzeapro.vercel.app/app/reserva.html?id=1 depois da entrega. A página leva ao login, sem erro de CSP no console.

- [ ] **Step 5: Commit e entrega**

```bash
git add app/reserva.html assets/js/pages/reserva.js assets/css/components.css
git commit -m "feat: add reservation page with roster, guests and actions

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Faça a rotina de entrega.

---

### Task 6: Reservas do dia na gestão do local

**Files:**
- Create: `assets/js/components/venue-reservations.js`
- Modify: `assets/js/pages/local.js` (função `render`), `assets/css/components.css`

**Interfaces:**
- Consumes:
  - `getVenueReservations` e `answerReservation` (Tarefa 3);
  - `STATUS_LABELS`, `canAnswer` e `formatTimeRange` (Tarefa 1);
  - `dayChipLabel`, `saoPauloToday` e `addDays` de `lib/schedule.js`;
  - `reservationHref`;
  - `promptDialog`.
- Produces: `createVenueReservations({ venue })` devolve um `HTMLElement` (seção "Reservas").

- [ ] **Step 1: `assets/js/components/venue-reservations.js`**

```js
import { h } from './dom.js';
import { icon } from './icons.js';
import { promptDialog } from './modal.js';
import { emptyState } from './states.js';
import { showToast, notifyError } from './toast.js';
import { getVenueReservations, answerReservation } from '../core/api.js';
import { STATUS_LABELS, canAnswer, formatTimeRange } from '../lib/reservation.js';
import { saoPauloToday, addDays, dayChipLabel } from '../lib/schedule.js';
import { reservationHref } from '../lib/url.js';

const DAYS = 7;

// Reservas do local dia a dia, com aceite e recusa dos pedidos (gestão do dono).
export function createVenueReservations({ venue }) {
  const today = saoPauloToday();
  const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i));
  let day = today;
  let seq = 0;
  const list = h('ul', { class: 'venue-res-list', 'aria-live': 'polite' });
  const dayButtons = days.map((d) => h('button', {
    class: 'chip', type: 'button', 'aria-pressed': String(d === day),
    onclick: () => { day = d; refresh(); },
  }, dayChipLabel(d, today)));

  async function answer(r, accept, button) {
    let reason = null;
    if (!accept) {
      reason = await promptDialog({ title: 'Recusar pedido', label: 'Motivo (opcional)', confirmLabel: 'Recusar', danger: true });
      if (reason === null) return;
    }
    button.disabled = true;
    try {
      await answerReservation(r.id, accept, reason || null);
      showToast(accept ? 'Reserva confirmada.' : 'Pedido recusado.', 'success');
      refresh();
    } catch (err) {
      notifyError(err, 'answer-reservation');
      button.disabled = false;
    }
  }

  function item(r) {
    return h('li', { class: `venue-res${r.status === 'pending' ? ' is-pending' : ''}` },
      h('a', { class: 'venue-res__link', href: reservationHref(r.id) },
        h('span', { class: 'mono' }, formatTimeRange(r.starts_at, r.minutes)),
        h('strong', {}, r.team ? `${r.team.tag} · ${r.team.name}` : 'Time'),
        h('small', { class: 'muted' }, `${r.court.name} · ${STATUS_LABELS[r.status] ?? r.status}`)),
      canAnswer(r)
        ? h('div', { class: 'manage-row__actions' },
          h('button', { class: 'btn btn--primary btn--sm', type: 'button', onclick: (event) => answer(r, true, event.currentTarget) }, 'Aceitar'),
          h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: (event) => answer(r, false, event.currentTarget) }, 'Recusar'))
        : null);
  }

  async function refresh() {
    const mine = ++seq;
    dayButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(days[i] === day)));
    list.replaceChildren(h('li', { class: 'muted' }, 'Carregando...'));
    try {
      const from = new Date(`${day}T00:00:00-03:00`).toISOString();
      const to = new Date(`${addDays(day, 1)}T00:00:00-03:00`).toISOString();
      const rows = await getVenueReservations(venue.id, from, to);
      if (mine !== seq) return;
      list.replaceChildren(...(rows.length
        ? rows.map(item)
        : [h('li', {}, emptyState({ icon: icon('court'), title: 'Nenhuma reserva nesse dia' }))]));
    } catch (err) {
      if (mine !== seq) return;
      list.replaceChildren(h('li', { class: 'muted' }, 'Não deu para carregar as reservas. Tente de novo.'));
      notifyError(err, 'venue-reservations');
    }
  }

  refresh();
  return h('section', { class: 'panel stack', 'aria-labelledby': 'venue-res-title' },
    h('h2', { id: 'venue-res-title' }, 'Reservas'),
    h('div', { class: 'chips day-chips' }, dayButtons),
    list);
}
```

- [ ] **Step 2: Ligar em `assets/js/pages/local.js`**

1. Acrescente o import `import { createVenueReservations } from '../components/venue-reservations.js';`.
2. Troque a função `render` inteira por:

   ```js
   function render() {
     renderToken += 1;
     root.replaceChildren(...[
       statusPanel(),
       ['approved', 'suspended'].includes(venue.status) ? createVenueReservations({ venue }) : null,
       addressSection(),
       photosSection(),
       pixSection(),
       createVenueCourts({ venue, onChange: reload }),
       operatorsSection(),
     ].filter(Boolean));
   }
   ```

- [ ] **Step 3: Estilos (`assets/css/components.css`)**

No fim do arquivo, acrescente:

```css
/* Reservas do local e do jogador */
.venue-res-list, .my-res-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-1); }
.venue-res {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--s-2);
  border-bottom: 1px dashed rgba(0, 229, 255, .15);
}
.venue-res.is-pending { border-left: 3px solid var(--magenta); padding-left: var(--s-2); }
.venue-res__link, .my-res {
  display: grid; gap: 2px; flex: 1 1 200px; min-width: 0; min-height: 44px; padding: var(--s-2) 0;
  color: var(--text); text-decoration: none;
}
.venue-res__link:hover strong, .my-res:hover strong { color: var(--cyan); }
.my-res { border-bottom: 1px dashed rgba(0, 229, 255, .15); }
```

- [ ] **Step 4: Verificar**

Run:

```bash
npm test
node --check assets/js/components/venue-reservations.js
node --check assets/js/pages/local.js
```

Expected: PASS e nenhum erro.

- [ ] **Step 5: Commit e entrega**

```bash
git add assets/js/components/venue-reservations.js assets/js/pages/local.js assets/css/components.css
git commit -m "feat: show daily reservations with accept and reject on venue page

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Faça a rotina de entrega.

---

### Task 7: "Minhas reservas" no Painel

**Files:**
- Modify:
  - `app/painel.html`
  - `assets/js/components/painel-view.js`
  - `assets/js/pages/painel.js`
- Teste local (ignorado pelo git): `scratch-painel.html`, criado na Fundação Neon. Se não existir, crie-o como na Tarefa 10 daquele plano: `docs/superpowers/plans/2026-10-18-fundacao-neon/05-painel-e-entrega.md`, Step 5.

**Interfaces:**
- Consumes: `getMyUpcomingReservations` (Tarefa 3); `formatSlot`, `STATUS_LABELS` e `reservationHref` (Tarefa 1); `emptyState` e `icon`.
- Produces: `reservationsView({ reservations, canBook })` em `painel-view.js` devolve um `HTMLElement`.

- [ ] **Step 1: Slot no HTML**

Em `app/painel.html`, logo depois de `<div id="my-team" aria-busy="true"></div>`, acrescente:

```html
        <div id="my-reservations" aria-busy="true"></div>
```

- [ ] **Step 2: `reservationsView` em `assets/js/components/painel-view.js`**

1. Acrescente aos imports:

   ```js
   import { STATUS_LABELS, formatSlot } from '../lib/reservation.js';
   ```

2. Troque `import { teamHref } from '../lib/url.js';` por `import { teamHref, reservationHref } from '../lib/url.js';`.
3. No fim do arquivo, acrescente:

   ```js
   export function reservationsView({ reservations, canBook }) {
     const head = h('div', { class: 'hud-panel__head' },
       h('h2', { class: 'hud-panel__title' }, 'Minhas reservas'),
       reservations.length ? h('span', { class: 'hud-panel__meta' }, String(reservations.length)) : null);
     if (!reservations.length) {
       return h('section', { class: 'hud-panel brk' }, head, emptyState({
         icon: icon('court'),
         title: 'Nenhuma reserva marcada',
         text: canBook ? 'Escolha uma quadra e peça um horário para o seu time.' : 'Quando o seu time reservar uma quadra, ela aparece aqui.',
         action: { label: canBook ? 'Reservar quadra' : 'Ver quadras', href: '/app/quadras.html' },
       }));
     }
     return h('section', { class: 'hud-panel brk' }, head,
       h('ul', { class: 'my-res-list' }, reservations.map((r) => h('li', {},
         h('a', { class: 'my-res', href: reservationHref(r.id) },
           h('span', { class: 'mono' }, formatSlot(r.starts_at, r.minutes)),
           h('strong', {}, `${r.venue_name} · ${r.court_name}`),
           h('small', { class: 'muted' },
             `${r.origin === 'guest' ? `Convidado do ${r.team_name}` : r.team_name} · ${STATUS_LABELS[r.status] ?? r.status}`))))));
   }
   ```

- [ ] **Step 3: Ligar em `assets/js/pages/painel.js`**

1. **Imports:**
   - Troque `import { getMyRoles, getMyMembership, getRegions } from '../core/api.js';` por `import { getMyRoles, getMyMembership, getRegions, getMyUpcomingReservations } from '../core/api.js';`.
   - No import de `../components/painel-view.js`, acrescente `reservationsView`.
2. **Slot:** no objeto `slots`, acrescente `reservations: document.querySelector('#my-reservations'),` e, logo abaixo das outras linhas `.append(skeleton(...))`, acrescente `slots.reservations.append(skeleton('list'));`.
3. **Dados:** troque a declaração e a busca dos dados:

   ```js
   let roles;
   let membership;
   let regions;
   ```

   e

   ```js
     [roles, membership, regions] = await Promise.all([getMyRoles(), getMyMembership(), getRegions()]);
   ```

   por:

   ```js
   let roles;
   let membership;
   let regions;
   let reservations;
   ```

   e

   ```js
     [roles, membership, regions, reservations] = await Promise.all([
       getMyRoles(), getMyMembership(), getRegions(), getMyUpcomingReservations(),
     ]);
   ```

4. **Bloco novo:** no fim do arquivo, depois de `fill(slots.team, teamView({ membership }));`, acrescente:

   ```js
   const canBook = Boolean(membership?.team) && ['captain', 'vice'].includes(membership.role);
   fill(slots.reservations, reservationsView({ reservations, canBook }));
   ```

O caminho de erro (`catch`) já esvazia todos os `slots` com `Object.values(slots)`, então o slot novo é coberto sem mudança.

- [ ] **Step 4: Prévia local**

Em `scratch-painel.html`:
- Acrescente `<div id="my-reservations"></div>` depois de `<div id="my-team"></div>`.
- No script, importe `reservationsView`.
- No fim, acrescente:

```js
    put('#my-reservations', reservationsView({ canBook: !noTeam, reservations: noTeam ? [] : [
      { id: 1, starts_at: new Date(Date.now() + 2 * 86400000).toISOString(), minutes: 60, status: 'confirmed',
        court_name: 'Campo 1', venue_name: 'Arena Teste', venue_slug: 'arena-teste', team_name: 'Unidos da Vila', origin: 'team' },
      { id: 2, starts_at: new Date(Date.now() + 5 * 86400000).toISOString(), minutes: 90, status: 'pending',
        court_name: 'Society', venue_name: 'CT do Cabuçu', venue_slug: 'ct-cabucu', team_name: 'Vila FC', origin: 'guest' },
    ] }));
```

Rode `npm run dev` e tire os prints:
- `http://localhost:3000/scratch-painel.html` a 1280 px;
- `scratch-375.html` a 375 px, com as molduras `/scratch-painel.html` e `/scratch-painel.html?semtime=1`.

Encerre só o processo do servidor que você abriu.

Leia os PNG e confira:
- **Com time:** o bloco "// Minhas reservas" com 2 itens: horário em mono, local e quadra, e "Convidado do Vila FC · Aguardando o dono" no segundo.
- **`?semtime=1`:** o estado vazio "Nenhuma reserva marcada" com o botão "Ver quadras".
- **375 px:** nenhuma rolagem horizontal.

- [ ] **Step 5: Verificar e commitar**

Run:

```bash
npm test
node --check assets/js/components/painel-view.js
node --check assets/js/pages/painel.js
```

Expected: PASS e nenhum erro.

```bash
git add app/painel.html assets/js/components/painel-view.js assets/js/pages/painel.js
git commit -m "feat: show upcoming reservations on the dashboard

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Faça a rotina de entrega.
