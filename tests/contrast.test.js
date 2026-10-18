import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../assets/css/tokens.css', import.meta.url), 'utf8');
const tokens = Object.fromEntries(
  [...css.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)].map((m) => [m[1], m[2]]));

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [texto, fundo]: todo par usado na UI com texto de tamanho normal.
const PAIRS = [
  ['text', 'bg'], ['text-2', 'bg'], ['cyan', 'bg'], ['magenta', 'bg'], ['success', 'bg'], ['danger', 'bg'], ['gold', 'bg'],
  ['text', 'surface-solid'], ['text-2', 'surface-solid'], ['cyan', 'surface-solid'], ['magenta', 'surface-solid'],
  ['danger', 'surface-solid'], ['text', 'bg-2'], ['text-2', 'bg-2'],
  ['bg', 'cyan'], ['bg', 'magenta'], ['bg', 'success'], ['bg', 'danger'],
];

test('os valores da spec estão nos tokens', () => {
  assert.equal(tokens.bg, '#05060C');
  assert.equal(tokens['surface-solid'], '#0E1022');
  assert.equal(tokens.text, '#E9F2FF');
  assert.equal(tokens['text-2'], '#8EA3C4');
  assert.equal(tokens.cyan, '#00E5FF');
  assert.equal(tokens.magenta, '#FF2BD6');
  assert.equal(tokens.success, '#00FF87');
  assert.equal(tokens.gold, '#FFD600');
  assert.equal(tokens.danger, '#FF4D6D');
});

test('contraste AA (4.5:1) em todos os pares declarados', () => {
  for (const [fg, bg] of PAIRS) {
    assert.ok(tokens[fg] && tokens[bg], `token ausente: ${fg} ou ${bg}`);
    const r = ratio(tokens[fg], tokens[bg]);
    assert.ok(r >= 4.5, `${fg} sobre ${bg}: ${r.toFixed(2)}:1`);
  }
});
