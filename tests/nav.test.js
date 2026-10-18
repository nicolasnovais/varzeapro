import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAV_ITEMS, navSection } from '../assets/js/lib/nav.js';

test('itens da nav na ordem da spec', () => {
  assert.deepEqual(NAV_ITEMS.map((i) => i.id), ['home', 'teams', 'courts', 'profile']);
  assert.deepEqual(NAV_ITEMS.map((i) => i.label), ['Início', 'Times', 'Quadras', 'Perfil']);
  assert.deepEqual(NAV_ITEMS.map((i) => i.href),
    ['/app/painel.html', '/app/times.html', '/app/quadras.html', '/app/perfil.html']);
});

test('seção ativa por caminho', () => {
  const cases = {
    '/app/painel.html': 'home',
    '/app/times.html': 'teams',
    '/app/time.html': 'teams',
    '/app/time-novo.html': 'teams',
    '/time/unidos': 'teams',
    '/app/quadras.html': 'courts',
    '/app/quadra.html': 'courts',
    '/quadra/arena-teste': 'courts',
    '/app/local.html': 'courts',
    '/app/local-novo.html': 'courts',
    '/app/reserva.html': 'courts',
    '/app/perfil.html': 'profile',
    '/app/notificacoes.html': null,
    '/app/moderacao.html': null,
    '/app/jogador.html': null,
  };
  for (const [path, expected] of Object.entries(cases)) assert.equal(navSection(path), expected, path);
});
