import { h } from './dom.js';
import {
  POSITIONS, POSITION_LABELS, FOOT_LABELS, ATTR_KEYS, ATTR_LABELS, ATTR_NAMES, ATTR_MIN, ATTR_MAX, ATTR_DEFAULT,
  CAP, computeOverall, attrSum, attrsFromProfile,
} from '../lib/overall.js';
import { normalizeUsername } from '../lib/validate.js';

export const GUARULHOS_NEIGHBORHOODS = [
  'Bonsucesso', 'Cabuçu', 'Centro', 'Cumbica', 'Gopoúva', 'Jardim Maia', 'Macedo', 'Parque Cecap',
  'Picanço', 'Pimentas', 'Ponte Grande', 'São João', 'Taboão', 'Vila Augusta', 'Vila Galvão',
];

const errorSlot = (name) => h('small', { class: 'field-error', 'data-error-for': name });

function label(id, text, required) {
  return h('label', { for: id }, text, required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null);
}

function field({ name, text, type = 'text', value, required = false, hint, ...attrs }) {
  const id = `f-${name}`;
  return h('div', { class: 'field' },
    label(id, text, required),
    h('input', { id, name, type, value: value ?? '', required, ...attrs }),
    hint ? h('small', { class: 'field-hint' }, hint) : null,
    errorSlot(name));
}

