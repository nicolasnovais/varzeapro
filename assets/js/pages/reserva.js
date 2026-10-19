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
import { isGod, GOD_CONFIRM } from '../lib/god.js';
import { MESSAGES } from '../core/errors.js';
import { formatCents, DURATION_LABELS, formatPhone } from '../lib/venue.js';
import { MODALITIES } from '../lib/team.js';
import {
  STATUS_LABELS, PAYMENT_MODES, GUEST_LIMIT, isOpenReservation, teamCancelState, canAnswer, formatSlot,
} from '../lib/reservation.js';
import { teamHref, venueHref } from '../lib/url.js';
import { attachPlayerSearch } from '../components/player-search.js';

boot();
const shell = mountAppShell();

const root = document.querySelector('#content');
root.setAttribute('aria-busy', 'true');
root.replaceChildren(skeleton('panel'), skeleton('list'));

const { profile } = await requireAuth();
await requireOnboarding(profile);
const roles = await getMyRoles();
shell.setUser({ profile, roles });
const god = isGod(roles, profile);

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
  const asOwner = isOwner || god;
  const stats = asOwner && canAnswer(res) ? await getTeamReservationStats(res.team_id) : null;
  return { res, roster, isStaff, isOwner, asOwner, stats };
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

function actionsSection({ res, isStaff, isOwner, asOwner, stats }) {
  const items = [];
  if (asOwner && canAnswer(res)) {
    const godClass = isOwner ? '' : ' is-god';
    if (stats) items.push(h('p', { class: 'mono' }, `HISTÓRICO DO TIME (180 DIAS): ${stats.completed} JOGOS · ${stats.no_show} FALTAS`));
    items.push(h('div', { class: 'manage-row__actions' },
      h('button', {
        class: `btn btn--primary${godClass}`, type: 'button',
        onclick: (event) => act(() => answerReservation(res.id, true, null), 'Reserva confirmada.', event.currentTarget),
      }, 'Aceitar'),
      h('button', {
        class: `btn btn--ghost${godClass}`, type: 'button',
        onclick: async (event) => {
          const button = event.currentTarget;
          const reason = await promptDialog({
            title: 'Recusar pedido', label: 'Motivo (opcional)', confirmLabel: 'Recusar', danger: true, maxLength: 300,
          });
          if (reason !== null) act(() => answerReservation(res.id, false, reason || null), 'Pedido recusado.', button);
        },
      }, 'Recusar')));
  }
  // O banco trata quem é capitão ou vice do time como "time", mesmo sendo o dono.
  if (isStaff) {
    const state = teamCancelState(res, new Date(), { god });
    const godOnly = god && teamCancelState(res) === 'too_late';
    const label = res.status === 'pending' ? 'Retirar pedido' : 'Cancelar reserva';
    if (state === 'ok') {
      items.push(h('button', {
        class: `btn btn--danger${godOnly ? ' is-god' : ''}`, type: 'button',
        onclick: async (event) => {
          const button = event.currentTarget;
          const ok = await confirmDialog({ title: label, message: godOnly ? `O dono da quadra vai ser avisado. ${GOD_CONFIRM}` : 'O dono da quadra vai ser avisado.', confirmLabel: label, danger: true });
          if (ok) act(() => cancelReservation(res.id, null), res.status === 'pending' ? 'Pedido retirado.' : 'Reserva cancelada.', button);
        },
      }, label));
    }
    if (state === 'too_late') items.push(h('p', { class: 'field-hint' }, MESSAGES.VP_CANCEL_TOO_LATE));
  } else if (asOwner && res.status === 'confirmed' && isOpenReservation(res)) {
    items.push(h('button', {
      class: `btn btn--danger${isOwner ? '' : ' is-god'}`, type: 'button',
      onclick: async (event) => {
        const button = event.currentTarget;
        const reason = await promptDialog({
          title: 'Cancelar reserva', label: isOwner ? 'Motivo (o time vai ver)' : `Motivo (o time vai ver). ${GOD_CONFIRM}`, confirmLabel: 'Cancelar reserva',
          required: true, danger: true, maxLength: 300,
        });
        if (reason) act(() => cancelReservation(res.id, reason), 'Reserva cancelada.', button);
      },
    }, 'Cancelar reserva'));
  }
  if (!items.length) return null;
  return h('section', { class: 'panel stack' }, h('h2', {}, 'Ações'), ...items);
}

function guestForm(res, godGuest = false) {
  const input = h('input', {
    id: 'f-guest', name: 'username', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '21',
    placeholder: '@username',
  });
  const button = h('button', { class: 'btn btn--secondary', type: 'submit' }, 'Adicionar');
  const form = h('form', { class: `inline-form${godGuest ? ' is-god' : ''}`, novalidate: true },
    h('label', { class: 'visually-hidden', for: 'f-guest' }, 'Convidado (@username)'), input, button);
  attachPlayerSearch(input);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const username = input.value.trim();
    if (username) act(() => addReservationGuest(res.id, username), 'Convidado na lista.', button);
  });
  return h('div', { class: 'stack' }, h('p', { class: 'field-hint' }, `Convidados precisam ter conta no app. Até ${GUEST_LIMIT} por reserva.`), form);
}

function rosterSection({ res, roster, isStaff }) {
  const godGuest = god && !isStaff;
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
    (isStaff || god) && open && p.origin === 'guest'
      ? h('button', {
        class: `btn btn--ghost btn--sm${godGuest ? ' is-god' : ''}`, type: 'button', 'aria-label': `Remover @${p.username} da lista`,
        onclick: (event) => act(() => removeReservationGuest(res.id, p.profile_id), 'Convidado removido.', event.currentTarget),
      }, 'Remover')
      : null);
  return h('section', { class: 'panel stack', 'aria-labelledby': 'roster-title' },
    h('div', { class: 'hud-panel__head' },
      h('h2', { class: 'hud-panel__title', id: 'roster-title' }, 'Lista'),
      h('span', { class: 'hud-panel__meta' }, `${teamCount} do elenco · ${guestCount}/${GUEST_LIMIT} convidados`)),
    h('ul', { class: 'roster-list' }, roster.map(row)),
    (isStaff || god) && open && guestCount < GUEST_LIMIT ? guestForm(res, godGuest) : null);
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
