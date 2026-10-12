import { h } from './dom.js';
import { renderSvg, uniqueId } from './svg.js';
import { crestTree } from '../lib/crest.js';

export function renderTeamCrest(team, { size = 'md' } = {}) {
  const label = `Escudo do ${team?.name ?? 'time'}`;
  if (team?.crest_url) {
    return h('img', {
      class: `team-crest team-crest--${size}`, src: team.crest_url, alt: label, loading: 'lazy', referrerpolicy: 'no-referrer',
    });
  }
  const el = renderSvg(crestTree(team, { idPrefix: uniqueId('crest'), label }));
  el.setAttribute('class', `team-crest team-crest--${size}`);
  return el;
}
