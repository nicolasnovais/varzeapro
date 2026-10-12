import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AVATAR_OPTIONS, AVATAR_PRESETS, DEFAULT_AVATAR, normalizeAvatarConfig, normalizeShirtNumber,
  randomAvatarConfig, avatarTree,
} from '../assets/js/lib/avatar.js';
import { ids, urlRefs, hasStyleAttr, texts } from './helpers/svg-tree.js';

test('opções têm os tamanhos da spec e valores únicos', () => {
  const sizes = { skin: 6, hair: 6, hairColor: 5, beard: 3, shirt: 15, trim: 15 };
  for (const [key, size] of Object.entries(sizes)) {
    const values = AVATAR_OPTIONS[key].map((o) => o.value);
    assert.equal(values.length, size, key);
    assert.equal(new Set(values).size, size, key);
  }
});

test('normalizeShirtNumber aceita só inteiros de 1 a 99', () => {
  assert.equal(normalizeShirtNumber(10), 10);
  assert.equal(normalizeShirtNumber('7'), 7);
  assert.equal(normalizeShirtNumber(99), 99);
  for (const bad of [0, 100, 7.5, '', null, undefined, true, 'abc', '1e1x']) {
    assert.equal(normalizeShirtNumber(bad), null, String(bad));
  }
});

test('normalizeAvatarConfig completa o que falta e troca o que é inválido', () => {
  assert.deepEqual(normalizeAvatarConfig(null), DEFAULT_AVATAR);
  assert.deepEqual(normalizeAvatarConfig([1, 2]), DEFAULT_AVATAR);
  assert.deepEqual(normalizeAvatarConfig({
    skin: '#5c3a26', hair: 'moicano', hairColor: 42, beard: 'cheia', shirt: '#123abc', trim: 'azul', number: 150, extra: 'x',
  }), {
    skin: '#5C3A26', hair: 'curto', hairColor: '#1A1110', beard: 'cheia', shirt: '#123ABC', trim: '#0B0F1A', number: null,
  });
});

test('pele fora da lista volta ao padrão mesmo sendo cor válida', () => {
  assert.equal(normalizeAvatarConfig({ skin: '#123ABC' }).skin, DEFAULT_AVATAR.skin);
});

test('os 12 presets já saem normalizados e sem número', () => {
  assert.equal(AVATAR_PRESETS.length, 12);
  for (const preset of AVATAR_PRESETS) {
    assert.deepEqual(normalizeAvatarConfig(preset), preset);
    assert.equal(preset.number, null);
  }
});

test('randomAvatarConfig gera configs válidos com camisa e detalhe diferentes', () => {
  let seed = 0.123;
  const rng = () => {
    seed = (seed * 9301 + 0.49297) % 1;
    return seed;
  };
  for (let i = 0; i < 100; i += 1) {
    const cfg = randomAvatarConfig(rng);
    assert.deepEqual(normalizeAvatarConfig(cfg), cfg);
    assert.notEqual(cfg.shirt, cfg.trim);
    assert.equal(cfg.number, null);
  }
  assert.deepEqual(randomAvatarConfig(() => 0), {
    skin: '#F6D5BC', hair: 'careca', hairColor: '#1A1110', beard: 'sem', shirt: '#00FF87', trim: '#0F8A3C', number: null,
  });
});

test('avatarTree prefixa ids e toda referência url() aponta para o próprio desenho', () => {
  const tree = avatarTree({ ...AVATAR_PRESETS[1], number: 7 }, { idPrefix: 'x7' });
  const list = ids(tree);
  assert.ok(list.length >= 9);
  assert.ok(list.every((id) => id.startsWith('x7-')));
  assert.equal(new Set(list).size, list.length);
  for (const ref of urlRefs(tree)) assert.ok(list.includes(ref), ref);
});

test('avatarTree não usa o atributo style e tem a raiz certa', () => {
  const tree = avatarTree(DEFAULT_AVATAR);
  assert.equal(hasStyleAttr(tree), false);
  assert.equal(tree[0], 'svg');
  assert.equal(tree[1].viewBox, '0 0 120 120');
});

test('número aparece com withNumber e some sem ele', () => {
  const cfg = { ...AVATAR_PRESETS[0], number: 10 };
  assert.deepEqual(texts(avatarTree(cfg)), ['10', '10']);
  assert.deepEqual(texts(avatarTree(cfg, { withNumber: false })), []);
  assert.deepEqual(texts(avatarTree(AVATAR_PRESETS[0])), []);
});

test('cada cabelo e cada barba desenham algo diferente', () => {
  for (const key of ['hair', 'beard']) {
    const drawings = AVATAR_OPTIONS[key].map((o) => JSON.stringify(avatarTree({ ...DEFAULT_AVATAR, [key]: o.value }, { idPrefix: 'h' })));
    assert.equal(new Set(drawings).size, drawings.length, key);
  }
});
