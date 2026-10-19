import { h } from './dom.js';
import { openSheet } from './sheet.js';
import { requestReservation, requestReservationAs } from '../core/api.js';
import { translateError } from '../core/errors.js';
import { formatCents, DURATION_LABELS } from '../lib/venue.js';
import { PAYMENT_MODES, formatSlot } from '../lib/reservation.js';
import { useGodBooking } from '../lib/god.js';
import { reservationHref } from '../lib/url.js';

// Folha de confirmação do pedido de reserva, aberta ao tocar num horário livre.
// O erro aparece dentro da folha: o toast fica atrás do fundo do <dialog>.
export function openBookingSheet({ venue, court, slot, minutes, priceCents, team, teams = null, ownStaff = false, opener, onFail }) {
  let mode = 'each';
  const radios = Object.entries(PAYMENT_MODES).map(([value, label]) => h('label', { class: 'radio-card' },
    h('input', { type: 'radio', name: 'payment_mode', value, checked: value === mode, onchange: () => { mode = value; } }),
    h('span', {}, label)));
  const error = h('p', { class: 'field-error', role: 'alert' });
  const submit = h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Pedir reserva');
  const teamSelect = teams
    ? h('select', { class: 'input is-god', 'aria-label': 'Time da reserva' },
      teams.map((t) => h('option', { value: String(t.id), selected: t.id === team?.id }, t.name)))
    : null;
  const form = h('form', { class: 'stack', novalidate: true },
    h('dl', { class: 'booking-summary' },
      h('dt', {}, 'Local'), h('dd', {}, `${venue.name} · ${court.name}`),
      h('dt', {}, 'Horário'), h('dd', {}, formatSlot(slot.startsAt, minutes)),
      h('dt', {}, 'Duração'), h('dd', {}, DURATION_LABELS[minutes]),
      h('dt', {}, 'Valor'), h('dd', {}, `${formatCents(priceCents)} por jogador${slot.isPeak ? ' (pico)' : ''}`),
      h('dt', {}, 'Time'), h('dd', {}, teams ? teamSelect : team.name)),
    h('fieldset', { class: 'fieldset' }, h('legend', {}, 'Quem paga'), radios),
    h('p', { class: 'field-hint' }, 'O pagamento é na chegada, por Pix ou dinheiro, direto para o dono. O pedido fica aguardando a resposta dele.'),
    error,
    submit);

  if (teams && !teams.length) {
    submit.disabled = true;
    error.textContent = 'Nenhum time disponível.';
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    error.textContent = '';
    try {
      const payload = { courtId: court.id, startsAt: slot.startsAt, minutes, paymentMode: mode };
      const teamId = teams ? Number(teamSelect.value) : null;
      const asGod = teams && useGodBooking({ selectedTeamId: teamId, ownTeamId: team?.id, ownStaff, startsAt: slot.startsAt });
      const id = asGod
        ? await requestReservationAs({ ...payload, teamId })
        : await requestReservation(payload);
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
