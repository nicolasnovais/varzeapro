import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PRICE_OPTIONS, DURATIONS, normalizeCep, formatCep, normalizePhone, formatPhone, normalizePixKey,
  isValidPrice, formatCents, haversineMeters, googleMapsUrl, venueMissing,
} from '../assets/js/lib/venue.js';

test('lista de preços vai de R$ 5 a R$ 50 em passos de R$ 5', () => {
  assert.equal(PRICE_OPTIONS.length, 10);
  assert.equal(PRICE_OPTIONS[0], 500);
  assert.equal(PRICE_OPTIONS[9], 5000);
  assert.deepEqual(DURATIONS, [60, 90, 120]);
  assert.ok(isValidPrice(1500));
  for (const bad of [0, 400, 1250, 5500, '1500', null]) assert.equal(isValidPrice(bad), false, String(bad));
  assert.equal(formatCents(1500), 'R$ 15,00');
  assert.equal(formatCents(500), 'R$ 5,00');
});

test('CEP aceita só 8 dígitos e formata com hífen', () => {
  assert.equal(normalizeCep('07090-010'), '07090010');
  assert.equal(normalizeCep(' 07090010 '), '07090010');
  assert.equal(normalizeCep('0709001'), null);
  assert.equal(normalizeCep(null), null);
  assert.equal(formatCep('07090010'), '07090-010');
  assert.equal(formatCep('123'), '');
});

test('telefone fixo ou celular com DDD, com ou sem +55', () => {
  assert.equal(normalizePhone('(11) 91234-5678'), '11912345678');
  assert.equal(normalizePhone('11 2345-6789'), '1123456789');
  assert.equal(normalizePhone('+55 11 91234-5678'), '11912345678');
  for (const bad of ['1191234567', '11812345678', '0112345678', '123', '']) assert.equal(normalizePhone(bad), null, bad);
  assert.equal(formatPhone('11912345678'), '(11) 91234-5678');
  assert.equal(formatPhone('1123456789'), '(11) 2345-6789');
});

test('chave Pix por tipo', () => {
  assert.equal(normalizePixKey('cpf', '529.982.247-25'), '52998224725');
  assert.equal(normalizePixKey('cpf', '529.982.247-24'), null);
  assert.equal(normalizePixKey('cpf', '111.111.111-11'), null);
  assert.equal(normalizePixKey('cnpj', '11.222.333/0001-81'), '11222333000181');
  assert.equal(normalizePixKey('cnpj', '11.222.333/0001-82'), null);
  assert.equal(normalizePixKey('email', ' Quadra@Exemplo.com.br '), 'quadra@exemplo.com.br');
  assert.equal(normalizePixKey('email', 'sem-arroba'), null);
  assert.equal(normalizePixKey('phone', '(11) 91234-5678'), '+5511912345678');
  assert.equal(normalizePixKey('phone', '123'), null);
  assert.equal(normalizePixKey('random', '123E4567-E89B-12D3-A456-426614174000'), '123e4567-e89b-12d3-a456-426614174000');
  assert.equal(normalizePixKey('random', 'abc'), null);
  assert.equal(normalizePixKey('boleto', 'x'), null);
});

test('distância de Haversine em metros', () => {
  const a = { lat: -23.4543, lng: -46.5333 };
  const b = { lat: -23.4534, lng: -46.5333 };
  const d = haversineMeters(a, b);
  assert.ok(d > 99 && d < 101, String(d));
  assert.equal(haversineMeters(a, a), 0);
});

test('link do Google Maps pelas coordenadas', () => {
  assert.equal(googleMapsUrl(-23.45, -46.53), 'https://www.google.com/maps/search/?api=1&query=-23.45,-46.53');
});

test('venueMissing lista o que falta para enviar à moderação', () => {
  const venue = {
    cep: '07090010', street: 'Rua A', number: '10', neighborhood: 'Centro', city: 'Guarulhos', state: 'SP',
    lat: -23.45, lng: -46.53, phone: '11912345678', pix_key: '52998224725', pix_key_type: 'cpf',
  };
  const photos = [{ kind: 'facade' }, { kind: 'other' }];
  const courts = [{ active: true, hours: 7, prices: 1 }];
  assert.deepEqual(venueMissing({ venue, photos, courts }), []);
  assert.deepEqual(venueMissing({ venue: {}, photos: [], courts: [] }), [
    'Endereço completo', 'Pino no mapa', 'De 2 a 8 fotos', 'Foto da fachada', 'Telefone', 'Chave Pix',
    'Uma quadra ativa com horário e preço',
  ]);
  assert.deepEqual(venueMissing({ venue, photos: [{ kind: 'other' }, { kind: 'other' }], courts }), ['Foto da fachada']);
  assert.deepEqual(venueMissing({ venue, photos, courts: [{ active: false, hours: 7, prices: 1 }] }),
    ['Uma quadra ativa com horário e preço']);
});
