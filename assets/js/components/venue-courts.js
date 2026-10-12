// Quadras do local: dados, grade semanal, pico, preços, horários extras e bloqueios.
import { h } from './dom.js';
import { showToast, notifyError } from './toast.js';
import { createRangesEditor } from './schedule-editor.js';
import { createPricePicker } from './price-picker.js';
import {
  saveCourt, setCourtHours, setCourtPeaks, setCourtPrices, addCourtExtra, removeCourtExtra, addCourtBlock, removeCourtBlock,
} from '../core/api.js';
import { withBusy } from './form-utils.js';
import { MODALITIES } from '../lib/team.js';
import { saoPauloToday, fromMinutes, SLOT_STEP } from '../lib/schedule.js';

const TIMES = Array.from({ length: 1440 / SLOT_STEP + 1 }, (_, i) => fromMinutes(i * SLOT_STEP));
const short = (t) => String(t ?? '').slice(0, 5);
const when = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

async function run(action, success, context, onChange) {
  try {
    await action();
    showToast(success, 'success');
    await onChange();
  } catch (err) {
    notifyError(err, context);
  }
}

function timeSelect(name, label, value) {
  return h('select', { name, 'aria-label': label }, TIMES.map((t) => h('option', { value: t, selected: t === value }, t)));
}

function courtForm(venue, court, onChange) {
  const form = h('form', { class: 'court-form', novalidate: true },
    h('input', { name: 'name', value: court?.name ?? '', maxlength: '30', 'aria-label': 'Nome da quadra', placeholder: 'Ex.: Campo 1' }),
    h('select', { name: 'modality', 'aria-label': 'Modalidade' },
      Object.entries(MODALITIES).map(([value, m]) => h('option', { value, selected: court?.modality === value }, m.label))),
    court ? h('label', { class: 'court-form__active' },
      h('input', { type: 'checkbox', name: 'active', checked: court.active }), ' Ativa') : null,
    h('button', { class: 'btn btn--secondary btn--sm', type: 'submit' }, court ? 'Salvar' : 'Adicionar quadra'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = form.elements.namedItem('name').value.trim();
    if (name.length < 2) {
      showToast('Dê um nome à quadra (2 a 30 caracteres).', 'error');
      return;
    }
    withBusy(form, () => run(() => saveCourt(venue.id, {
      id: court?.id, name, modality: form.elements.namedItem('modality').value,
      active: court ? form.elements.namedItem('active').checked : true,
    }), court ? 'Quadra salva.' : 'Quadra adicionada.', 'court-save', onChange), 'court-save');
  });
  return form;
}

function extrasBlock(court, onChange) {
  const today = saoPauloToday();
  const form = h('form', { class: 'inline-form', novalidate: true },
    h('input', { type: 'date', name: 'day', min: today, 'aria-label': 'Data' }),
    timeSelect('starts', 'Início', '08:00'),
    timeSelect('ends', 'Fim', '12:00'),
    h('button', { class: 'btn btn--ghost btn--sm', type: 'submit' }, 'Abrir horário extra'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const get = (n) => form.elements.namedItem(n).value;
    if (!get('day')) return showToast('Escolha a data.', 'error');
    return withBusy(form, () => run(() => addCourtExtra(court.id, { day: get('day'), starts: get('starts'), ends: get('ends') }),
      'Horário extra aberto.', 'court-extra', onChange), 'court-extra');
  });
  const upcoming = (court.extras ?? []).filter((e) => e.day >= today).sort((a, b) => a.day.localeCompare(b.day));
  return h('div', { class: 'stack' },
    h('h4', {}, 'Horários extras'),
    h('p', { class: 'field-hint' }, 'Abre a quadra numa data fora da grade semanal.'),
    h('ul', { class: 'exception-list' }, upcoming.length ? upcoming.map((e) => h('li', {},
      `${e.day.split('-').reverse().join('/')} · ${short(e.starts)} às ${short(e.ends)}`,
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => run(() => removeCourtExtra(e.id), 'Horário removido.', 'court-extra', onChange) }, 'Remover')))
      : [h('li', { class: 'muted' }, 'Nenhum.')]),
    form);
}

