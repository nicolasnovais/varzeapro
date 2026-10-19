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
