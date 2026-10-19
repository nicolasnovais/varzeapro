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
      reason = await promptDialog({
        title: 'Recusar pedido', label: 'Motivo (opcional)', confirmLabel: 'Recusar', danger: true, maxLength: 300,
      });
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
