# Fase 3B · Parte 1: libs (Tarefa 1)

Leia antes `00-overview.md`.

---

### Task 1: `lib/reservation.js`, rota da reserva, nav, ação rápida e paridade da agenda

**Files:**
- Create: `assets/js/lib/reservation.js`, `tests/reservation.test.js`
- Modify:
  - `assets/js/lib/url.js` e `tests/url.test.js`
  - `assets/js/lib/nav.js` e `tests/nav.test.js`
  - `assets/js/lib/quick-actions.js` e `tests/quick-actions.test.js`
  - `tests/schedule.test.js` (só testes novos)

**Interfaces:**
- Consumes: `teamHref(slug)` de `lib/url.js`; `freeStarts` de `lib/schedule.js`.
- Produces (Tarefas 3 a 7):
  - Constantes: `CANCEL_LIMIT_HOURS = 24`, `GUEST_LIMIT = 10`, `PAYMENT_MODES` (`{ each, captain }` → rótulo) e `STATUS_LABELS` (status → rótulo).
  - `isOpenReservation(r, now = new Date())` devolve um booleano.
  - `teamCancelState(r, now = new Date())` devolve `'ok' | 'too_late' | 'closed'`.
  - `canAnswer(r, now = new Date())` devolve um booleano.
  - `formatSlot(startsAt, minutes)` devolve uma string no fuso de São Paulo, no formato `qua, 21/10 · 19h00–20h00`.
  - `formatTimeRange(startsAt, minutes)` devolve só o intervalo, no formato `19h00–20h00`.
  - `reservationHref(id)` em `lib/url.js` devolve `/app/reserva.html?id=<id>`.
  - `navSection('/app/reserva.html')` devolve `'courts'`.
  - `visibleActions(ctx)`: para capitão e vice, a primeira ação passa a ser `{ id: 'book-court', label: 'Reservar quadra', icon: 'court', href: '/app/quadras.html' }`, no lugar de `search-court`.
  - `r` é qualquer objeto com `status`, `starts_at` e `ends_at` (strings ISO).

- [ ] **Step 1: Write the failing tests**

`tests/reservation.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANCEL_LIMIT_HOURS, GUEST_LIMIT, PAYMENT_MODES, STATUS_LABELS,
  isOpenReservation, teamCancelState, canAnswer, formatSlot, formatTimeRange,
} from '../assets/js/lib/reservation.js';

const NOW = new Date('2026-10-20T12:00:00-03:00');
const res = (status, startsAt, minutes = 60) => {
  const start = new Date(startsAt);
  return { status, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + minutes * 60000).toISOString() };
};

test('constantes da spec', () => {
  assert.equal(CANCEL_LIMIT_HOURS, 24);
  assert.equal(GUEST_LIMIT, 10);
  assert.deepEqual(Object.keys(PAYMENT_MODES), ['each', 'captain']);
  assert.deepEqual(Object.keys(STATUS_LABELS),
    ['pending', 'confirmed', 'rejected', 'cancelled_team', 'cancelled_owner', 'no_show', 'completed']);
});

test('reserva aberta: pendente antes do início, confirmada antes do fim', () => {
  assert.equal(isOpenReservation(res('pending', '2026-10-21T19:00:00-03:00'), NOW), true);
  assert.equal(isOpenReservation(res('pending', '2026-10-20T11:30:00-03:00'), NOW), false, 'pendente com início passado');
  assert.equal(isOpenReservation(res('confirmed', '2026-10-20T11:30:00-03:00'), NOW), true, 'confirmada em andamento');
  assert.equal(isOpenReservation(res('confirmed', '2026-10-20T10:00:00-03:00'), NOW), false, 'confirmada encerrada');
  assert.equal(isOpenReservation(res('rejected', '2026-10-21T19:00:00-03:00'), NOW), false);
});

test('time cancela confirmada só até 24 h antes; pendente até o início', () => {
  assert.equal(teamCancelState(res('confirmed', '2026-10-21T12:00:00-03:00'), NOW), 'ok', 'exatamente 24 h');
  assert.equal(teamCancelState(res('confirmed', '2026-10-21T11:30:00-03:00'), NOW), 'too_late');
  assert.equal(teamCancelState(res('pending', '2026-10-20T13:00:00-03:00'), NOW), 'ok');
  assert.equal(teamCancelState(res('pending', '2026-10-20T11:00:00-03:00'), NOW), 'closed');
  assert.equal(teamCancelState(res('cancelled_owner', '2026-10-22T19:00:00-03:00'), NOW), 'closed');
});

test('dono responde só pedido pendente com início no futuro', () => {
  assert.equal(canAnswer(res('pending', '2026-10-20T12:30:00-03:00'), NOW), true);
  assert.equal(canAnswer(res('pending', '2026-10-20T12:00:00-03:00'), NOW), false);
  assert.equal(canAnswer(res('confirmed', '2026-10-21T19:00:00-03:00'), NOW), false);
});

test('horário no fuso de São Paulo, independente do fuso do aparelho', () => {
  assert.equal(formatSlot('2026-10-21T22:00:00Z', 60), 'qua, 21/10 · 19h00–20h00');
  assert.equal(formatSlot('2026-10-24T01:30:00Z', 90), 'sex, 23/10 · 22h30–00h00');
  assert.equal(formatSlot('2026-11-01T11:00:00Z', 120), 'dom, 01/11 · 08h00–10h00');
  assert.equal(formatTimeRange('2026-10-21T22:00:00Z', 90), '19h00–20h30');
});
```

