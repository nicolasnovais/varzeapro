// Preço por jogador de cada duração, só da lista fixa (R$ 5 a R$ 50).
import { h } from './dom.js';
import { PRICE_OPTIONS, DURATIONS, DURATION_LABELS, formatCents } from '../lib/venue.js';

function priceSelect(label, value) {
  return h('select', { 'aria-label': label },
    PRICE_OPTIONS.map((cents) => h('option', { value: cents, selected: cents === value }, formatCents(cents))));
}

export function createPricePicker({ prices = [] }) {
  const rows = DURATIONS.map((minutes) => {
    const current = prices.find((p) => p.minutes === minutes);
    const offer = h('input', { type: 'checkbox', checked: Boolean(current), 'aria-label': `Oferecer ${DURATION_LABELS[minutes]}` });
    const normal = priceSelect(`${DURATION_LABELS[minutes]}: preço normal por jogador`, current?.price_cents ?? 1000);
    const peak = priceSelect(`${DURATION_LABELS[minutes]}: preço de pico por jogador`, current?.peak_price_cents ?? 1500);
    const sync = () => { normal.disabled = !offer.checked; peak.disabled = !offer.checked; };
    offer.addEventListener('change', sync);
    sync();
    return {
      minutes, offer, normal, peak,
      el: h('div', { class: 'price-row' },
        h('label', { class: 'price-row__offer' }, offer, ` ${DURATION_LABELS[minutes]}`),
        h('label', { class: 'price-row__field' }, h('small', {}, 'Normal'), normal),
        h('label', { class: 'price-row__field' }, h('small', {}, 'Pico'), peak)),
    };
  });

  return {
    el: h('fieldset', { class: 'fieldset price-picker' },
      h('legend', {}, 'Preço por jogador'),
      h('p', { class: 'field-hint' }, 'Marque as durações que você oferece. O valor é cobrado de cada jogador.'),
      rows.map((r) => r.el)),
    read: () => rows.filter((r) => r.offer.checked).map((r) => ({
      minutes: r.minutes, price_cents: Number(r.normal.value), peak_price_cents: Number(r.peak.value),
    })),
  };
}
