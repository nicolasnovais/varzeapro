import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  toMinutes, fromMinutes, weekdayOf, addDays, saoPauloToday, freeStarts, priceFor, rangesValid, dayChipLabel, GOD_LEAD_MINUTES,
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

test('rótulo do dia nos chips da agenda', () => {
  assert.equal(dayChipLabel('2026-10-14', '2026-10-14'), 'Hoje');
  assert.equal(dayChipLabel('2026-10-15', '2026-10-14'), 'Amanhã');
  assert.equal(dayChipLabel('2026-10-17', '2026-10-14'), 'Sáb 17/10');
  assert.equal(dayChipLabel('2026-10-21', '2026-10-14'), 'Qua 21/10');
});

test('freeStarts: antecedência menor para o Deus', () => {
  const now = new Date('2026-10-20T13:10:00-03:00');
  const hours = [{ weekday: 2, opens: '00:00', closes: '24:00' }];
  const normal = freeStarts({ date: '2026-10-20', minutes: 60, hours, now });
  const god = freeStarts({ date: '2026-10-20', minutes: 60, hours, now, minLeadMinutes: GOD_LEAD_MINUTES });
  assert.equal(normal[0].start, '14:30');
  assert.equal(god[0].start, '13:30');
});
