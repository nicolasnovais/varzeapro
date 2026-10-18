import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', root), 'utf8'));
const exists = (path) => existsSync(new URL(path.slice(1), root));

test('campos obrigatórios do manifest', () => {
  assert.equal(manifest.name, 'VarzeaPro');
  assert.equal(manifest.short_name, 'VarzeaPro');
  assert.equal(manifest.lang, 'pt-BR');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.background_color, '#05060C');
  assert.equal(manifest.theme_color, '#05060C');
  assert.ok(manifest.start_url.startsWith(manifest.scope), 'start_url dentro do scope');
  assert.ok(manifest.start_url.startsWith('/app/painel.html'));
});

test('ícones 192 e 512, um maskable, todos existentes', () => {
  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
  for (const i of manifest.icons) {
    assert.equal(i.type, 'image/png');
    assert.ok(exists(i.src), `ícone ausente: ${i.src}`);
  }
});

test('atalhos Quadras e Meu time', () => {
  assert.deepEqual(manifest.shortcuts.map((s) => [s.name, s.url]),
    [['Quadras', '/app/quadras.html'], ['Meu time', '/app/times.html']]);
});

test('apple-touch-icon e página offline existem', () => {
  assert.ok(exists('/assets/img/icons/apple-touch-icon.png'));
  assert.ok(exists('/offline.html'));
});
