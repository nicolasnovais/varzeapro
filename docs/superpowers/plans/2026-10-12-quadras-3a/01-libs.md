# Fase 3A · Parte 1: bibliotecas puras (Tarefas 1 e 2)

Leia antes `00-overview.md` (Global Constraints e Esclarecimentos).

---

### Task 1: Regras de local e rotas de quadra

**Files:**
- Create: `assets/js/lib/venue.js`
- Modify: `assets/js/lib/url.js` (acrescentar três funções no fim)
- Test: `tests/venue.test.js` (novo), `tests/url.test.js` (acrescentar)

**Interfaces:**
- Produces (`lib/venue.js`):
  - `PRICE_OPTIONS: number[]`, centavos `[500, 1000, …, 5000]`.
  - `DURATIONS = [60, 90, 120]`, `DURATION_LABELS = { 60: '1 h', 90: '1 h 30', 120: '2 h' }`.
  - `PIX_KEY_TYPES = { cpf, cnpj, email, phone, random }` com rótulos em pt-BR.
  - `VENUE_STATUS_LABELS` para `draft`, `pending`, `approved`, `rejected` e `suspended`.
  - `PHOTO_LIMITS = { min: 2, max: 8 }`, `DUPLICATE_RADIUS_M = 100`, `WEEKDAY_LABELS` (domingo = 0).
  - `onlyDigits(raw): string`.
  - `normalizeCep(raw): string | null` e `formatCep(cep): string`.
  - `normalizePhone(raw): string | null` e `formatPhone(digits): string`.
  - `normalizePixKey(type, raw): string | null`.
  - `isValidPrice(cents): boolean` e `formatCents(cents): string`, por exemplo `'R$ 15,00'`.
  - `haversineMeters({ lat, lng }, { lat, lng }): number`.
  - `googleMapsUrl(lat, lng): string`.
  - `venueMissing({ venue, photos, courts }): string[]`. `courts` tem itens `{ active, hours, prices }`, em que `hours` e `prices` são contagens.
- Produces (`lib/url.js`): `venueSlugFromLocation(pathname, search)`, `venueHref(slug)` e `venueManageHref(id)`.

- [ ] **Step 1: Escrever os testes que falham**

`tests/venue.test.js`:

```js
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
```

Em `tests/url.test.js`, acrescente `venueSlugFromLocation, venueHref, venueManageHref` ao import de `../assets/js/lib/url.js` e, no fim:

```js
test('slug de quadra pelo caminho ou pela query', () => {
  assert.equal(venueSlugFromLocation('/quadra/arena-vila-galvao', ''), 'arena-vila-galvao');
  assert.equal(venueSlugFromLocation('/app/quadra.html', '?q=Arena-Centro'), 'arena-centro');
  assert.equal(venueSlugFromLocation('/quadra/%E0%A4%A', ''), null);
  assert.equal(venueSlugFromLocation('/app/quadra.html', '?q=<script>'), null);
  assert.equal(venueHref('arena-centro'), '/app/quadra.html?q=arena-centro');
  assert.equal(venueManageHref(12), '/app/local.html?id=12');
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test tests/venue.test.js tests/url.test.js`
Expected: FAIL (`Cannot find module .../lib/venue.js` e funções de url não exportadas).

- [ ] **Step 3: Implementar**

`assets/js/lib/venue.js`:

