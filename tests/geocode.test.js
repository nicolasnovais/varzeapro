import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGeocodeUrls, parseNominatim, geocodeAddress } from '../assets/js/lib/geocode.js';

const addr = { street: 'Rua Eurácio Maurício', number: '380', city: 'Guarulhos', state: 'SP', cep: '07260-070' };

test('buildGeocodeUrls: endereço completo primeiro, depois só o CEP', () => {
  const [full, cepOnly] = buildGeocodeUrls(addr);
  assert.match(full, /^https:\/\/nominatim\.openstreetmap\.org\/search\?/);
  const u = new URL(full);
  assert.equal(u.searchParams.get('street'), '380 Rua Eurácio Maurício');
  assert.equal(u.searchParams.get('city'), 'Guarulhos');
  assert.equal(u.searchParams.get('state'), 'SP');
  assert.equal(u.searchParams.get('countrycodes'), 'br');
  assert.equal(u.searchParams.get('format'), 'jsonv2');
  assert.equal(new URL(cepOnly).searchParams.get('postalcode'), '07260-070');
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
    const body = calls.length === 1 ? [] : [{ lat: '-23.4', lon: '-46.5' }];
    return { ok: true, json: async () => body };
  };
  assert.deepEqual(await geocodeAddress(addr, fetchFn), { lat: -23.4, lng: -46.5, precise: false });
  assert.equal(calls.length, 2);
});

test('geocodeAddress: falha de rede devolve null', async () => {
  const fetchFn = async () => { throw new Error('offline'); };
  assert.equal(await geocodeAddress(addr, fetchFn), null);
});
