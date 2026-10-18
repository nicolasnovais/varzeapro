import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visibleActions } from '../assets/js/lib/quick-actions.js';

const ids = (ctx) => visibleActions(ctx).map((a) => a.id);
const team = { slug: 'unidos-da-vila', name: 'Unidos da Vila' };
const base = { profile: { id: 'p1' }, roles: [] };

test('sem time: buscar quadra, criar time e cadastrar local', () => {
  assert.deepEqual(ids({ ...base, membership: null }), ['search-court', 'create-team', 'new-venue']);
});

test('jogador comum com time: não cria time nem convida', () => {
  assert.deepEqual(ids({ ...base, membership: { role: 'player', team } }), ['search-court', 'new-venue']);
});

test('capitão e vice reservam e convidam, com link para a aba Gestão', () => {
  for (const role of ['captain', 'vice']) {
    const actions = visibleActions({ ...base, membership: { role, team } });
    assert.deepEqual(actions.map((a) => a.id), ['book-court', 'invite', 'new-venue'], role);
    const book = actions.find((a) => a.id === 'book-court');
    assert.equal(book.label, 'Reservar quadra');
    assert.equal(book.icon, 'court');
    assert.equal(book.href, '/app/quadras.html');
    assert.equal(actions.find((a) => a.id === 'invite').href, '/app/time.html?t=unidos-da-vila#gestao');
  }
});

test('cada ação tem rótulo, ícone e href', () => {
  for (const a of visibleActions({ ...base, membership: { role: 'captain', team } })) {
    assert.ok(a.label && a.icon && a.href.startsWith('/app/'), a.id);
  }
});

test('membership indefinido conta como sem time', () => {
  assert.deepEqual(ids({ ...base }), ['search-court', 'create-team', 'new-venue']);
});
