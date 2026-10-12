// Avatar gerado: silhueta sem rosto em "3D desenhado", iluminação Estúdio.
// Só dados: avatarTree devolve uma árvore [tag, attrs, ...filhos] que components/svg.js transforma em DOM.
import { lighten, darken } from './shade.js';
import { TEAM_PALETTE } from './team.js';

export const AVATAR_OPTIONS = {
  skin: [
    { value: '#F6D5BC', label: 'Tom de pele 1' },
    { value: '#EBBF9A', label: 'Tom de pele 2' },
    { value: '#D29A6E', label: 'Tom de pele 3' },
    { value: '#B07548', label: 'Tom de pele 4' },
    { value: '#8D5A3B', label: 'Tom de pele 5' },
    { value: '#5C3A26', label: 'Tom de pele 6' },
  ],
  hair: [
    { value: 'careca', label: 'Careca' },
    { value: 'raspado', label: 'Raspado' },
    { value: 'curto', label: 'Curto' },
    { value: 'topete', label: 'Topete' },
    { value: 'black', label: 'Black power' },
    { value: 'longo', label: 'Longo' },
  ],
  hairColor: [
    { value: '#1A1110', label: 'Preto' },
    { value: '#3B2416', label: 'Castanho escuro' },
    { value: '#6B4226', label: 'Castanho' },
    { value: '#D8B26A', label: 'Loiro' },
    { value: '#B5562B', label: 'Ruivo' },
  ],
  beard: [
    { value: 'sem', label: 'Sem barba' },
    { value: 'curta', label: 'Barba curta' },
    { value: 'cheia', label: 'Barba cheia' },
  ],
  shirt: TEAM_PALETTE,
  trim: TEAM_PALETTE,
};

export const DEFAULT_AVATAR = {
  skin: '#D29A6E', hair: 'curto', hairColor: '#1A1110', beard: 'sem', shirt: '#00FF87', trim: '#0B0F1A', number: null,
};

export const NUMBER_TEXT = { x: 60, y: 116, size: 17 };
export const NUMBER_FONT = "Oswald, 'Arial Narrow', sans-serif";

const OPTION_KEYS = Object.keys(AVATAR_OPTIONS);
const FREE_COLOR_KEYS = new Set(['shirt', 'trim']);
const HEX_RE = /^#[0-9A-F]{6}$/i;

export function normalizeShirtNumber(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d{1,2}$/.test(value.trim())) return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
}

export function normalizeAvatarConfig(cfg) {
  const source = cfg && typeof cfg === 'object' && !Array.isArray(cfg) ? cfg : {};
  const out = {};
  for (const key of OPTION_KEYS) {
    const raw = typeof source[key] === 'string' ? source[key] : '';
    const match = AVATAR_OPTIONS[key].find((o) => o.value.toUpperCase() === raw.toUpperCase());
    if (match) out[key] = match.value;
    else if (FREE_COLOR_KEYS.has(key) && HEX_RE.test(raw)) out[key] = raw.toUpperCase();
    else out[key] = DEFAULT_AVATAR[key];
  }
  out.number = normalizeShirtNumber(source.number);
  return out;
}

export function randomAvatarConfig(rng = Math.random) {
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))].value;
  const cfg = {};
  for (const key of OPTION_KEYS) cfg[key] = pick(AVATAR_OPTIONS[key]);
  if (cfg.trim === cfg.shirt) {
    const index = TEAM_PALETTE.findIndex((c) => c.value === cfg.shirt);
    cfg.trim = TEAM_PALETTE[(index + 1) % TEAM_PALETTE.length].value;
  }
  cfg.number = null;
  return cfg;
}

