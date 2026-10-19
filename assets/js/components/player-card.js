import { h } from './dom.js';
import { renderTeamCrest } from './team-crest.js';
import {
  ATTR_KEYS, ATTR_LABELS, POSITION_LABELS, FOOT_LABELS, attrsFromProfile, computeOverall, divisionFor,
} from '../lib/overall.js';

const PLACEHOLDER = '/assets/img/avatar-placeholder.svg';

export function renderPlayerCard(profile, { flippable = true, size = 'md', team = null, mine = false, god = false } = {}) {
  const attrs = attrsFromProfile(profile);
  const overall = profile.overall ?? computeOverall(profile.position, attrs);
  const level = profile.level ?? 1;
  const division = divisionFor(profile, { god });
  const name = profile.nickname || profile.full_name || 'Jogador';

  const front = h('div', { class: 'pcard__face pcard__front' },
    h('div', { class: 'pcard__top' },
      h('div', { class: 'pcard__rating' },
        h('span', { class: 'pcard__overall' }, String(overall)),
        h('span', { class: 'pcard__pos' }, profile.position ?? '—'),
        profile.shirt_number ? h('span', { class: 'pcard__number' }, `#${profile.shirt_number}`) : null,
        team ? renderTeamCrest(team, { size: 'xs' }) : null),
      h('img', {
        class: 'pcard__photo', src: profile.avatar_url || PLACEHOLDER, alt: `Foto de ${name}`, referrerpolicy: 'no-referrer',
      })),
    h('div', { class: 'pcard__name' }, name),
    h('ul', { class: 'pcard__attrs' },
      ATTR_KEYS.map((key) => h('li', {}, h('b', {}, String(attrs[key])), ' ', ATTR_LABELS[key]))),
    h('div', { class: 'pcard__foot' }, god ? 'DONO DA RUA' : `Nv ${level} · ${division.label}`));

  const detail = (label, value) => (value ? h('li', {}, h('b', {}, label), ' ', String(value)) : null);
  const back = h('div', { class: 'pcard__face pcard__back' },
    h('p', { class: 'pcard__back-title' }, profile.full_name || name),
    h('ul', { class: 'pcard__back-list' },
      detail('@', profile.username),
      detail('Posição', POSITION_LABELS[profile.position]),
      detail('Pé', FOOT_LABELS[profile.foot]),
      detail('Altura', profile.height_cm ? `${profile.height_cm} cm` : null),
      detail('Bairro', profile.neighborhood),
      detail('Bio', profile.bio)));

  const card = h('div', {
    class: `pcard pcard--${division.key} pcard--${size}${flippable ? ' pcard--flippable' : ''}${mine ? ' pcard--mine' : ''}`,
  }, h('div', { class: 'pcard__inner' }, front, back));

  if (flippable) {
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', god ? `Carta de ${name}, Dono da Rua. Toque para virar.` : `Carta de ${name}. Toque para virar.`);
    const flip = () => card.classList.toggle('is-flipped');
    card.addEventListener('click', flip);
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        flip();
      }
    });
  }
  return card;
}