```js
// Regras de local e quadra compartilhadas entre telas e testes. O banco repete as críticas.

export const PRICE_OPTIONS = Array.from({ length: 10 }, (_, i) => (i + 1) * 500);
export const DURATIONS = [60, 90, 120];
export const DURATION_LABELS = { 60: '1 h', 90: '1 h 30', 120: '2 h' };
export const PIX_KEY_TYPES = { cpf: 'CPF', cnpj: 'CNPJ', email: 'E-mail', phone: 'Celular', random: 'Chave aleatória' };
export const VENUE_STATUS_LABELS = {
  draft: 'Rascunho', pending: 'Em análise', approved: 'Aprovado', rejected: 'Recusado', suspended: 'Suspenso',
};
export const PHOTO_LIMITS = { min: 2, max: 8 };
export const DUPLICATE_RADIUS_M = 100;
export const WEEKDAY_LABELS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// DDD + fixo (8 dígitos começando de 2 a 5) ou celular (9 + 8 dígitos).
const PHONE_RE = /^[1-9][1-9](?:[2-5][0-9]{7}|9[0-9]{8})$/;

export const onlyDigits = (raw) => String(raw ?? '').replace(/\D/g, '');

export function normalizeCep(raw) {
  const digits = onlyDigits(raw);
  return digits.length === 8 ? digits : null;
}

export function formatCep(cep) {
  return /^\d{8}$/.test(cep ?? '') ? `${cep.slice(0, 5)}-${cep.slice(5)}` : '';
}

export function normalizePhone(raw) {
  let digits = onlyDigits(raw);
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) digits = digits.slice(2);
  return PHONE_RE.test(digits) ? digits : null;
}

export function formatPhone(digits) {
  const d = String(digits ?? '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

function cpfOk(d) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (len) => {
    let sum = 0;
    for (let i = 0; i < len; i += 1) sum += Number(d[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

function cnpjOk(d) {
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  const dv = (len) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < len; i += 1) sum += Number(d[i]) * weights[i];
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}

// Devolve a chave no formato gravado no banco, ou null se for inválida para o tipo.
export function normalizePixKey(type, raw) {
  const value = String(raw ?? '').trim();
  switch (type) {
    case 'cpf': {
      const digits = onlyDigits(value);
      return cpfOk(digits) ? digits : null;
    }
    case 'cnpj': {
      const digits = onlyDigits(value);
      return cnpjOk(digits) ? digits : null;
    }
    case 'email': {
      const email = value.toLowerCase();
      return email.length <= 77 && EMAIL_RE.test(email) ? email : null;
    }
    case 'phone': {
      const phone = normalizePhone(value);
      return phone ? `+55${phone}` : null;
    }
    case 'random': {
      const key = value.toLowerCase();
      return UUID_RE.test(key) ? key : null;
    }
    default:
      return null;
  }
}

export function isValidPrice(cents) {
  return PRICE_OPTIONS.includes(cents);
}

export function formatCents(cents) {
  return `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`;
}

// Mesma fórmula de public.venues_near no banco. Mantenha as duas iguais.
export function haversineMeters(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function googleMapsUrl(lat, lng) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

// Mesmos requisitos de public.submit_venue. Mantenha os dois iguais.
export function venueMissing({ venue, photos = [], courts = [] }) {
  const v = venue ?? {};
  const missing = [];
  if (!v.cep || !v.street || !v.number || !v.neighborhood || !v.city || !v.state) missing.push('Endereço completo');
  if (v.lat == null || v.lng == null) missing.push('Pino no mapa');
  if (photos.length < PHOTO_LIMITS.min || photos.length > PHOTO_LIMITS.max) missing.push('De 2 a 8 fotos');
  if (!photos.some((p) => p.kind === 'facade')) missing.push('Foto da fachada');
  if (!v.phone) missing.push('Telefone');
  if (!v.pix_key || !v.pix_key_type) missing.push('Chave Pix');
  if (!courts.some((c) => c.active && c.hours > 0 && c.prices > 0)) missing.push('Uma quadra ativa com horário e preço');
  return missing;
}
```

No fim de `assets/js/lib/url.js`:

```js
// Lê o slug de /quadra/{slug} (Vercel) ou de ?q={slug} (local).
export function venueSlugFromLocation(pathname, search) {
  const slug = (fromPathOrQuery(pathname, search, 'quadra', 'q') ?? '').trim().toLowerCase();
  return SLUG_RE.test(slug) ? slug : null;
}

export function venueHref(slug) {
  return `/app/quadra.html?q=${encodeURIComponent(slug)}`;
}

export function venueManageHref(id) {
  return `/app/local.html?id=${encodeURIComponent(id)}`;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS em tudo.

- [ ] **Step 5: Commit e entrega**

```bash
git add assets/js/lib/venue.js assets/js/lib/url.js tests/venue.test.js tests/url.test.js
git commit -m "feat: add venue validation rules and court routes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.

