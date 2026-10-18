import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  safeNextPath, usernameFromLocation, teamSlugFromLocation, inviteCodeFromLocation, teamHref, teamShareUrl, inviteUrl,
  venueSlugFromLocation, venueHref, venueManageHref, reservationHref,
} from '../assets/js/lib/url.js';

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

test('teamSlugFromLocation lê caminho bonito e query string', () => {
  assert.equal(teamSlugFromLocation('/time/unidos-fc', ''), 'unidos-fc');
  assert.equal(teamSlugFromLocation('/time/Unidos-FC/', ''), 'unidos-fc');
  assert.equal(teamSlugFromLocation('/app/time.html', '?t=vila-2'), 'vila-2');
  assert.equal(teamSlugFromLocation('/app/time.html', ''), null);
  assert.equal(teamSlugFromLocation('/time/a%2Fb', ''), null);
  assert.equal(teamSlugFromLocation('/time/%E0%A4%A', ''), null);
});

test('inviteCodeFromLocation aceita só o alfabeto do convite', () => {
  assert.equal(inviteCodeFromLocation('/convite/abcdefghjk', ''), 'ABCDEFGHJK');
  assert.equal(inviteCodeFromLocation('/app/convite.html', '?c=XYZ2345678'), 'XYZ2345678');
  assert.equal(inviteCodeFromLocation('/convite/ABCDEFGHI0', ''), null); // I e 0 são ambíguos
  assert.equal(inviteCodeFromLocation('/convite/CURTO', ''), null);
});

test('links de time e convite', () => {
  assert.equal(teamHref('unidos-fc'), '/app/time.html?t=unidos-fc');
  assert.equal(teamShareUrl('https://varzeapro.vercel.app', 'unidos-fc'), 'https://varzeapro.vercel.app/time/unidos-fc');
  assert.equal(inviteUrl('https://varzeapro.vercel.app', 'ABCDEFGHJK'), 'https://varzeapro.vercel.app/convite/ABCDEFGHJK');
});

test('slug de quadra pelo caminho ou pela query', () => {
  assert.equal(venueSlugFromLocation('/quadra/arena-vila-galvao', ''), 'arena-vila-galvao');
  assert.equal(venueSlugFromLocation('/app/quadra.html', '?q=Arena-Centro'), 'arena-centro');
  assert.equal(venueSlugFromLocation('/quadra/%E0%A4%A', ''), null);
  assert.equal(venueSlugFromLocation('/app/quadra.html', '?q=<script>'), null);
  assert.equal(venueHref('arena-centro'), '/app/quadra.html?q=arena-centro');
  assert.equal(venueManageHref(12), '/app/local.html?id=12');
});

test('link da reserva', () => {
  assert.equal(reservationHref(42), '/app/reserva.html?id=42');
});
