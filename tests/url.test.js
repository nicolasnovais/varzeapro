import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeNextPath, usernameFromLocation } from '../assets/js/lib/url.js';

const FALLBACK = '/app/painel.html';

test('safeNextPath aceita caminho interno', () => {
  assert.equal(safeNextPath('/app/perfil.html'), '/app/perfil.html');
  assert.equal(safeNextPath('/app/jogador.html?u=ze#topo'), '/app/jogador.html?u=ze#topo');
});

test('safeNextPath recusa destinos externos ou inválidos', () => {
  for (const raw of [null, undefined, '', 'app/perfil.html', '//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)']) {
    assert.equal(safeNextPath(raw), FALLBACK, `deveria recusar ${raw}`);
  }
});

test('safeNextPath usa fallback informado', () => {
  assert.equal(safeNextPath('//x', '/'), '/');
});

test('usernameFromLocation lê caminho bonito e query string', () => {
  assert.equal(usernameFromLocation('/jogador/Ze_10', ''), 'ze_10');
  assert.equal(usernameFromLocation('/app/jogador.html', '?u=craque'), 'craque');
  assert.equal(usernameFromLocation('/jogador/ze/', ''), 'ze');
  assert.equal(usernameFromLocation('/app/jogador.html', ''), null);
});
