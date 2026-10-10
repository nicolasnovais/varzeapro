import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODALITIES, rosterMax, slugify, normalizeTag, normalizeColor } from '../assets/js/lib/team.js';

test('MODALITIES tem limites da spec', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(MODALITIES).map(([k, v]) => [k, [v.min, v.max]])),
    { campo: [11, 30], society: [7, 20], futsal: [5, 15] });
});

test('rosterMax devolve 0 para modalidade desconhecida', () => {
  assert.equal(rosterMax('society'), 20);
  assert.equal(rosterMax('toString'), 0);
  assert.equal(rosterMax(undefined), 0);
});

// Os mesmos casos estão em supabase/tests/003_teams_schema_test.sql.
test('slugify tira acentos, símbolos e limita a 40 caracteres', () => {
  assert.equal(slugify('Unidos da Vila Galvão'), 'unidos-da-vila-galvao');
  assert.equal(slugify('  E.C. São João!! '), 'e-c-sao-joao');
  assert.equal(slugify('Açúcar & Café FC'), 'acucar-cafe-fc');
  assert.equal(slugify('---'), '');
  assert.equal(slugify('a'.repeat(39) + ' bc'), 'a'.repeat(39));
  assert.equal(slugify('x'.repeat(45)).length, 40);
});

test('normalizeTag e normalizeColor deixam em maiúsculas sem espaços', () => {
  assert.equal(normalizeTag(' cor '), 'COR');
  assert.equal(normalizeColor(' #00ff87 '), '#00FF87');
  assert.equal(normalizeTag(null), '');
});