function selectField({ name, text, options, value, required = false }) {
  const id = `f-${name}`;
  return h('div', { class: 'field' },
    label(id, text, required),
    h('select', { id, name, required },
      h('option', { value: '' }, 'Selecione'),
      options.map(([optionValue, optionText]) => h('option', {
        value: optionValue, selected: String(optionValue) === String(value ?? ''),
      }, optionText))),
    errorSlot(name));
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function basicsFieldset(profile, regions) {
  const bio = h('textarea', { id: 'f-bio', name: 'bio', maxlength: '160', rows: '3' }, profile.bio ?? '');
  const counter = h('small', { class: 'field-hint' });
  const updateCounter = () => { counter.textContent = `${bio.value.length}/160`; };
  bio.addEventListener('input', updateCounter);
  updateCounter();

  return h('fieldset', { class: 'fieldset' },
    h('legend', {}, 'Seus dados'),
    h('div', { class: 'field' },
      label('f-username', 'Nome de usuário', true),
      h('div', { class: 'input-prefix' },
        h('span', {}, '@'),
        h('input', {
          id: 'f-username', name: 'username', value: profile.username ?? '', required: true,
          autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: '20',
        })),
      h('small', { class: 'field-hint' }, 'Endereço do seu perfil. Letras minúsculas, números e _.'),
      errorSlot('username')),
    field({ name: 'full_name', text: 'Nome completo', value: profile.full_name, required: true, autocomplete: 'name', maxlength: '80' }),
    field({ name: 'nickname', text: 'Apelido na carta', value: profile.nickname, required: true, maxlength: '20', hint: 'Como a várzea te conhece.' }),
    field({
      name: 'shirt_number', text: 'Número da camisa', type: 'number', value: profile.shirt_number,
      min: '1', max: '99', inputmode: 'numeric',
      hint: 'De 1 a 99, opcional. Para mudar o número no avatar, abra o editor de avatar.',
    }),
    field({ name: 'birth_date', text: 'Data de nascimento', type: 'date', value: profile.birth_date, required: true, min: '1940-01-01', max: todayIso() }),
    selectField({
      name: 'region_id', text: 'Cidade', required: true,
      options: regions.map((r) => [r.id, `${r.name}/${r.state}`]),
      value: profile.region_id ?? regions[0]?.id,
    }),
    field({ name: 'neighborhood', text: 'Bairro', value: profile.neighborhood, list: 'neighborhoods', maxlength: '60' }),
    h('datalist', { id: 'neighborhoods' }, GUARULHOS_NEIGHBORHOODS.map((n) => h('option', { value: n }))),
    field({ name: 'height_cm', text: 'Altura (cm)', type: 'number', value: profile.height_cm, min: '120', max: '230', inputmode: 'numeric' }),
    h('div', { class: 'field' }, label('f-bio', 'Bio', false), bio, counter, errorSlot('bio')));
}

export function readBasics(form) {
  const data = new FormData(form);
  const str = (key) => String(data.get(key) ?? '').trim();
  return {
    username: normalizeUsername(str('username')),
    full_name: str('full_name'),
    nickname: str('nickname'),
    shirt_number: str('shirt_number') ? Number(str('shirt_number')) : null,
    birth_date: str('birth_date') || null,
    region_id: str('region_id') ? Number(str('region_id')) : null,
    neighborhood: str('neighborhood') || null,
    height_cm: str('height_cm') ? Number(str('height_cm')) : null,
    bio: str('bio') || null,
  };
}

export function readAttributes(root) {
  const value = (name) => root.querySelector(`[name="${name}"]`)?.value ?? '';
  const out = { position: value('position') || null, foot: value('foot') || null };
  for (const key of ATTR_KEYS) out[`attr_${key}`] = Number(value(`attr_${key}`)) || ATTR_DEFAULT;
  return out;
}

export function attributesFieldset(profile, onChange) {
  const summary = h('p', { class: 'attr-summary', 'aria-live': 'polite' });
  const rows = ATTR_KEYS.map((key) => {
    const id = `f-attr_${key}`;
    const current = profile[`attr_${key}`] ?? ATTR_DEFAULT;
    const output = h('output', { class: 'attr-row__value', for: id }, String(current));
    const input = h('input', { id, name: `attr_${key}`, type: 'range', min: ATTR_MIN, max: ATTR_MAX, value: current });
    input.addEventListener('input', () => { output.textContent = input.value; });
    return h('div', { class: 'attr-row' },
      h('label', { for: id }, h('strong', {}, ATTR_LABELS[key]), ' ', ATTR_NAMES[key]), input, output);
  });

  const fieldset = h('fieldset', { class: 'fieldset' },
    h('legend', {}, 'Posição e atributos'),
    selectField({
      name: 'position', text: 'Posição', required: true,
      options: POSITIONS.map((p) => [p, `${p} · ${POSITION_LABELS[p]}`]), value: profile.position,
    }),
    selectField({ name: 'foot', text: 'Pé dominante', required: true, options: Object.entries(FOOT_LABELS), value: profile.foot }),
    h('p', { class: 'field-hint' }, `Seja honesto: soma máxima ${CAP.sum} e overall inicial máximo ${CAP.overall}. Seus números vão evoluir jogando.`),
    rows,
    summary,
    errorSlot('attributes'));

  const updateSummary = () => {
    const values = readAttributes(fieldset);
    const attrs = attrsFromProfile(values);
    const sum = attrSum(attrs);
    const overall = computeOverall(values.position, attrs);
    summary.textContent = `Soma ${sum}/${CAP.sum} · Overall ${overall}/${CAP.overall}`;
    summary.classList.toggle('is-over', sum > CAP.sum || overall > CAP.overall);
  };
  const handle = () => {
    updateSummary();
    onChange?.();
  };
  fieldset.addEventListener('input', handle);
  fieldset.addEventListener('change', handle);
  updateSummary();
  return fieldset;
}

export function termsField() {
  return h('div', { class: 'field field--check' },
    h('label', {},
      h('input', { type: 'checkbox', name: 'terms' }),
      h('span', {}, 'Li e aceito os ',
        h('a', { href: '/termos.html', target: '_blank', rel: 'noopener' }, 'Termos de Uso'),
        ' e a ',
        h('a', { href: '/privacidade.html', target: '_blank', rel: 'noopener' }, 'Política de Privacidade'),
        '.')),
    errorSlot('terms'));
}