Em `tests/url.test.js`, acrescente `reservationHref` ao import de `../assets/js/lib/url.js` e, no fim do arquivo:

```js
test('link da reserva', () => {
  assert.equal(reservationHref(42), '/app/reserva.html?id=42');
});
```

Em `tests/nav.test.js`, dentro do objeto `cases` do teste `'seção ativa por caminho'`, acrescente a linha:

```js
    '/app/reserva.html': 'courts',
```

Em `tests/quick-actions.test.js`, troque o teste `'capitão e vice convidam, com link para a aba Gestão'` inteiro por:

```js
test('capitão e vice reservam e convidam, com link para a aba Gestão', () => {
  for (const role of ['captain', 'vice']) {
    const actions = visibleActions({ ...base, membership: { role, team } });
    assert.deepEqual(actions.map((a) => a.id), ['book-court', 'invite', 'new-venue'], role);
    const book = actions.find((a) => a.id === 'book-court');
    assert.equal(book.label, 'Reservar quadra');
    assert.equal(book.icon, 'court');
    assert.equal(book.href, '/app/quadras.html');
    assert.equal(actions.find((a) => a.id === 'invite').href, '/app/time.html?t=unidos-da-vila#gestao');
  }
});
```

No fim de `tests/schedule.test.js`, acrescente os casos de paridade com `vp_check_slot` (Tarefa 2):

```js
test('paridade com o banco: ocupado encostado não bloqueia', () => {
  const busy = [{ starts_at: '2026-10-14T19:00:00-03:00', ends_at: '2026-10-14T20:00:00-03:00' }];
  assert.deepEqual(starts({ date: WED, minutes: 60, hours: grid('18:00', '21:00'), busy }), ['18:00', '20:00']);
});

test('paridade com o banco: pico termina antes do fim da faixa', () => {
  const slots = freeStarts({
    date: WED, minutes: 60, now: NOW, hours: grid('18:00', '23:00'), peaks: [{ weekday: 3, starts: '19:00', ends: '21:00' }],
  });
  const peak = Object.fromEntries(slots.map((s) => [s.start, s.isPeak]));
  assert.equal(peak['20:30'], true);
  assert.equal(peak['21:00'], false);
});

test('paridade com o banco: 1 h 30 até a meia-noite', () => {
  const list = starts({ date: WED, minutes: 90, hours: grid('18:00', '24:00') });
  assert.equal(list.at(-1), '22:30');
});

test('paridade com o banco: faixas vizinhas não se somam', () => {
  const list = starts({
    date: WED, minutes: 60, hours: grid('18:00', '20:00'), extras: [{ day: WED, starts: '20:00', ends: '22:00' }],
  });
  assert.deepEqual(list, ['18:00', '18:30', '19:00', '20:00', '20:30', '21:00']);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/reservation.test.js tests/url.test.js tests/nav.test.js tests/quick-actions.test.js tests/schedule.test.js`

Expected: FAIL. Os motivos esperados são:
- `reservation.js` não existe;
- `reservationHref` é `undefined`;
- `/app/reserva.html` dá `null` em vez de `'courts'`;
- a primeira ação do capitão é `search-court`.

