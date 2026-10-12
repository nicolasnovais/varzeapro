import { h } from './dom.js';
import { signOut } from '../core/auth.js';
import { mountNotificationBell } from './notification-bell.js';

export function renderNavbar({ profile, roles = [] }) {
  const isMaster = roles.some((r) => r.role === 'master');
  const canModerate = roles.some((r) => r.role === 'master' || r.role === 'moderator');
  const link = (href, label) => h('a', {
    href,
    'aria-current': window.location.pathname === href ? 'page' : null,
  }, label);
  const bellSlot = h('span', { class: 'navbar__bell' });

  const header = h('header', { class: 'navbar' },
    h('a', { class: 'navbar__brand', href: '/app/painel.html' }, h('span', { class: 'brand-mark' }, 'VP'), 'VarzeaPro'),
    h('nav', { class: 'navbar__links', 'aria-label': 'Principal' },
      link('/app/painel.html', 'Painel'),
      link('/app/times.html', 'Times'),
      link('/app/quadras.html', 'Quadras'),
      link('/app/perfil.html', 'Perfil'),
      profile?.username ? link(`/app/jogador.html?u=${encodeURIComponent(profile.username)}`, 'Minha carta') : null,
      canModerate ? link('/app/moderacao.html', 'Moderação') : null,
      isMaster ? link('/app/master.html', 'Master') : null,
      bellSlot,
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => signOut() }, 'Sair')));
  document.body.prepend(header);
  if (profile?.id && profile.onboarding_done) mountNotificationBell(bellSlot, profile);
}
