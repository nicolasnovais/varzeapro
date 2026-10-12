import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeUsername, validateUsername, validatePassword, validateEmail,
  validateBasics, validatePositionFoot, validateAttributes, validateTeam, validateShirtNumber, isEmpty,
} from '../assets/js/lib/validate.js';

const TODAY = new Date(2026, 9, 10); // 10/10/2026

const validBasics = {
  username: 'ze_10', full_name: 'José da Silva', nickname: 'Zé', birth_date: '1995-03-20',
  region_id: 1, neighborhood: 'Vila Galvão', height_cm: 178, bio: 'Camisa 10.',
};

test('normalizeUsername tira espaços, @ e maiúsculas', () => {
  assert.equal(normalizeUsername('  @Ze_10 '), 'ze_10');
  assert.equal(normalizeUsername(null), '');
});

test('validateUsername', () => {
  assert.equal(validateUsername('ze_10'), null);
  assert.match(validateUsername('ze'), /3 a 20/);
  assert.match(validateUsername('zé'), /3 a 20/);
  assert.match(validateUsername('a'.repeat(21)), /3 a 20/);
  assert.match(validateUsername('admin'), /reservado/);
});

test('validatePassword exige 8 caracteres com letra e número', () => {
  assert.equal(validatePassword('bola2026'), null);
  assert.match(validatePassword('bola1'), /8 caracteres/);
  assert.match(validatePassword('somenteletras'), /letra e um número/);
  assert.match(validatePassword('12345678'), /letra e um número/);
});

test('validateEmail', () => {
  assert.equal(validateEmail('ze@gmail.com'), null);
  assert.match(validateEmail('ze@'), /e-mail válido/);
});

test('validateBasics aceita dados válidos', () => {
  assert.ok(isEmpty(validateBasics(validBasics, TODAY)));
});

test('validateBasics aceita opcionais vazios', () => {
  const v = { ...validBasics, neighborhood: null, height_cm: null, bio: null };
  assert.ok(isEmpty(validateBasics(v, TODAY)));
});

test('validateBasics aponta cada campo inválido', () => {
  const errors = validateBasics({
    username: 'x', full_name: 'Jo', nickname: '', birth_date: '2027-01-01',
    region_id: null, neighborhood: 'a'.repeat(61), height_cm: 300, bio: 'b'.repeat(161),
  }, TODAY);
  assert.deepEqual(Object.keys(errors).sort(), [
    'bio', 'birth_date', 'full_name', 'height_cm', 'neighborhood', 'nickname', 'region_id', 'username',
  ]);
  assert.match(errors.birth_date, /futuro/);
});

test('validateBasics recusa data ausente ou antes de 1940', () => {
  assert.match(validateBasics({ ...validBasics, birth_date: null }, TODAY).birth_date, /obrigatória/);
  assert.match(validateBasics({ ...validBasics, birth_date: '1939-12-31' }, TODAY).birth_date, /inválida/);
  assert.match(validateBasics({ ...validBasics, birth_date: '2020-02-30' }, TODAY).birth_date, /inválida/);
});

test('validatePositionFoot', () => {
  assert.ok(isEmpty(validatePositionFoot({ position: 'ATA', foot: 'D' })));
  assert.deepEqual(Object.keys(validatePositionFoot({ position: 'X', foot: null })).sort(), ['foot', 'position']);
});

test('validateAttributes respeita faixa, soma e overall', () => {
  const ok = { pac: 60, sho: 60, pas: 60, dri: 60, def: 60, phy: 60 };
  assert.equal(validateAttributes('MEI', ok), null);
  assert.match(validateAttributes('MEI', { ...ok, pac: 0 }), /entre 1 e 99/);
  assert.match(validateAttributes('MEI', { ...ok, pac: 61 }), /soma/i);
  assert.match(validateAttributes('ATA', { pac: 70, sho: 80, pas: 50, dri: 65, def: 30, phy: 60 }), /overall/i);
});

const validTeam = {
  name: 'Unidos da Vila', tag: 'UNV', modality: 'society', region_id: 1, neighborhood: 'Vila Galvão',
  founded_year: 1998, color_primary: '#00FF87', color_secondary: '#0B0F1A',
};

test('validateTeam aceita time válido e opcionais vazios', () => {
  assert.deepEqual(validateTeam(validTeam, TODAY), {});
  assert.deepEqual(validateTeam({ ...validTeam, neighborhood: '', founded_year: null }, TODAY), {});
});

test('validateTeam aponta cada campo inválido', () => {
  const errors = validateTeam({
    name: 'AB', tag: 'Co1', modality: 'toString', region_id: null, neighborhood: 'x'.repeat(61),
    founded_year: 2027, color_primary: '#00ff8', color_secondary: 'preto',
  }, TODAY);
  assert.deepEqual(Object.keys(errors).sort(), [
    'color_primary', 'color_secondary', 'founded_year', 'modality', 'name', 'neighborhood', 'region_id', 'tag',
  ]);
  assert.match(errors.founded_year, /1900 e 2026/);
  assert.equal(validateTeam({ ...validTeam, founded_year: 1899 }, TODAY).founded_year !== undefined, true);
  assert.equal(validateTeam({ ...validTeam, name: 'x'.repeat(41) }, TODAY).name !== undefined, true);
});

test('validateShirtNumber aceita vazio e inteiros de 1 a 99', () => {
  assert.equal(validateShirtNumber(null), null);
  assert.equal(validateShirtNumber(undefined), null);
  assert.equal(validateShirtNumber(1), null);
  assert.equal(validateShirtNumber(99), null);
  for (const bad of [0, 100, 7.5, -3]) assert.match(validateShirtNumber(bad), /1 a 99/, String(bad));
});

test('validateBasics aponta número da camisa inválido', () => {
  assert.ok(isEmpty(validateBasics({ ...validBasics, shirt_number: 10 }, TODAY)));
  assert.ok(isEmpty(validateBasics({ ...validBasics, shirt_number: null }, TODAY)));
  assert.match(validateBasics({ ...validBasics, shirt_number: 100 }, TODAY).shirt_number, /1 a 99/);
});
