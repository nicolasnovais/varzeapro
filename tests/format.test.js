import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDeadline, timeAgo, isOpen } from '../assets/js/lib/format.js';

const NOW = new Date(2026, 9, 10, 12, 0, 0);
const ago = (ms) => new Date(NOW.getTime() - ms).toISOString();

test('formatDeadline mostra dia, mês e hora local', () => {
  assert.equal(formatDeadline(new Date(2026, 9, 12, 18, 5).toISOString()), '12/10 às 18h05');
});

test('timeAgo em faixas', () => {
  assert.equal(timeAgo(ago(30 * 1000), NOW), 'agora');
  assert.equal(timeAgo(ago(5 * 60 * 1000), NOW), 'há 5 min');
  assert.equal(timeAgo(ago(3 * 3600 * 1000), NOW), 'há 3 h');
  assert.equal(timeAgo(ago(26 * 3600 * 1000), NOW), 'há 1 dia');
  assert.equal(timeAgo(ago(5 * 86400 * 1000), NOW), 'há 5 dias');
  assert.match(timeAgo(ago(40 * 86400 * 1000), NOW), /^\d{2}\/\d{2}\/\d{4}$/);
  assert.equal(timeAgo(new Date(NOW.getTime() + 60000).toISOString(), NOW), 'agora');
});

test('isOpen compara com agora', () => {
  assert.equal(isOpen(new Date(NOW.getTime() + 1000).toISOString(), NOW), true);
  assert.equal(isOpen(ago(1000), NOW), false);
  assert.equal(isOpen(null, NOW), false);
});
