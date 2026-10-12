// Faixas de horário por dia da semana (grade de abertura ou pico), de 30 em 30 minutos.
import { h } from './dom.js';
import { rangesValid, fromMinutes, SLOT_STEP } from '../lib/schedule.js';
import { WEEKDAY_LABELS } from '../lib/venue.js';

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // segunda a domingo
const TIMES = Array.from({ length: 1440 / SLOT_STEP + 1 }, (_, i) => fromMinutes(i * SLOT_STEP));
const short = (t) => String(t ?? '').slice(0, 5);

function timeSelect(label, value) {
  return h('select', { 'aria-label': label },
    TIMES.map((t) => h('option', { value: t, selected: t === short(value) }, t)));
}

export function createRangesEditor({ title, ranges = [], startKey, endKey, emptyLabel = 'Fechado' }) {
  const rows = new Map();

  const addRange = (weekday, start = '18:00', end = '22:00') => {
    const row = rows.get(weekday);
    const startSelect = timeSelect(`${WEEKDAY_LABELS[weekday]}: início`, start);
    const endSelect = timeSelect(`${WEEKDAY_LABELS[weekday]}: fim`, end);
    const item = h('li', { class: 'range-item' }, startSelect, h('span', { 'aria-hidden': 'true' }, 'às'), endSelect,
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', 'aria-label': `Remover faixa de ${WEEKDAY_LABELS[weekday]}`, onclick: () => { item.remove(); sync(); } }, '✕'));
    item.dataset.weekday = String(weekday);
    row.list.append(item);
    sync();
  };

  const sync = () => {
    for (const row of rows.values()) row.empty.hidden = row.list.children.length > 0;
  };

  const days = DAY_ORDER.map((weekday) => {
    const list = h('ul', { class: 'range-list' });
    const empty = h('span', { class: 'muted range-empty' }, emptyLabel);
    rows.set(weekday, { list, empty });
    return h('div', { class: 'range-day' },
      h('span', { class: 'range-day__label' }, WEEKDAY_LABELS[weekday]),
      h('div', { class: 'range-day__body' }, empty, list,
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', 'aria-label': `Adicionar faixa: ${WEEKDAY_LABELS[weekday]}`, onclick: () => addRange(weekday) }, 'Adicionar faixa')));
  });

  for (const r of ranges) addRange(r.weekday, short(r[startKey]), short(r[endKey]));
  sync();

  const read = () => [...rows.entries()].flatMap(([weekday, row]) => [...row.list.children].map((item) => {
    const [startSelect, endSelect] = item.querySelectorAll('select');
    return { weekday, [startKey]: startSelect.value, [endKey]: endSelect.value };
  }));

  return {
    el: h('fieldset', { class: 'fieldset range-editor' }, h('legend', {}, title), days),
    read,
    valid: () => rangesValid(read().map((r) => ({ group: r.weekday, start: r[startKey], end: r[endKey] }))),
  };
}