function blocksBlock(court, onChange) {
  const form = h('form', { class: 'inline-form', novalidate: true },
    h('input', { type: 'datetime-local', name: 'starts', 'aria-label': 'Início do bloqueio', step: '1800' }),
    h('input', { type: 'datetime-local', name: 'ends', 'aria-label': 'Fim do bloqueio', step: '1800' }),
    h('input', { name: 'reason', maxlength: '120', placeholder: 'Motivo (opcional)', 'aria-label': 'Motivo' }),
    h('button', { class: 'btn btn--ghost btn--sm', type: 'submit' }, 'Bloquear'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const get = (n) => form.elements.namedItem(n).value;
    if (!get('starts') || !get('ends')) return showToast('Informe início e fim.', 'error');
    // datetime-local vem sem fuso: a agenda é sempre de São Paulo.
    const iso = (v) => new Date(`${v}:00-03:00`).toISOString();
    return withBusy(form, () => run(() => addCourtBlock(court.id, { startsAt: iso(get('starts')), endsAt: iso(get('ends')), reason: get('reason') }),
      'Horário bloqueado.', 'court-block', onChange), 'court-block');
  });
  const upcoming = (court.blocks ?? []).filter((b) => new Date(b.ends_at) > new Date())
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return h('div', { class: 'stack' },
    h('h4', {}, 'Bloqueios'),
    h('p', { class: 'field-hint' }, 'Fecha a quadra num período, por exemplo feriado ou manutenção.'),
    h('ul', { class: 'exception-list' }, upcoming.length ? upcoming.map((b) => h('li', {},
      `${when(b.starts_at)} até ${when(b.ends_at)}${b.reason ? ` · ${b.reason}` : ''}`,
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => run(() => removeCourtBlock(b.id), 'Bloqueio removido.', 'court-block', onChange) }, 'Remover')))
      : [h('li', { class: 'muted' }, 'Nenhum.')]),
    form);
}

function courtCard(venue, court, onChange) {
  const hours = createRangesEditor({ title: 'Horário de funcionamento', ranges: court.hours ?? [], startKey: 'opens', endKey: 'closes' });
  const peaks = createRangesEditor({ title: 'Horário de pico', ranges: court.peaks ?? [], startKey: 'starts', endKey: 'ends', emptyLabel: 'Sem pico' });
  const prices = createPricePicker({ prices: court.prices ?? [] });

  const saveSchedule = async () => {
    if (!hours.valid() || !peaks.valid()) {
      showToast('Confira os horários: o fim depois do início e sem faixas sobrepostas.', 'error');
      return;
    }
    const list = prices.read();
    if (!list.length) {
      showToast('Marque ao menos uma duração com preço.', 'error');
      return;
    }
    saveBtn.disabled = true;
    try {
      await run(async () => {
        await setCourtHours(court.id, hours.read());
        await setCourtPeaks(court.id, peaks.read());
        await setCourtPrices(court.id, list);
      }, 'Agenda e preços salvos.', 'court-schedule', onChange);
    } finally {
      saveBtn.disabled = false;
    }
  };
  const saveBtn = h('button', { class: 'btn btn--primary btn--block', type: 'button', onclick: saveSchedule }, 'Salvar agenda e preços');

  return h('details', { class: 'court-card', open: !(court.hours?.length) },
    h('summary', {}, h('strong', {}, court.name), ` · ${MODALITIES[court.modality]?.label ?? court.modality}`,
      court.active ? null : h('span', { class: 'badge' }, 'Inativa')),
    h('div', { class: 'stack' },
      courtForm(venue, court, onChange),
      hours.el, peaks.el, prices.el,
      saveBtn,
      extrasBlock(court, onChange),
      blocksBlock(court, onChange)));
}

export function createVenueCourts({ venue, onChange }) {
  return h('section', { class: 'panel stack' },
    h('h2', {}, '4. Quadras, agenda e preços'),
    h('p', { class: 'field-hint' }, 'Cada quadra tem a própria grade, o pico e os preços por jogador.'),
    (venue.courts ?? []).map((court) => courtCard(venue, court, onChange)),
    h('div', { class: 'stack' }, h('h3', {}, 'Nova quadra'), courtForm(venue, null, onChange)));
}