Os quatro testes novos de `schedule.test.js` já devem **passar**, porque documentam a regra atual. Se algum falhar, pare e reporte NEEDS_CONTEXT: a regra do cliente diverge da spec.

- [ ] **Step 3: Write minimal implementation**

`assets/js/lib/reservation.js`:

```js
// Regras de reserva usadas pelas telas. O banco aplica as mesmas em public.cancel_reservation e
// public.answer_reservation (0008). Mantenha as duas iguais.
export const CANCEL_LIMIT_HOURS = 24;
export const GUEST_LIMIT = 10;

export const PAYMENT_MODES = {
  each: 'Cada um paga o seu',
  captain: 'O capitão paga o total',
};

export const STATUS_LABELS = {
  pending: 'Aguardando o dono',
  confirmed: 'Confirmada',
  rejected: 'Recusada',
  cancelled_team: 'Cancelada pelo time',
  cancelled_owner: 'Cancelada pelo dono',
  no_show: 'Não compareceu',
  completed: 'Concluída',
};

const HOUR_MS = 3600000;
// America/Sao_Paulo não tem horário de verão desde 2019.
const SP_OFFSET_MS = -3 * HOUR_MS;
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function isOpenReservation(r, now = new Date()) {
  const t = now.getTime();
  if (r.status === 'pending') return Date.parse(r.starts_at) > t;
  if (r.status === 'confirmed') return Date.parse(r.ends_at) > t;
  return false;
}

export function teamCancelState(r, now = new Date()) {
  if (!isOpenReservation(r, now)) return 'closed';
  if (r.status === 'confirmed' && Date.parse(r.starts_at) - now.getTime() < CANCEL_LIMIT_HOURS * HOUR_MS) return 'too_late';
  return 'ok';
}

export function canAnswer(r, now = new Date()) {
  return r.status === 'pending' && Date.parse(r.starts_at) > now.getTime();
}

const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad(d.getUTCHours())}h${pad(d.getUTCMinutes())}`;

export function formatTimeRange(startsAt, minutes) {
  const start = new Date(Date.parse(startsAt) + SP_OFFSET_MS);
  const end = new Date(start.getTime() + minutes * 60000);
  return `${hhmm(start)}–${hhmm(end)}`;
}

export function formatSlot(startsAt, minutes) {
  const start = new Date(Date.parse(startsAt) + SP_OFFSET_MS);
  return `${WEEKDAYS[start.getUTCDay()]}, ${pad(start.getUTCDate())}/${pad(start.getUTCMonth() + 1)} · ${formatTimeRange(startsAt, minutes)}`;
}
```

Em `assets/js/lib/url.js`, logo depois da função `venueManageHref`, acrescente:

```js
export function reservationHref(id) {
  return `/app/reserva.html?id=${encodeURIComponent(id)}`;
}
```

Em `assets/js/lib/nav.js`, na linha de `courts` dentro de `SECTIONS`, acrescente `'/app/reserva.html'` à lista. Ela fica assim:

```js
  ['courts', ['/app/quadras.html', '/app/quadra.html', '/app/local.html', '/app/local-novo.html', '/app/reserva.html', '/quadra/']],
```

Em `assets/js/lib/quick-actions.js`, troque a linha da ação `search-court` por estas duas:

```js
  { id: 'book-court', label: 'Reservar quadra', icon: 'court', href: () => '/app/quadras.html', visible: ({ membership }) => isStaff(membership) },
  { id: 'search-court', label: 'Buscar quadra', icon: 'search', href: () => '/app/quadras.html', visible: ({ membership }) => !isStaff(membership) },
```

Os testes de jogador sem time e de jogador comum continuam esperando `search-court` e passam sem mudança.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/reservation.test.js tests/url.test.js tests/nav.test.js tests/quick-actions.test.js tests/schedule.test.js && npm test`

Expected: PASS em tudo. O total sobe de 140 para 150 (5 em `reservation`, 1 em `url`, 4 em `schedule`).

- [ ] **Step 5: Commit**

```bash
git add assets/js/lib/reservation.js assets/js/lib/url.js assets/js/lib/nav.js assets/js/lib/quick-actions.js \
  tests/reservation.test.js tests/url.test.js tests/nav.test.js tests/quick-actions.test.js tests/schedule.test.js
git commit -m "feat: add reservation rules, route and quick action

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, faça a rotina de entrega. Esta tarefa não depende da migração.