---

### Task 2: Horários livres da quadra

**Files:**
- Create: `assets/js/lib/schedule.js`
- Test: `tests/schedule.test.js`

**Interfaces:**
- Produces:
  - `SLOT_STEP = 30`, `MIN_LEAD_MINUTES = 60`, `MAX_DAYS_AHEAD = 60`.
  - `toMinutes('HH:MM'): number | null` e `fromMinutes(n): 'HH:MM'`.
  - `weekdayOf('YYYY-MM-DD'): 0..6`, `addDays('YYYY-MM-DD', n)` e `saoPauloToday(now): 'YYYY-MM-DD'`.
  - `freeStarts({ date, minutes, hours, extras, peaks, busy, now }): Array<{ start, startsAt, endsAt, isPeak }>`:
    - `hours` e `peaks` têm o formato `{ weekday, opens|starts, closes|ends }`, com horários `'HH:MM'` ou `'HH:MM:SS'`;
    - `extras` tem o formato `{ day, starts, ends }`;
    - `busy` tem o formato `{ starts_at, ends_at }` em ISO;
    - `startsAt` e `endsAt` saem em ISO UTC.
  - `priceFor(prices, minutes, isPeak): number | null`, em que `prices` tem o formato `{ minutes, price_cents, peak_price_cents }`.
  - `rangesValid(ranges): boolean`, em que `ranges` tem o formato `{ group, start, end }`.

Regra (é a mesma que a 3B vai repetir em SQL):
- um início é válido se o intervalo inteiro cabe **numa** faixa do dia, da grade ou de um horário extra;
- os inícios caem em múltiplos de 30 minutos;
- o intervalo não toca nenhum intervalo ocupado;
- o início fica entre `now + 60 min` e `now + 60 dias`.

O pico vale quando o início está dentro de uma faixa de pico do mesmo dia da semana.

- [ ] **Step 1: Escrever os testes que falham**

