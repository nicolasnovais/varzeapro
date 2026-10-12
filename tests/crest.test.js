import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  contrastRatio, inkFor, crestModel, crestTree, starPoints, CREST_PATHS, DARK_INK, LIGHT_INK,
} from '../assets/js/lib/crest.js';
import { nodes, ids, urlRefs, hasStyleAttr, texts } from './helpers/svg-tree.js';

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

test('crestModel usa as cores do time e calcula as tintas', () => {
  assert.deepEqual(crestModel({ tag: 'COR', color_primary: '#ffffff', color_secondary: '#000000' }),
    { primary: '#FFFFFF', secondary: '#000000', ink: DARK_INK, starInk: LIGHT_INK, tag: 'COR' });
});

test('crestModel cai nos padrões com dados inválidos', () => {
  assert.deepEqual(crestModel({ tag: 'x1', color_primary: 'verde', color_secondary: null }),
    { primary: '#00FF87', secondary: '#0B0F1A', ink: DARK_INK, starInk: LIGHT_INK, tag: 'VP' });
  assert.equal(crestModel(null).tag, 'VP');
});

test('estrelas usam a tinta de contraste da cor secundária', () => {
  assert.equal(crestModel({ color_secondary: '#FFFFFF' }).starInk, DARK_INK);
  assert.equal(crestModel({ color_secondary: '#0B0F1A' }).starInk, LIGHT_INK);
});

test('starPoints gera 10 vértices começando no topo', () => {
  const points = starPoints(50, 50, 4).split(' ');
  assert.equal(points.length, 10);
  assert.equal(points[0], '50.0,46.0');
});

test('crestTree desenha o M3 com ids prefixados e sigla com contorno', () => {
  const tree = crestTree({ tag: 'VPM', color_primary: '#0B0F1A', color_secondary: '#00FF87' }, { idPrefix: 'c9', label: 'Escudo do VP' });
  const list = ids(tree);
  assert.ok(list.every((id) => id.startsWith('c9-')));
  for (const ref of urlRefs(tree)) assert.ok(list.includes(ref), ref);
  assert.equal(hasStyleAttr(tree), false);
  assert.equal(tree[1]['aria-label'], 'Escudo do VP');
  assert.deepEqual(texts(tree), ['VPM']);
  const tag = nodes(tree).find(([t]) => t === 'text')[1];
  assert.equal(tag.fill, '#FFFFFF');
  assert.equal(tag.stroke, DARK_INK);
  assert.equal(tag['paint-order'], 'stroke');
  const stars = nodes(tree).filter(([t]) => t === 'polygon');
  assert.equal(stars.length, 3);
  assert.ok(stars.every(([, a]) => a.fill === DARK_INK));
  assert.ok(nodes(tree).some(([t, a]) => t === 'path' && a.d === CREST_PATHS.stripe));
});
