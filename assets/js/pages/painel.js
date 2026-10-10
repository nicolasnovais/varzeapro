import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles } from '../core/api.js';
import { renderNavbar } from '../components/navbar.js';
import { renderPlayerCard } from '../components/player-card.js';
import { showToast } from '../components/toast.js';
import { divisionForLevel } from '../lib/overall.js';

boot();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const roles = await getMyRoles();
renderNavbar({ profile, roles });

if (new URLSearchParams(window.location.search).get('bemvindo') === '1') {
  showToast('Sua carta está pronta! Bem-vindo à VarzeaPro.', 'success', 6000);
  history.replaceState(null, '', '/app/painel.html');
}

document.querySelector('#hello').textContent = `Fala, ${profile.nickname}!`;
document.querySelector('#my-card').append(renderPlayerCard(profile, { size: 'lg' }));

const division = divisionForLevel(profile.level);
document.querySelector('#level-text').textContent = `Nível ${profile.level} · ${division.label} · ${profile.xp} XP`;

const shortcut = (href, title, text, soon = false) => h('a', {
  class: `shortcut${soon ? ' is-soon' : ''}`, href: soon ? null : href, 'aria-disabled': soon ? 'true' : null,
}, h('strong', {}, title), h('span', {}, soon ? 'Em breve' : text));

const isMaster = roles.some((r) => r.role === 'master');
document.querySelector('#shortcuts').append(
  shortcut('/app/perfil.html', 'Editar perfil', 'Foto, dados e atributos'),
  shortcut(`/app/jogador.html?u=${encodeURIComponent(profile.username)}`, 'Minha carta', 'Perfil público'),
  shortcut('#', 'Times', '', true),
  shortcut('#', 'Quadras', '', true),
  shortcut('#', 'Ranking', '', true),
  isMaster ? shortcut('/app/master.html', 'Master', 'Usuários e moderação') : null);