export const AVATAR_PRESETS = [
  { skin: '#F6D5BC', hair: 'topete', hairColor: '#3B2416', beard: 'sem', shirt: '#00FF87', trim: '#0B0F1A' },
  { skin: '#8D5A3B', hair: 'black', hairColor: '#1A1110', beard: 'cheia', shirt: '#F5C542', trim: '#0B0F1A' },
  { skin: '#D29A6E', hair: 'curto', hairColor: '#1A1110', beard: 'sem', shirt: '#2F7FE0', trim: '#FFFFFF' },
  { skin: '#5C3A26', hair: 'raspado', hairColor: '#1A1110', beard: 'curta', shirt: '#E8344F', trim: '#FFFFFF' },
  { skin: '#EBBF9A', hair: 'longo', hairColor: '#D8B26A', beard: 'sem', shirt: '#0D2A6B', trim: '#F5C542' },
  { skin: '#B07548', hair: 'careca', hairColor: '#1A1110', beard: 'cheia', shirt: '#111111', trim: '#00FF87' },
  { skin: '#F6D5BC', hair: 'curto', hairColor: '#B5562B', beard: 'curta', shirt: '#0F8A3C', trim: '#FFFFFF' },
  { skin: '#8D5A3B', hair: 'topete', hairColor: '#1A1110', beard: 'sem', shirt: '#7A3FD1', trim: '#FFFFFF' },
  { skin: '#D29A6E', hair: 'longo', hairColor: '#6B4226', beard: 'curta', shirt: '#FF7A1A', trim: '#0B0F1A' },
  { skin: '#5C3A26', hair: 'black', hairColor: '#1A1110', beard: 'sem', shirt: '#FFFFFF', trim: '#E8344F' },
  { skin: '#EBBF9A', hair: 'raspado', hairColor: '#3B2416', beard: 'cheia', shirt: '#7A1F2B', trim: '#F5C542' },
  { skin: '#B07548', hair: 'curto', hairColor: '#1A1110', beard: 'sem', shirt: '#4DA3FF', trim: '#0B0F1A' },
].map((preset) => ({ ...preset, number: null }));

const HAIR_FRONT = {
  raspado: 'M40 46 Q40 25 60 25 Q80 25 80 46 Q76 35 60 35 Q44 35 40 46Z',
  curto: 'M39 48 Q39 22 60 22 Q81 22 81 48 Q77 34 60 34 Q43 34 39 48Z',
  topete: 'M39 46 Q37 20 58 18 Q73 12 85 28 Q87 38 82 46 Q78 32 60 32 Q45 32 39 46Z',
  longo: 'M39 48 Q39 22 60 22 Q81 22 81 48 Q77 34 60 34 Q43 34 39 48Z',
};
const HAIR_LONG_BACK = 'M37 50 Q35 20 60 20 Q85 20 83 50 L85 78 Q79 84 74 77 L76 50 Q60 33 44 50 L46 77 Q41 84 35 78 Z';
const BEARD = {
  curta: 'M41 56 Q44 74 60 76 Q76 74 79 56 Q75 66 60 68 Q45 66 41 56Z',
  cheia: 'M39 50 Q41 78 60 81 Q79 78 81 50 Q77 66 60 69 Q43 66 39 50Z',
};
const SHIRT = 'M4 132 Q6 92 42 85 Q60 95 78 85 Q114 92 116 132Z';

function stops(...list) {
  return list.map(([offset, color, opacity]) => ['stop', {
    offset, 'stop-color': color, ...(opacity == null ? {} : { 'stop-opacity': opacity }),
  }]);
}

function numberNodes(number, color) {
  const text = (shift, fill, opacity) => ['text', {
    x: NUMBER_TEXT.x + shift, y: NUMBER_TEXT.y + shift, 'text-anchor': 'middle', 'font-family': NUMBER_FONT,
    'font-weight': 700, 'font-size': NUMBER_TEXT.size, fill, opacity,
  }, String(number)];
  return [text(1, '#000000', 0.35), text(0, color, 1)];
}

