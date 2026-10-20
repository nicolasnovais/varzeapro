// Endereço → coordenadas pelo Nominatim (OpenStreetMap). Uso gratuito: no máximo 1 busca por segundo.
// Falha nunca trava o cadastro: devolve null e o dono marca o pino à mão.
const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
export const GEOCODE_DEBOUNCE_MS = 1200;
const MIN_INTERVAL_MS = 1100;
let lastCall = 0;

const clean = (v) => String(v ?? '').trim();

function url(params) {
  const search = new URLSearchParams({ format: 'jsonv2', limit: '1', countrycodes: 'br', ...params });
  return `${ENDPOINT}?${search}`;
}

// Ordem: endereço com número, rua sem número, bairro, CEP. O CEP não vai junto da rua
// na busca estruturada: o Nominatim deixa de achar quando os dois vêm juntos.
export function buildGeocodeUrls({ street, number, neighborhood, city, state, cep } = {}) {
  const urls = [];
  const [st, nb, nh, ct, uf, zip] = [street, number, neighborhood, city, state, cep].map(clean);
  if (st && ct) {
    urls.push(url({ street: [nb, st].filter(Boolean).join(' '), city: ct, state: uf }));
    if (nb) urls.push(url({ street: st, city: ct, state: uf }));
  }
  if (nh && ct) urls.push(url({ q: [nh, ct, uf].filter(Boolean).join(', ') }));
  if (zip) urls.push(url({ postalcode: zip }));
  return urls;
}

export function parseNominatim(json) {
  const first = Array.isArray(json) ? json[0] : null;
  if (!first) return null;
  const lat = Number(first.lat);
  const lng = Number(first.lon);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

async function throttle() {
  const wait = lastCall + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastCall = Date.now();
}

export async function geocodeAddress(address, fetchFn = fetch) {
  const urls = buildGeocodeUrls(address);
  // Só é exato quando a rua veio com número e a primeira busca acertou.
  const precise = Boolean(clean(address?.street) && clean(address?.number) && clean(address?.city));
  for (const [i, u] of urls.entries()) {
    try {
      if (fetchFn === fetch) await throttle();
      const response = await fetchFn(u, { headers: { 'Accept-Language': 'pt-BR' } });
      if (!response.ok) continue;
      const point = parseNominatim(await response.json());
      if (point) return { ...point, precise: precise && i === 0 };
    } catch {
      return null;
    }
  }
  return null;
}
