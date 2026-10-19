import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pendingRelease, formatReleaseDate } from '../assets/js/lib/releases.js';

const rel = { version: '2026.10.19', title: 'Bem-vindo ao VP', items: ['a'], published_at: '2026-10-19T15:00:00Z' };

test('pendingRelease: mostra quando a versão é nova', () => {
  assert.equal(pendingRelease(rel, null), rel);
  assert.equal(pendingRelease(rel, '2026.10.18'), rel);
  assert.equal(pendingRelease(rel, '2026.10.19'), null);
  assert.equal(pendingRelease(null, null), null);
});

test('formatReleaseDate: data em São Paulo', () => {
  assert.equal(formatReleaseDate('2026-10-19T15:00:00Z'), '19/10/2026');
  assert.equal(formatReleaseDate('2026-10-20T02:00:00Z'), '19/10/2026');
});
