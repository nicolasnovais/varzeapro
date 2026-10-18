import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getMyMembership } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { renderPlayerCard } from '../components/player-card.js';
import { showToast } from '../components/toast.js';
import { divisionForLevel } from '../lib/overall.js';
import { renderTeamCrest } from '../components/team-crest.js';
import { ROLE_LABELS } from '../lib/team.js';
import { teamHref } from '../lib/url.js';
import { formatDeadline, isOpen } from '../lib/format.js';

boot();
const shell = mountAppShell();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, membership] = await Promise.all([getMyRoles(), getMyMembership()]);
shell.setUser({ profile, roles, membership });

if (new URLSearchParams(window.location.search).get('bemvindo') === '1') {
  showToast('Sua carta está pronta! Bem-vindo à VarzeaPro.', 'success', 6000);
  history.replaceState(null, '', '/app/painel.html');
}

document.querySelector('#hello').textContent = `Fala, ${profile.nickname}!`;
document.querySelector('#my-card').append(renderPlayerCard(profile, { size: 'lg', team: membership?.team }));

const myTeam = document.querySelector('#my-team');
if (membership?.team) {
  const { team } = membership;
  myTeam.append(
    h('h2', {}, 'Meu time'),
    h('a', { class: 'mini-team', href: teamHref(team.slug) }, renderTeamCrest(team, { size: 'sm' }), team.name),
    h('p', { class: 'muted' }, ROLE_LABELS[membership.role]),
    isOpen(membership.refuse_until)
      ? h('p', { class: 'field-hint' }, `Você foi incluído e pode recusar até ${formatDeadline(membership.refuse_until)}. `,
        h('a', { href: teamHref(team.slug) }, 'Responder'))
      : null);
  if (isOpen(membership.refuse_until)) myTeam.classList.add('pending-banner');
} else {
  myTeam.append(
    h('h2', {}, 'Meu time'),
    h('p', { class: 'muted' }, 'Você ainda não tem time.'),
    h('div', { class: 'manage-row__actions' },
      h('a', { class: 'btn btn--primary btn--sm', href: '/app/times.html' }, 'Procurar times'),
      h('a', { class: 'btn btn--secondary btn--sm', href: '/app/time-novo.html' }, 'Criar time')));
}

const division = divisionForLevel(profile.level);
document.querySelector('#level-text').textContent = `Nível ${profile.level} · ${division.label} · ${profile.xp} XP`;

const shortcut = (href, title, text, soon = false) => h('a', {
  class: `shortcut${soon ? ' is-soon' : ''}`, href: soon ? null : href, 'aria-disabled': soon ? 'true' : null,
}, h('strong', {}, title), h('span', {}, soon ? 'Em breve' : text));

const isMaster = roles.some((r) => r.role === 'master');
document.querySelector('#shortcuts').append(
  shortcut('/app/perfil.html', 'Editar perfil', 'Foto, dados e atributos'),
  shortcut(`/app/jogador.html?u=${encodeURIComponent(profile.username)}`, 'Minha carta', 'Perfil público'),
  shortcut('/app/times.html', 'Times', 'Encontre ou crie seu time'),
  shortcut('#', 'Quadras', '', true),
  shortcut('#', 'Ranking', '', true),
  isMaster ? shortcut('/app/master.html', 'Master', 'Usuários e moderação') : null);
