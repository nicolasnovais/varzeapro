import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyRequest, PRECACHE, SHELL_CACHE, RUNTIME_CACHE, SHELL_VERSION, OFFLINE_URL,
} from '../assets/js/lib/sw-routes.js';

const origin = 'https://varzeapro.vercel.app';
const c = (url, extra = {}) => classifyRequest({ url, method: 'GET', mode: 'no-cors', origin, ...extra });

test('navegação da mesma origem', () => {
  assert.equal(c(`${origin}/app/painel.html`, { mode: 'navigate' }), 'navigate');
  assert.equal(c(`${origin}/quadra/arena-teste`, { mode: 'navigate' }), 'navigate');
});

test('fontes, imagens, vendor e manifest: cache com atualização em segundo plano', () => {
  for (const path of ['/assets/fonts/inter-latin.woff2', '/assets/img/icons/icon-192.png',
    '/assets/vendor/leaflet/leaflet.css', '/manifest.webmanifest']) {
    assert.equal(c(origin + path), 'static-swr', path);
  }
});

test('CSS e JS: rede primeiro', () => {
  assert.equal(c(`${origin}/assets/css/base.css`), 'static-net');
  assert.equal(c(`${origin}/assets/js/pages/painel.js`), 'static-net');
});

test('outras origens nunca passam pelo cache', () => {
  for (const url of [
    'https://aizyaoygqafvdyzdmobo.supabase.co/rest/v1/profiles?select=*',
    'https://aizyaoygqafvdyzdmobo.supabase.co/storage/v1/object/public/avatars/a.webp',
    'https://viacep.com.br/ws/07000000/json/',
    'https://tile.openstreetmap.org/15/1/1.png',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm',
  ]) {
    assert.equal(c(url), 'bypass', url);
    assert.equal(c(url, { mode: 'navigate' }), 'bypass', url);
  }
});

test('métodos diferentes de GET vão direto à rede', () => {
  assert.equal(c(`${origin}/assets/css/base.css`, { method: 'POST' }), 'bypass');
  assert.equal(c(`${origin}/app/painel.html`, { method: 'HEAD', mode: 'navigate' }), 'bypass');
});

test('o próprio sw.js e caminhos fora de /assets não são estáticos', () => {
  assert.equal(c(`${origin}/sw.js`), 'bypass');
  assert.equal(c(`${origin}/robots.txt`), 'bypass');
});

test('lista de pré-cache: só caminhos locais, com offline e fontes', () => {
  assert.ok(PRECACHE.length > 0);
  for (const path of PRECACHE) {
    assert.ok(path.startsWith('/') && !path.includes('://'), path);
  }
  assert.ok(PRECACHE.includes(OFFLINE_URL));
  assert.ok(PRECACHE.includes('/assets/js/pages/offline.js'));
  assert.ok(PRECACHE.some((p) => p.startsWith('/assets/fonts/')));
  assert.equal(new Set(PRECACHE).size, PRECACHE.length, 'sem repetidos');
});

test('nomes de cache levam a versão', () => {
  assert.ok(SHELL_CACHE.startsWith('vp-shell-') && SHELL_CACHE.endsWith(SHELL_VERSION));
  assert.ok(RUNTIME_CACHE.startsWith('vp-runtime-') && RUNTIME_CACHE.endsWith(SHELL_VERSION));
});
