import { h } from './dom.js';
import { icon } from './icons.js';
import { renderPlayerCard } from './player-card.js';
import { renderTeamCrest } from './team-crest.js';
import { emptyState } from './states.js';
import { ATTR_LABELS, attrsFromProfile, divisionFor } from '../lib/overall.js';
import { missionProgress } from '../lib/missions.js';
import { ROLE_LABELS } from '../lib/team.js';
import { teamHref, reservationHref } from '../lib/url.js';
import { STATUS_LABELS, formatSlot } from '../lib/reservation.js';
import { formatDeadline, isOpen } from '../lib/format.js';

// Partes visuais do Painel. Só desenham: quem chama busca os dados e guarda estado.

export function headView({ profile, regionName = null, god = false }) {
  const division = divisionFor(profile, { god });
  const where = [division.label, regionName].filter(Boolean).join(' · ').toUpperCase();
  return [
    h('div', { class: 'painel-head__row' },
      h('div', { class: `hex-wrap${god ? ' hex-wrap--god' : ''}`, 'aria-hidden': 'true' },
        h('div', { class: `hex-level${god ? ' hex-level--god' : ''}` }, h('span', {}, String(profile.level)))),
      h('div', {},
        h('h1', { class: 'painel-head__name' }, profile.nickname),
        h('p', { class: 'mono painel-head__meta' }, `${where} · ONLINE`, h('span', { class: 'blink', 'aria-hidden': 'true' }, '_')),
        h('p', { class: 'visually-hidden' }, `Nível ${profile.level}, divisão ${division.label}.`))),
    h('div', {
      class: `xp-bar${god ? ' xp-bar--max' : ''}`, role: 'progressbar', 'aria-label': 'Progresso de XP',
      'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': god ? '100' : '0',
    }, h('div', { class: 'xp-bar__fill' })),
    h('div', { class: 'mono painel-head__xp' }, h('span', {}, `XP ${profile.xp}`), h('span', {}, god ? 'MAX' : `NV ${profile.level + 1} ▸`)),
    god ? null : h('p', { class: 'field-hint' }, 'O XP chega com os jogos, na próxima fase do app.'),
  ];
}

export function cardStageView({ profile, team = null, god = false }) {
  const attrs = attrsFromProfile(profile);
  const readout = (keys) => keys.flatMap((key) => [ATTR_LABELS[key], ' ', h('b', {}, String(attrs[key])), h('br')]);
  return [
    h('span', { class: 'card-stage__ring', 'aria-hidden': 'true' }),
    h('span', { class: 'card-stage__arc', 'aria-hidden': 'true' }),
    h('p', { class: 'readout card-stage__readout card-stage__readout--left', 'aria-hidden': 'true' }, readout(['pac', 'sho', 'pas'])),
    h('p', { class: 'readout card-stage__readout card-stage__readout--right', 'aria-hidden': 'true' }, readout(['dri', 'def', 'phy'])),
    renderPlayerCard(profile, { size: 'lg', team, mine: true, god }),
    h('span', { class: 'tag-street', 'aria-hidden': 'true' }, 'rua é rua!'),
  ];
}

// complete: todas feitas. Aí o bloco vira o selo de conquista (a página decide se ainda mostra).
export function missionsView({ missions, complete, onInstall }) {
  if (complete) {
    return h('section', { class: 'hud-panel brk', 'aria-label': 'Missões' },
      h('p', { class: 'complete-badge' }, 'Carta completa ✦'),
      h('p', { class: 'muted' }, 'Conquista desbloqueada: perfil, time e app prontos. Agora é jogar.'));
  }
  const { done, total } = missionProgress(missions);
  const item = (m) => {
    const content = [
      h('span', { class: `diamond${m.done ? ' is-done' : ''}`, 'aria-hidden': 'true' }),
      h('span', { class: 'mission__title' }, m.title),
      h('span', { class: 'visually-hidden' }, m.done ? ' (feita)' : ' (pendente)'),
    ];
    if (m.done) return h('li', { class: 'mission is-done' }, content);
    if (m.href) return h('li', { class: 'mission' }, h('a', { class: 'mission__link', href: m.href }, content));
    return h('li', { class: 'mission' },
      h('button', { class: 'mission__link', type: 'button', onclick: (event) => onInstall(event.currentTarget) }, content));
  };
  return h('section', { class: 'hud-panel brk', 'aria-labelledby': 'missions-title' },
    h('div', { class: 'hud-panel__head' },
      h('h2', { class: 'hud-panel__title', id: 'missions-title' }, 'Missões'),
      h('span', { class: 'hud-panel__meta' }, `${done}/${total}`)),
    h('ul', { class: 'missions' }, missions.map(item)));
}

export function teamView({ membership }) {
  if (!membership?.team) {
    return h('section', { class: 'hud-panel brk' },
      h('div', { class: 'hud-panel__head' }, h('h2', { class: 'hud-panel__title' }, 'Meu time')),
      emptyState({
        icon: icon('shield'),
        title: 'Sem time ainda',
        text: 'Entre num time do bairro ou monte o seu e chame a galera.',
        action: { label: 'Procurar times', href: '/app/times.html' },
      }),
      h('div', { class: 'painel-team__alt' }, h('a', { class: 'btn btn--secondary btn--sm', href: '/app/time-novo.html' }, 'Criar time')));
  }
  const { team } = membership;
  const pending = isOpen(membership.refuse_until);
  return h('section', { class: `hud-panel brk${pending ? ' pending-banner' : ''}` },
    h('div', { class: 'hud-panel__head' },
      h('h2', { class: 'hud-panel__title' }, 'Meu time'),
      h('span', { class: 'hud-panel__meta' }, ROLE_LABELS[membership.role] ?? '')),
    h('a', { class: 'painel-team', href: teamHref(team.slug) },
      renderTeamCrest(team, { size: 'sm' }),
      h('span', { class: 'painel-team__name' }, team.name),
      h('span', { class: 'painel-team__go', 'aria-hidden': 'true' }, '›')),
    pending
      ? h('p', { class: 'field-hint' }, `Você foi incluído e pode recusar até ${formatDeadline(membership.refuse_until)}. `,
        h('a', { href: teamHref(team.slug) }, 'Responder'))
      : null);
}

export function reservationsView({ reservations, canBook }) {
  const head = h('div', { class: 'hud-panel__head' },
    h('h2', { class: 'hud-panel__title' }, 'Minhas reservas'),
    reservations.length ? h('span', { class: 'hud-panel__meta' }, String(reservations.length)) : null);
  if (!reservations.length) {
    return h('section', { class: 'hud-panel brk' }, head, emptyState({
      icon: icon('court'),
      title: 'Nenhuma reserva marcada',
      text: canBook ? 'Escolha uma quadra e peça um horário para o seu time.' : 'Quando o seu time reservar uma quadra, ela aparece aqui.',
      action: { label: canBook ? 'Reservar quadra' : 'Ver quadras', href: '/app/quadras.html' },
    }));
  }
  return h('section', { class: 'hud-panel brk' }, head,
    h('ul', { class: 'my-res-list' }, reservations.map((r) => h('li', {},
      h('a', { class: 'my-res', href: reservationHref(r.id) },
        h('span', { class: 'mono' }, formatSlot(r.starts_at, r.minutes)),
        h('strong', {}, `${r.venue_name} · ${r.court_name}`),
        h('small', { class: 'muted' },
          `${r.origin === 'guest' ? `Convidado do ${r.team_name}` : r.team_name} · ${STATUS_LABELS[r.status] ?? r.status}`))))));
}
