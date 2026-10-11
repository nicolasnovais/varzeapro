import { h } from './dom.js';
import { crestModel, CREST_SHIELD_PATH, CREST_STRIPE_PATH } from '../lib/crest.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  el.append(...children);
  return el;
}

export function renderTeamCrest(team, { size = 'md' } = {}) {
  const label = `Escudo do ${team?.name ?? 'time'}`;
  if (team?.crest_url) {
    return h('img', {
      class: `team-crest team-crest--${size}`, src: team.crest_url, alt: label, loading: 'lazy', referrerpolicy: 'no-referrer',
    });
  }
  const model = crestModel(team);
  return svg('svg', { class: `team-crest team-crest--${size}`, viewBox: '0 0 100 100', role: 'img', 'aria-label': label },
    svg('path', { d: CREST_SHIELD_PATH, fill: model.primary, stroke: model.secondary, 'stroke-width': 4 }),
    svg('path', { d: CREST_STRIPE_PATH, fill: model.secondary }),
    svg('text', {
      x: 50, y: 72, 'text-anchor': 'middle', 'font-family': 'Oswald, sans-serif', 'font-weight': 700,
      'font-size': 26, 'letter-spacing': 1, fill: model.ink,
    }, model.tag));
}
