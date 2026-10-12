import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODALITIES, rosterMax, slugify, normalizeTag, normalizeColor, TEAM_PALETTE, TEAM_COLOR_PAIRS,
} from '../assets/js/lib/team.js';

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

test('TEAM_PALETTE tem 15 cores únicas, em #RRGGBB maiúsculo e com nome', () => {
  assert.equal(TEAM_PALETTE.length, 15);
  assert.equal(new Set(TEAM_PALETTE.map((c) => c.value)).size, 15);
  for (const c of TEAM_PALETTE) {
    assert.match(c.value, /^#[0-9A-F]{6}$/);
    assert.ok(c.label.length > 0);
  }
  assert.equal(TEAM_PALETTE[0].value, '#00FF87');
});

test('TEAM_COLOR_PAIRS usa só cores da paleta, com duas cores diferentes', () => {
  const values = new Set(TEAM_PALETTE.map((c) => c.value));
  assert.equal(TEAM_COLOR_PAIRS.length, 8);
  for (const p of TEAM_COLOR_PAIRS) {
    assert.ok(values.has(p.primary), p.label);
    assert.ok(values.has(p.secondary), p.label);
    assert.notEqual(p.primary, p.secondary);
  }
});