export function avatarTree(config, { idPrefix = 'av', withNumber = true } = {}) {
  const c = normalizeAvatarConfig(config);
  const id = (name) => `${idPrefix}-${name}`;
  const url = (name) => `url(#${id(name)})`;
  const rim = lighten(c.shirt, 0.2);
  const hairFront = HAIR_FRONT[c.hair];

  const defs = ['defs', {},
    ['radialGradient', { id: id('bg'), cx: '50%', cy: '30%', r: '75%' }, ...stops([0, '#26324F'], [1, '#0B0F1A'])],
    ['radialGradient', { id: id('skin'), cx: '36%', cy: '28%', r: '80%' },
      ...stops([0, lighten(c.skin, 0.28)], [0.5, c.skin], [1, darken(c.skin, 0.38)])],
    ['linearGradient', { id: id('neck'), x1: 0, y1: 0, x2: 0, y2: 1 },
      ...stops([0, darken(c.skin, 0.45)], [0.55, darken(c.skin, 0.12)], [1, c.skin])],
    ['linearGradient', { id: id('shirt'), x1: 0, y1: 0, x2: 1, y2: 0 },
      ...stops([0, darken(c.shirt, 0.45)], [0.38, c.shirt], [0.6, lighten(c.shirt, 0.12)], [1, darken(c.shirt, 0.4)])],
    ['radialGradient', { id: id('shine'), cx: '45%', cy: '10%', r: '60%' },
      ...stops([0, '#FFFFFF', 0.35], [1, '#FFFFFF', 0])],
    ['linearGradient', { id: id('hair'), x1: 0, y1: 0, x2: 1, y2: 1 },
      ...stops([0, lighten(c.hairColor, 0.35)], [0.45, c.hairColor], [1, darken(c.hairColor, 0.5)])],
    ['radialGradient', { id: id('afro'), cx: '38%', cy: '30%', r: '70%' },
      ...stops([0, lighten(c.hairColor, 0.3)], [0.6, c.hairColor], [1, darken(c.hairColor, 0.6)])],
    ['linearGradient', { id: id('rim'), x1: 0, y1: 0, x2: 1, y2: 0 }, ...stops([0.55, rim, 0], [1, rim, 0.95])],
    ['filter', { id: id('soft'), x: '-30%', y: '-30%', width: '160%', height: '160%' },
      ['feGaussianBlur', { stdDeviation: 2.4 }]],
  ];

  return ['svg', { viewBox: '0 0 120 120', role: 'img', 'aria-label': 'Avatar do jogador' },
    defs,
    // Fundo de holofote e sombra projetada atrás do busto.
    ['rect', { width: 120, height: 120, fill: url('bg') }],
    ['ellipse', { cx: 64, cy: 104, rx: 52, ry: 22, fill: '#000000', opacity: 0.45, filter: url('soft') }],
    c.hair === 'black' ? ['circle', { cx: 60, cy: 38, r: 29, fill: url('afro') }] : null,
    c.hair === 'longo' ? ['path', { d: HAIR_LONG_BACK, fill: url('hair') }] : null,
    // Camisa com luz, faixas nas mangas, pescoço e gola com espessura.
    ['path', { d: SHIRT, fill: url('shirt') }],
    ['path', { d: SHIRT, fill: url('shine') }],
    ['path', { d: 'M14 100 Q20 92 30 89', fill: 'none', stroke: c.trim, 'stroke-width': 3, opacity: 0.85 }],
    ['path', { d: 'M106 100 Q100 92 90 89', fill: 'none', stroke: c.trim, 'stroke-width': 3, opacity: 0.85 }],
    ['rect', { x: 50, y: 62, width: 20, height: 28, rx: 7, fill: url('neck') }],
    ['path', { d: 'M42 86 Q60 101 78 86', fill: 'none', stroke: darken(c.shirt, 0.5), 'stroke-width': 7, 'stroke-linecap': 'round' }],
    ['path', { d: 'M42 85 Q60 99 78 85', fill: 'none', stroke: c.trim, 'stroke-width': 4.5, 'stroke-linecap': 'round' }],
    ['path', {
      d: 'M44 84.5 Q60 97 76 84.5', fill: 'none', stroke: '#FFFFFF', 'stroke-opacity': 0.35, 'stroke-width': 1.2, 'stroke-linecap': 'round',
    }],
    ...(withNumber && c.number ? numberNodes(c.number, c.trim) : []),
    // Cabeça sem rosto, com orelhas.
    ['ellipse', { cx: 39, cy: 51, rx: 4.5, ry: 6, fill: url('skin') }],
    ['ellipse', { cx: 81, cy: 51, rx: 4.5, ry: 6, fill: url('skin') }],
    ['ellipse', { cx: 60, cy: 49, rx: 21, ry: 24, fill: url('skin') }],
    c.hair !== 'careca'
      ? ['ellipse', { cx: 60, cy: 36, rx: 19, ry: 6, fill: darken(c.skin, 0.5), opacity: 0.25, filter: url('soft') }]
      : null,
    BEARD[c.beard] ? ['path', { d: BEARD[c.beard], fill: url('hair'), opacity: 0.95 }] : null,
    hairFront ? ['path', { d: hairFront, fill: url('hair') }] : null,
    hairFront ? ['path', {
      d: 'M47 29 Q56 24 66 26', fill: 'none', stroke: '#FFFFFF', 'stroke-opacity': 0.28, 'stroke-width': 2.5, 'stroke-linecap': 'round',
    }] : null,
    // Reflexo na testa e luz de contorno na cor da camisa.
    ['ellipse', { cx: 52, cy: 40, rx: 6, ry: 4, fill: '#FFFFFF', opacity: 0.22, filter: url('soft') }],
    ['ellipse', { cx: 60, cy: 49, rx: 20.5, ry: 23.5, fill: 'none', stroke: url('rim'), 'stroke-width': 1.8 }],
  ];
}
