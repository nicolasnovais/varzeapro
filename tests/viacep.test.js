import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseViaCep, lookupCep } from '../assets/js/lib/viacep.js';

test('parseViaCep pega rua, bairro, cidade e UF', () => {
  assert.deepEqual(parseViaCep({ cep: '07090-010', logradouro: 'Rua X', bairro: 'Centro', localidade: 'Guarulhos', uf: 'SP' }),
    { street: 'Rua X', neighborhood: 'Centro', city: 'Guarulhos', state: 'SP' });
  assert.equal(parseViaCep({ erro: true }), null);
  assert.equal(parseViaCep(null), null);
});

test('lookupCep consulta o ViaCEP e devolve null para CEP inválido ou falha', async () => {
  const calls = [];
  const ok = async (url) => {
    calls.push(url);
    return { ok: true, json: async () => ({ logradouro: 'Rua X', bairro: 'Centro', localidade: 'Guarulhos', uf: 'SP' }) };
  };
  assert.deepEqual(await lookupCep('07090-010', ok), { street: 'Rua X', neighborhood: 'Centro', city: 'Guarulhos', state: 'SP' });
  assert.equal(calls[0], 'https://viacep.com.br/ws/07090010/json/');
  assert.equal(await lookupCep('123', ok), null);
  assert.equal(await lookupCep('07090010', async () => { throw new TypeError('Failed to fetch'); }), null);
  assert.equal(await lookupCep('07090010', async () => ({ ok: false })), null);
});
