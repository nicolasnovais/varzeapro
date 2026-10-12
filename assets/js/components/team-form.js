import { h } from './dom.js';
import { GUARULHOS_NEIGHBORHOODS } from './profile-fields.js';
import { MODALITIES, DEFAULT_COLORS, TEAM_COLOR_PAIRS, normalizeTag, normalizeColor } from '../lib/team.js';
import { createColorPicker } from './color-picker.js';

const errorSlot = (name) => h('small', { class: 'field-error', 'data-error-for': name });

function label(id, text, required) {
  return h('label', { for: id }, text, required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null);
}

function colorFields(t) {
  const primary = createColorPicker({ name: 'color_primary', label: 'Cor principal', value: t.color_primary ?? DEFAULT_COLORS.primary });
  const secondary = createColorPicker({ name: 'color_secondary', label: 'Cor secundária', value: t.color_secondary ?? DEFAULT_COLORS.secondary });
  const pairs = TEAM_COLOR_PAIRS.map((pair) => {
    const button = h('button', {
      type: 'button', class: 'pair', 'aria-label': pair.label,
      onclick: () => {
        primary.set(pair.primary);
        secondary.set(pair.secondary);
      },
    });
    button.style.setProperty('--pair-a', pair.primary);
    button.style.setProperty('--pair-b', pair.secondary);
    return button;
  });
  return [
    primary.el,
    secondary.el,
    h('div', { class: 'field' },
      h('span', { class: 'field-label', id: 'color-pairs-label' }, 'Combinações prontas'),
      h('div', { class: 'color-pairs', role: 'group', 'aria-labelledby': 'color-pairs-label' }, pairs)),
  ];
}

export function teamFieldset(team, regions, { lockModality = false } = {}) {
  const t = team ?? {};
  return h('fieldset', { class: 'fieldset' },
    h('legend', {}, 'Dados do time'),
    h('div', { class: 'field' },
      label('f-name', 'Nome do time', true),
      h('input', { id: 'f-name', name: 'name', value: t.name ?? '', required: true, maxlength: '40', autocomplete: 'off' }),
      errorSlot('name')),
    h('div', { class: 'field' },
      label('f-tag', 'Sigla', true),
      h('input', {
        id: 'f-tag', name: 'tag', value: t.tag ?? '', required: true, maxlength: '3',
        autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false',
      }),
      h('small', { class: 'field-hint' }, '3 letras sem acento. Aparece no escudo gerado.'),
      errorSlot('tag')),
    h('div', { class: 'field' },
      label('f-modality', 'Modalidade', true),
      h('select', { id: 'f-modality', name: 'modality', required: true, disabled: lockModality },
        h('option', { value: '' }, 'Selecione'),
        Object.entries(MODALITIES).map(([value, m]) => h('option', { value, selected: t.modality === value },
          `${m.label} (até ${m.max} jogadores)`))),
      lockModality ? h('small', { class: 'field-hint' }, 'A modalidade não muda depois que o time é criado.') : null,
      errorSlot('modality')),
    h('div', { class: 'field' },
      label('f-region', 'Cidade', true),
      h('select', { id: 'f-region', name: 'region_id', required: true },
        regions.map((r) => h('option', {
          value: r.id, selected: String(r.id) === String(t.region_id ?? regions[0]?.id),
        }, `${r.name}/${r.state}`))),
      errorSlot('region_id')),
    h('div', { class: 'field' },
      label('f-neighborhood', 'Bairro', false),
      h('input', { id: 'f-neighborhood', name: 'neighborhood', value: t.neighborhood ?? '', maxlength: '60', list: 'team-neighborhoods' }),
      h('datalist', { id: 'team-neighborhoods' }, GUARULHOS_NEIGHBORHOODS.map((n) => h('option', { value: n }))),
      errorSlot('neighborhood')),
    h('div', { class: 'field' },
      label('f-founded', 'Ano de fundação', false),
      h('input', {
        id: 'f-founded', name: 'founded_year', type: 'number', inputmode: 'numeric',
        min: '1900', max: String(new Date().getFullYear()), value: t.founded_year ?? '',
      }),
      errorSlot('founded_year')),
    colorFields(t));
}

// Usa elements.namedItem porque form.name é o nome do próprio formulário.
export function readTeam(form) {
  const get = (name) => form.elements.namedItem(name).value;
  const year = get('founded_year').trim();
  return {
    name: get('name').trim(),
    tag: normalizeTag(get('tag')),
    modality: get('modality'),
    region_id: Number(get('region_id')) || null,
    neighborhood: get('neighborhood').trim(),
    founded_year: year ? Number(year) : null,
    color_primary: normalizeColor(get('color_primary')),
    color_secondary: normalizeColor(get('color_secondary')),
  };
}
