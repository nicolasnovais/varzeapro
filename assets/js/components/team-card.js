import { h } from './dom.js';
import { renderTeamCrest } from './team-crest.js';
import { MODALITIES } from '../lib/team.js';
import { teamHref } from '../lib/url.js';

export function renderTeamCard(team, { regionName = '', onRequest, onCancel } = {}) {
  const full = team.roster_count >= team.roster_max;
  let action;
  if (team.is_mine) {
    action = h('span', { class: 'badge badge--neon' }, 'Seu time');
  } else if (team.my_request_id) {
    action = h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => onCancel?.(team) },
      'Pedido enviado · cancelar');
  } else {
    action = h('button', {
      class: 'btn btn--secondary btn--sm', type: 'button', disabled: full, onclick: () => onRequest?.(team),
    }, full ? 'Elenco cheio' : 'Pedir para entrar');
  }

  const details = [team.tag, MODALITIES[team.modality]?.label, regionName, team.neighborhood].filter(Boolean).join(' · ');
  return h('li', { class: 'team-card' },
    h('a', { class: 'team-card__link', href: teamHref(team.slug) },
      renderTeamCrest(team, { size: 'sm' }),
      h('span', { class: 'team-card__body' },
        h('strong', {}, team.name),
        h('span', { class: 'muted' }, details),
        h('span', { class: 'team-card__roster' }, `Elenco ${team.roster_count}/${team.roster_max}`))),
    action);
}
