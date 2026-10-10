import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, inkFor, crestModel, DARK_INK, LIGHT_INK } from '../assets/js/lib/crest.js';

test('contrastRatio entre preto e branco é 21', () => {
  assert.equal(Math.round(contrastRatio('#000000', '#FFFFFF')), 21);
  assert.equal(contrastRatio('#FFFFFF', '#FFFFFF'), 1);
});

test('inkFor escolhe a sigla com mais contraste', () => {
  assert.equal(inkFor('#00FF87'), DARK_INK);
  assert.equal(inkFor('#FFFFFF'), DARK_INK);
  assert.equal(inkFor('#0B0F1A'), LIGHT_INK);
  assert.equal(inkFor('#B00020'), LIGHT_INK);
});

test('crestModel usa as cores do time e calcula a tinta', () => {
  assert.deepEqual(crestModel({ tag: 'COR', color_primary: '#ffffff', color_secondary: '#000000' }),
    { primary: '#FFFFFF', secondary: '#000000', ink: DARK_INK, tag: 'COR' });
});

test('crestModel cai nos padrões com dados inválidos', () => {
  assert.deepEqual(crestModel({ tag: 'x1', color_primary: 'verde', color_secondary: null }),
    { primary: '#00FF87', secondary: '#0B0F1A', ink: DARK_INK, tag: 'VP' });
  assert.equal(crestModel(null).tag, 'VP');
});