`tests/schedule.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  toMinutes, fromMinutes, weekdayOf, addDays, saoPauloToday, freeStarts, priceFor, rangesValid,
} from '../assets/js/lib/schedule.js';

const WED = '2026-10-14'; // quarta-feira
const NOW = new Date('2026-10-12T12:00:00-03:00');
const grid = (opens, closes, weekday = 3) => [{ weekday, opens, closes }];
const starts = (args) => freeStarts({ now: NOW, ...args }).map((s) => s.start);

test('conversões de hora e data', () => {
  assert.equal(toMinutes('18:30'), 1110);
  assert.equal(toMinutes('18:30:00'), 1110);
  assert.equal(toMinutes('24:00'), 1440);
  assert.equal(toMinutes('x'), null);
  assert.equal(fromMinutes(1110), '18:30');
  assert.equal(weekdayOf(WED), 3);
  assert.equal(addDays('2026-10-31', 1), '2026-11-01');
  assert.equal(addDays(WED, -3), '2026-10-11');
  assert.equal(saoPauloToday(new Date('2026-10-13T02:00:00Z')), '2026-10-12');
});

test('grade simples gera inícios a cada 30 minutos', () => {
  assert.deepEqual(starts({ date: WED, minutes: 60, hours: grid('18:00', '22:00') }),
    ['18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00']);
  assert.deepEqual(starts({ date: WED, minutes: 120, hours: grid('18:00', '22:00') }),
    ['18:00', '18:30', '19:00', '19:30', '20:00']);
});

test('duas faixas no mesmo dia', () => {
  const hours = [{ weekday: 3, opens: '08:00', closes: '10:00' }, { weekday: 3, opens: '18:00', closes: '20:00' }];
  assert.deepEqual(starts({ date: WED, minutes: 90, hours }), ['08:00', '08:30', '18:00', '18:30']);
});

test('pico vale pelo início do horário', () => {
  const slots = freeStarts({
    date: WED, minutes: 60, now: NOW, hours: grid('18:00', '22:00'), peaks: [{ weekday: 3, starts: '19:00', ends: '22:00' }],
  });
  assert.deepEqual(slots.filter((s) => s.isPeak).map((s) => s.start), ['19:00', '19:30', '20:00', '20:30', '21:00']);
  assert.equal(slots[0].isPeak, false);
});

test('intervalo ocupado tira os inícios que se sobrepõem', () => {
  const busy = [{ starts_at: '2026-10-14T19:00:00-03:00', ends_at: '2026-10-14T20:00:00-03:00' }];
  assert.deepEqual(starts({ date: WED, minutes: 60, hours: grid('18:00', '22:00'), busy }),
    ['18:00', '20:00', '20:30', '21:00']);
});

test('horário extra abre fora da grade só na data dele', () => {
  const extras = [{ day: WED, starts: '10:00', ends: '12:00' }, { day: '2026-10-15', starts: '10:00', ends: '12:00' }];
  assert.deepEqual(starts({ date: WED, minutes: 60, extras }), ['10:00', '10:30', '11:00']);
});

test('dia sem grade não tem horário', () => {
  assert.deepEqual(starts({ date: WED, minutes: 60, hours: grid('18:00', '22:00', 2) }), []);
});

test('antecedência mínima de 1 hora e máxima de 60 dias', () => {
  const now = new Date('2026-10-14T17:30:00-03:00');
  assert.deepEqual(freeStarts({ date: WED, minutes: 60, now, hours: grid('18:00', '20:00') }).map((s) => s.start),
    ['18:30', '19:00']);
  assert.deepEqual(starts({ date: '2026-12-16', minutes: 60, hours: grid('18:00', '20:00') }), []);
});

test('faixa desalinhada arredonda o início e fechamento à meia-noite vale', () => {
  assert.deepEqual(starts({ date: WED, minutes: 60, hours: grid('18:15', '20:00') }), ['18:30', '19:00']);
  assert.deepEqual(starts({ date: WED, minutes: 120, hours: grid('20:00', '24:00') }), ['20:00', '20:30', '21:00', '21:30', '22:00']);
});

test('início e fim saem em UTC no fuso de São Paulo', () => {
  const [first] = freeStarts({ date: WED, minutes: 90, now: NOW, hours: grid('18:00', '22:00') });
  assert.equal(first.startsAt, '2026-10-14T21:00:00.000Z');
  assert.equal(first.endsAt, '2026-10-14T22:30:00.000Z');
});

test('priceFor escolhe o preço normal ou de pico da duração', () => {
  const prices = [{ minutes: 60, price_cents: 1000, peak_price_cents: 1500 }];
  assert.equal(priceFor(prices, 60, false), 1000);
  assert.equal(priceFor(prices, 60, true), 1500);
  assert.equal(priceFor(prices, 90, false), null);
});

test('rangesValid recusa faixa invertida, fora de 30 em 30 ou sobreposta', () => {
  assert.equal(rangesValid([{ group: 1, start: '08:00', end: '10:00' }, { group: 1, start: '10:00', end: '12:00' }]), true);
  assert.equal(rangesValid([{ group: 1, start: '08:00', end: '10:00' }, { group: 2, start: '09:00', end: '11:00' }]), true);
  assert.equal(rangesValid([{ group: 1, start: '08:00', end: '10:00' }, { group: 1, start: '09:30', end: '11:00' }]), false);
  assert.equal(rangesValid([{ group: 1, start: '10:00', end: '08:00' }]), false);
  assert.equal(rangesValid([{ group: 1, start: '08:15', end: '10:00' }]), false);
  assert.equal(rangesValid([{ group: 1, start: '08:00', end: '24:30' }]), false);
  assert.equal(rangesValid([]), true);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test tests/schedule.test.js`
