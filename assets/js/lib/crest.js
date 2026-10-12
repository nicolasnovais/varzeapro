// Escudo gerado (modelo M3): escudo na cor principal, faixa diagonal na secundária com três estrelas
// e sigla branca com contorno escuro, legível em qualquer combinação. Só dados; o DOM fica em components/svg.js.
import { DEFAULT_COLORS } from './team.js';
import { lighten, darken } from './shade.js';

export const DARK_INK = '#0B0F1A';
export const LIGHT_INK = '#FFFFFF';
export const CREST_PATHS = {
  outer: 'M50 6 L90 17 V50 C90 74 72 89 50 96 C28 89 10 74 10 50 V17 Z',
  inner: 'M50 11 L85 21 V50 C85 71 69 84 50 90 C31 84 15 71 15 50 V21 Z',
  stripe: 'M15 22 L26 12 L85 60 L85 76 Z',
};
export const CREST_STARS = [[33, 24], [47, 35], [61, 46]];

const COLOR_RE = /^#[0-9A-F]{6}$/i;
const TAG_FONT = "Oswald, 'Arial Narrow', sans-serif";

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

export function inkFor(background) {
  return contrastRatio(background, DARK_INK) >= contrastRatio(background, LIGHT_INK) ? DARK_INK : LIGHT_INK;
}

export function crestModel(team) {
  const color = (value, fallback) => (COLOR_RE.test(value ?? '') ? value.toUpperCase() : fallback);
  const primary = color(team?.color_primary, DEFAULT_COLORS.primary);
  const secondary = color(team?.color_secondary, DEFAULT_COLORS.secondary);
  const tag = /^[A-Z]{3}$/.test(team?.tag ?? '') ? team.tag : 'VP';
  return { primary, secondary, ink: inkFor(primary), starInk: inkFor(secondary), tag };
}

export function starPoints(cx, cy, r) {
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? r * 0.45 : r;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy - radius * Math.sin(angle)).toFixed(1)}`);
  }
  return points.join(' ');
}

export function crestTree(team, { idPrefix = 'crest', label = 'Escudo do time' } = {}) {
  const m = crestModel(team);
  const id = (name) => `${idPrefix}-${name}`;
  const url = (name) => `url(#${id(name)})`;
  const shade = (name, color) => ['linearGradient', { id: id(name), x1: 0, y1: 0, x2: 1, y2: 1 },
    ['stop', { offset: 0, 'stop-color': lighten(color, 0.22) }],
    ['stop', { offset: 0.55, 'stop-color': color }],
    ['stop', { offset: 1, 'stop-color': darken(color, 0.4) }]];

  return ['svg', { viewBox: '0 0 100 100', role: 'img', 'aria-label': label },
    ['defs', {},
      shade('primary', m.primary),
      shade('secondary', m.secondary),
      ['radialGradient', { id: id('gloss'), cx: '35%', cy: '20%', r: '60%' },
        ['stop', { offset: 0, 'stop-color': '#FFFFFF', 'stop-opacity': 0.45 }],
        ['stop', { offset: 1, 'stop-color': '#FFFFFF', 'stop-opacity': 0 }]],
      ['clipPath', { id: id('clip') }, ['path', { d: CREST_PATHS.inner }]],
      ['filter', { id: id('shadow'), x: '-20%', y: '-20%', width: '140%', height: '150%' },
        ['feDropShadow', { dx: 0, dy: 3, stdDeviation: 3, 'flood-color': '#000000', 'flood-opacity': 0.6 }]]],
    ['g', { filter: url('shadow') },
      ['path', { d: CREST_PATHS.outer, fill: url('secondary') }],
      ['path', { d: CREST_PATHS.inner, fill: url('primary') }],
      ['g', { 'clip-path': url('clip') }, ['path', { d: CREST_PATHS.stripe, fill: url('secondary') }]],
      ...CREST_STARS.map(([x, y]) => ['polygon', { points: starPoints(x, y, 3.4), fill: m.starInk }]),
      ['text', {
        x: 50, y: 78, 'text-anchor': 'middle', 'font-family': TAG_FONT, 'font-weight': 700, 'font-size': 18,
        'letter-spacing': 1, fill: LIGHT_INK, stroke: DARK_INK, 'stroke-width': 3.5, 'stroke-linejoin': 'round',
        'paint-order': 'stroke',
      }, m.tag],
      ['path', { d: CREST_PATHS.inner, fill: url('gloss') }]]];
}
