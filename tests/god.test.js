import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isGod, GOD_CONFIRM } from '../assets/js/lib/god.js';

test('isGod: só master não banido', () => {
  assert.equal(isGod([{ role: 'master', region_id: null }], { banned: false }), true);
  assert.equal(isGod([{ role: 'master', region_id: null }], { banned: true }), false);
  assert.equal(isGod([{ role: 'moderator', region_id: 1 }], { banned: false }), false);
  assert.equal(isGod([], null), false);
  assert.equal(isGod(undefined, undefined), false);
});

test('GOD_CONFIRM avisa o Modo Deus', () => {
  assert.match(GOD_CONFIRM, /Modo Deus/);
});

test('useGodBooking: caminho normal só para time próprio, staff e 1 h de antecedência', async () => {
  const { useGodBooking } = await import('../assets/js/lib/god.js');
  const now = Date.parse('2026-10-19T12:00:00Z');
  const base = { selectedTeamId: 5, ownTeamId: 5, ownStaff: true, now };
  assert.equal(useGodBooking({ ...base, startsAt: '2026-10-19T13:00:00Z' }), false);
  assert.equal(useGodBooking({ ...base, startsAt: '2026-10-19T12:30:00Z' }), true);
  assert.equal(useGodBooking({ ...base, ownStaff: false, startsAt: '2026-10-19T15:00:00Z' }), true);
  assert.equal(useGodBooking({ ...base, selectedTeamId: 6, startsAt: '2026-10-19T15:00:00Z' }), true);
  assert.equal(useGodBooking({ ...base, ownTeamId: null, startsAt: '2026-10-19T15:00:00Z' }), true);
});
