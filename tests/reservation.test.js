import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANCEL_LIMIT_HOURS, GUEST_LIMIT, PAYMENT_MODES, STATUS_LABELS,
  isOpenReservation, teamCancelState, canAnswer, formatSlot, formatTimeRange,
} from '../assets/js/lib/reservation.js';

const NOW = new Date('2026-10-20T12:00:00-03:00');
const res = (status, startsAt, minutes = 60) => {
  const start = new Date(startsAt);
  return { status, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + minutes * 60000).toISOString() };
};

test('constantes da spec', () => {
  assert.equal(CANCEL_LIMIT_HOURS, 24);
  assert.equal(GUEST_LIMIT, 10);
  assert.deepEqual(Object.keys(PAYMENT_MODES), ['each', 'captain']);
  assert.deepEqual(Object.keys(STATUS_LABELS),
    ['pending', 'confirmed', 'rejected', 'cancelled_team', 'cancelled_owner', 'no_show', 'completed']);
});

test('reserva aberta: pendente antes do início, confirmada antes do fim', () => {
  assert.equal(isOpenReservation(res('pending', '2026-10-21T19:00:00-03:00'), NOW), true);
  assert.equal(isOpenReservation(res('pending', '2026-10-20T11:30:00-03:00'), NOW), false, 'pendente com início passado');
  assert.equal(isOpenReservation(res('confirmed', '2026-10-20T11:30:00-03:00'), NOW), true, 'confirmada em andamento');
  assert.equal(isOpenReservation(res('confirmed', '2026-10-20T10:00:00-03:00'), NOW), false, 'confirmada encerrada');
  assert.equal(isOpenReservation(res('rejected', '2026-10-21T19:00:00-03:00'), NOW), false);
});

test('time cancela confirmada só até 24 h antes; pendente até o início', () => {
  assert.equal(teamCancelState(res('confirmed', '2026-10-21T12:00:00-03:00'), NOW), 'ok', 'exatamente 24 h');
  assert.equal(teamCancelState(res('confirmed', '2026-10-21T11:30:00-03:00'), NOW), 'too_late');
  assert.equal(teamCancelState(res('pending', '2026-10-20T13:00:00-03:00'), NOW), 'ok');
  assert.equal(teamCancelState(res('pending', '2026-10-20T11:00:00-03:00'), NOW), 'closed');
  assert.equal(teamCancelState(res('cancelled_owner', '2026-10-22T19:00:00-03:00'), NOW), 'closed');
});

test('dono responde só pedido pendente com início no futuro', () => {
  assert.equal(canAnswer(res('pending', '2026-10-20T12:30:00-03:00'), NOW), true);
  assert.equal(canAnswer(res('pending', '2026-10-20T12:00:00-03:00'), NOW), false);
  assert.equal(canAnswer(res('confirmed', '2026-10-21T19:00:00-03:00'), NOW), false);
});

test('horário no fuso de São Paulo, independente do fuso do aparelho', () => {
  assert.equal(formatSlot('2026-10-21T22:00:00Z', 60), 'qua, 21/10 · 19h00–20h00');
  assert.equal(formatSlot('2026-10-24T01:30:00Z', 90), 'sex, 23/10 · 22h30–00h00');
  assert.equal(formatSlot('2026-11-01T11:00:00Z', 120), 'dom, 01/11 · 08h00–10h00');
  assert.equal(formatTimeRange('2026-10-21T22:00:00Z', 90), '19h00–20h30');
});

test('teamCancelState: Deus não tem a regra das 24 h', () => {
  const now = new Date('2026-10-20T12:00:00-03:00');
  const r = { status: 'confirmed', starts_at: '2026-10-20T20:00:00-03:00', ends_at: '2026-10-20T21:00:00-03:00' };
  assert.equal(teamCancelState(r, now), 'too_late');
  assert.equal(teamCancelState(r, now, { god: true }), 'ok');
});
