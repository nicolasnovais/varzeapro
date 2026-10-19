import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOverall, attrSum, attrsFromProfile, divisionForLevel, divisionFor, GOD_DIVISION, WEIGHTS, ATTR_KEYS,
} from '../assets/js/lib/overall.js';

const a = (pac, sho, pas, dri, def, phy) => ({ pac, sho, pas, dri, def, phy });

// Os mesmos casos aparecem em supabase/tests/001_schema_test.sql.
// Se mudar um lado, mude o outro.
const CASES = [
  ['MEI', a(50, 50, 50, 50, 50, 50), 50],
  ['ATA', a(70, 80, 50, 65, 30, 60), 70],
  ['ZAG', a(70, 80, 50, 65, 30, 60), 47],
  ['GOL', a(40, 20, 55, 35, 75, 70), 67],
  ['MEI', a(60, 60, 60, 60, 60, 60), 60],
  [null, a(70, 80, 50, 65, 30, 60), 62],
  ['VOL', a(55, 50, 50, 50, 50, 50), 51],
];

test('computeOverall bate com os casos de referência', () => {
  for (const [position, attrs, expected] of CASES) {
    assert.equal(computeOverall(position, attrs), expected, `${position} ${JSON.stringify(attrs)}`);
  }
});

test('cada linha de pesos soma 100', () => {
  for (const [pos, weights] of Object.entries(WEIGHTS)) {
    assert.equal(weights.length, ATTR_KEYS.length, pos);
    assert.equal(weights.reduce((x, y) => x + y, 0), 100, pos);
  }
});

test('attrSum soma os seis atributos', () => {
  assert.equal(attrSum(a(70, 80, 50, 65, 30, 60)), 355);
});

test('attrsFromProfile lê colunas attr_* e usa 50 como padrão', () => {
  assert.deepEqual(attrsFromProfile({ attr_pac: 70, attr_sho: 61 }), a(70, 61, 50, 50, 50, 50));
});

test('divisionForLevel respeita as faixas', () => {
  const cases = [[1, 'bronze'], [19, 'bronze'], [20, 'prata'], [39, 'prata'], [40, 'ouro'],
    [60, 'elite'], [79, 'elite'], [80, 'lenda'], [99, 'lenda'], [100, 'icone']];
  for (const [level, key] of cases) assert.equal(divisionForLevel(level).key, key, `nível ${level}`);
});

test('divisionFor: Dono da Rua só para o Deus', () => {
  assert.deepEqual(divisionFor({ level: 99 }, { god: true }), GOD_DIVISION);
  assert.equal(GOD_DIVISION.label, 'Dono da Rua');
  assert.equal(divisionFor({ level: 99 }).key, 'lenda');
  assert.equal(divisionFor({ level: 45 }, { god: false }).key, 'ouro');
  assert.equal(divisionFor({}).key, 'bronze');
});
