import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mix, lighten, darken } from '../assets/js/lib/shade.js';

test('mix nos extremos devolve as cores de origem em maiúsculas', () => {
  assert.equal(mix('#00ff87', '#0B0F1A', 0), '#00FF87');
  assert.equal(mix('#00ff87', '#0B0F1A', 1), '#0B0F1A');
});

test('mix no meio arredonda cada canal', () => {
  assert.equal(mix('#000000', '#FFFFFF', 0.5), '#808080');
  assert.equal(mix('#102030', '#305070', 0.5), '#203850');
});

test('t fora de 0..1 é preso e nenhum canal passa de 255', () => {
  assert.equal(mix('#000000', '#FFFFFF', 2), '#FFFFFF');
  assert.equal(mix('#000000', '#FFFFFF', -1), '#000000');
  assert.equal(lighten('#F0F0F0', 5), '#FFFFFF');
  assert.equal(darken('#0F0F0F', 5), '#000000');
});

test('lighten e darken', () => {
  assert.equal(lighten('#000000', 0.25), '#404040');
  assert.equal(darken('#FFFFFF', 0.25), '#BFBFBF');
  assert.equal(darken('#00FF87', 0), '#00FF87');
});