Expected: FAIL com `Cannot find module .../lib/schedule.js`.

- [ ] **Step 3: Implementar**

`assets/js/lib/schedule.js`:

```js
// Horários livres de uma quadra num dia. Mesma regra de public.request_reservation (Fase 3B).
// Mantenha as duas iguais.

export const SLOT_STEP = 30;
export const MIN_LEAD_MINUTES = 60;
export const MAX_DAYS_AHEAD = 60;
// America/Sao_Paulo não tem horário de verão desde 2019.
const TZ_OFFSET = '-03:00';
const DAY_MS = 86400000;

export function toMinutes(hhmm) {
  const match = /^(\d{2}):(\d{2})/.exec(hhmm ?? '');
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function fromMinutes(total) {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function weekdayOf(date) {
  return new Date(`${date}T12:00:00${TZ_OFFSET}`).getUTCDay();
}

export function addDays(date, n) {
  return new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

export function saoPauloToday(now = new Date()) {
  return new Date(now.getTime() - 3 * 3600000).toISOString().slice(0, 10);
}

export function freeStarts({ date, minutes, hours = [], extras = [], peaks = [], busy = [], now = new Date() }) {
  const weekday = weekdayOf(date);
  const windows = [
    ...hours.filter((h) => h.weekday === weekday).map((h) => [toMinutes(h.opens), toMinutes(h.closes)]),
    ...extras.filter((e) => e.day === date).map((e) => [toMinutes(e.starts), toMinutes(e.ends)]),
  ];
  const busyMs = busy.map((b) => [Date.parse(b.starts_at), Date.parse(b.ends_at)]);
  const earliest = now.getTime() + MIN_LEAD_MINUTES * 60000;
  const latest = now.getTime() + MAX_DAYS_AHEAD * DAY_MS;

  const candidates = new Set();
  for (const [open, close] of windows) {
    for (let t = Math.ceil(open / SLOT_STEP) * SLOT_STEP; t + minutes <= close; t += SLOT_STEP) candidates.add(t);
  }

  return [...candidates].sort((a, b) => a - b).flatMap((t) => {
    const startMs = Date.parse(`${date}T${fromMinutes(t)}:00${TZ_OFFSET}`);
    const endMs = startMs + minutes * 60000;
    if (startMs < earliest || startMs > latest) return [];
    if (busyMs.some(([busyStart, busyEnd]) => startMs < busyEnd && busyStart < endMs)) return [];
    const isPeak = peaks.some((p) => p.weekday === weekday && toMinutes(p.starts) <= t && t < toMinutes(p.ends));
    return [{ start: fromMinutes(t), startsAt: new Date(startMs).toISOString(), endsAt: new Date(endMs).toISOString(), isPeak }];
  });
}

export function priceFor(prices, minutes, isPeak) {
  const entry = prices.find((p) => p.minutes === minutes);
  if (!entry) return null;
  return isPeak ? entry.peak_price_cents : entry.price_cents;
}

// Faixas do mesmo grupo (dia da semana ou data) não podem se sobrepor. Mesma regra do banco.
export function rangesValid(ranges) {
  const parsed = ranges.map((r) => ({ group: String(r.group), start: toMinutes(r.start), end: toMinutes(r.end) }));
  const bad = (r) => r.start == null || r.end == null || r.start % SLOT_STEP || r.end % SLOT_STEP
    || r.start >= r.end || r.end > 1440;
  if (parsed.some(bad)) return false;
  const sorted = [...parsed].sort((a, b) => a.group.localeCompare(b.group) || a.start - b.start);
  return sorted.every((r, i) => i === 0 || sorted[i - 1].group !== r.group || sorted[i - 1].end <= r.start);
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS em tudo.

- [ ] **Step 5: Commit e entrega**

```bash
git add assets/js/lib/schedule.js tests/schedule.test.js
git commit -m "feat: compute free court start times from weekly schedule

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.
