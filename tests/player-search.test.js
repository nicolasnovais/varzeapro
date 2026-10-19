import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeQuery, shouldSearch } from '../assets/js/lib/player-search.js';

test('normalizeQuery: tira @, espaços e maiúsculas', () => {
  assert.equal(normalizeQuery('  @Rui '), 'rui');
  assert.equal(normalizeQuery(''), '');
});

test('shouldSearch: a partir de 2 letras', () => {
  assert.equal(shouldSearch('@r'), false);
  assert.equal(shouldSearch('ru'), true);
});
