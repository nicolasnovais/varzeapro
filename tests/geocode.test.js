import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGeocodeUrls, parseNominatim, geocodeAddress } from '../assets/js/lib/geocode.js';

const addr = { street: 'Rua Euráchio Maurício', number: '380', neighborhood: 'Parque São Miguel', city: 'Guarulhos', state: 'SP', cep: '07260-070' };

test('buildGeocodeUrls: número, rua, bairro, CEP, nessa ordem', () => {
  const urls = buildGeocodeUrls(addr);
  assert.equal(urls.length, 4);
  const [full, street, hood, cepOnly] = urls.map((x) => new URL(x));
  assert.equal(full.origin + full.pathname, 'https://nominatim.openstreetmap.org/search');
  assert.equal(full.searchParams.get('street'), '380 Rua Euráchio Maurício');
  assert.equal(full.searchParams.get('city'), 'Guarulhos');
  assert.equal(full.searchParams.get('state'), 'SP');
  assert.equal(full.searchParams.get('countrycodes'), 'br');
  assert.equal(full.searchParams.get('format'), 'jsonv2');
  assert.equal(full.searchParams.has('postalcode'), false);
  assert.equal(street.searchParams.get('street'), 'Rua Euráchio Maurício');
  assert.equal(street.searchParams.has('postalcode'), false);
  assert.equal(hood.searchParams.get('q'), 'Parque São Miguel, Guarulhos, SP');
  assert.equal(cepOnly.searchParams.get('postalcode'), '07260-070');
});

test('buildGeocodeUrls: sem número não repete a rua', () => {
  assert.equal(buildGeocodeUrls({ street: 'Rua A', city: 'X', state: 'SP' }).length, 1);
});

test('buildGeocodeUrls: sem rua não busca endereço completo', () => {
  assert.equal(buildGeocodeUrls({ cep: '07260070' }).length, 1);
  assert.deepEqual(buildGeocodeUrls({}), []);
});

test('parseNominatim: lê o primeiro resultado', () => {
  assert.deepEqual(parseNominatim([{ lat: '-23.45', lon: '-46.53' }]), { lat: -23.45, lng: -46.53 });
  assert.equal(parseNominatim([]), null);
  assert.equal(parseNominatim(null), null);
});

test('geocodeAddress: cai para o CEP quando o endereço completo não acha', async () => {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    const body = calls.length < 4 ? [] : [{ lat: '-23.4', lon: '-46.5' }];
    return { ok: true, json: async () => body };
  };
  assert.deepEqual(await geocodeAddress(addr, fetchFn), { lat: -23.4, lng: -46.5, precise: false });
  assert.equal(calls.length, 4);
});

test('geocodeAddress: falha de rede devolve null', async () => {
  const fetchFn = async () => { throw new Error('offline'); };
  assert.equal(await geocodeAddress(addr, fetchFn), null);
});

test('geocodeAddress: acerto no endereço com número é preciso e para ali', async () => {
  let n = 0;
  const fetchFn = async () => { n += 1; return { ok: true, json: async () => [{ lat: '-23.4', lon: '-46.5' }] }; };
  assert.deepEqual(await geocodeAddress(addr, fetchFn), { lat: -23.4, lng: -46.5, precise: true });
  assert.equal(n, 1);
});

test('geocodeAddress: rua sem número não é precisa', async () => {
  const fetchFn = async () => ({ ok: true, json: async () => [{ lat: '-23.4', lon: '-46.5' }] });
  assert.deepEqual(await geocodeAddress({ ...addr, number: '' }, fetchFn), { lat: -23.4, lng: -46.5, precise: false });
});
