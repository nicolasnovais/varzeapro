import { h } from './dom.js';
import { icon } from './icons.js';
import { openSheet } from './sheet.js';
import { notifyError } from './toast.js';
import { isGod } from '../lib/god.js';
import { NAV_ITEMS, navSection } from '../lib/nav.js';
import { visibleActions } from '../lib/quick-actions.js';
import { currentInstallMode, startInstall } from './pwa.js';

const PLACEHOLDER = '/assets/img/avatar-placeholder.svg';

// Monta topo + bottom nav (rail no desktop). Chame logo depois de boot(), antes de qualquer await,
// para a navegação aparecer no primeiro quadro. Os dados do usuário chegam depois, por setUser().
let instance = null;

// Idempotente: chamadas seguintes devolvem o mesmo shell (a página repete a chamada do shell-early).
export function mountAppShell() {
  if (instance) return instance;
  const state = { profile: null, roles: [], membership: undefined };
  let bellMounted = false;
  let releaseChecked = false;
  const menuFactories = [];
  const section = navSection(window.location.pathname);

  // Topo: marca, sino e avatar
  const avatarImg = h('img', { class: 'shell-avatar__img', src: PLACEHOLDER, alt: '', referrerpolicy: 'no-referrer' });
  const avatarBtn = h('button', {
    class: 'shell-avatar', type: 'button', 'aria-label': 'Menu da conta', 'aria-haspopup': 'menu', 'aria-expanded': 'false', disabled: true,
  }, avatarImg);
  const menu = h('div', { class: 'shell-menu', role: 'menu', hidden: true });
  const avatarWrap = h('div', { class: 'shell-avatar-wrap' }, avatarBtn, menu);
  const bellSlot = h('span', { class: 'shell-bell' });
  const top = h('header', { class: 'shell-top shell-top--app' },
    h('a', { class: 'shell-brand', href: '/app/painel.html', 'aria-label': 'VarzeaPro, início' },
      h('span', { class: 'shell-brand__mark', 'aria-hidden': 'true' }, 'VP'),
      h('span', { class: 'shell-brand__name', 'aria-hidden': 'true' }, 'VarzeaPro')),
    h('div', { class: 'shell-top__actions' }, bellSlot, avatarWrap));

  // Navegação principal com o botão central de ações
  const link = (item) => h('a', {
    class: 'shell-nav__link', href: item.href, 'aria-current': item.id === section ? 'page' : null,
  }, icon(item.icon), h('span', {}, item.label));
  const [home, teams, courts, profileLink] = NAV_ITEMS.map(link);
  const actionBtn = h('button', { class: 'shell-action', type: 'button', 'aria-label': 'Ações rápidas', 'aria-haspopup': 'dialog' },
    h('span', { class: 'shell-action__hex' }, icon('plus')),
    h('span', { class: 'shell-action__label', 'aria-hidden': 'true' }, 'Ação'));
  const nav = h('nav', { class: 'shell-nav', 'aria-label': 'Principal' }, home, teams, actionBtn, courts, profileLink);

  document.body.prepend(top, nav);

  // Folha de ações rápidas
  actionBtn.addEventListener('click', async () => {
    if (state.membership === undefined) {
      try {
        const { getMyMembership } = await import('../core/api.js');
        state.membership = await getMyMembership();
      } catch (err) {
        notifyError(err, 'quick-actions');
        state.membership = null;
      }
    }
    const items = visibleActions(state).map((action) => h('li', {},
      h('a', { class: 'quick-action', href: action.href },
        h('span', { class: 'quick-action__icon' }, icon(action.icon)),
        h('span', {}, action.label))));
    openSheet({ title: 'Ações rápidas', opener: actionBtn, content: h('ul', { class: 'quick-actions' }, items) });
  });

  // Menu do avatar
  const menuItem = (href, label, iconName) => h('a', { class: 'shell-menu__item', role: 'menuitem', href }, icon(iconName), label);
  function buildMenu() {
    const isMaster = state.roles.some((r) => r.role === 'master');
    const god = isGod(state.roles, state.profile);
    const canModerate = state.roles.some((r) => r.role === 'master' || r.role === 'moderator');
    return [
      god
        ? h('p', { class: 'god-badge', 'aria-hidden': 'true' }, 'MODO DEUS') : null,
      state.profile?.username
        ? menuItem(`/app/jogador.html?u=${encodeURIComponent(state.profile.username)}`, 'Minha carta', 'card') : null,
      menuItem('/app/novidades.html', 'Novidades', 'bell'),
      menuItem('/sobre.html', 'Sobre o VP', 'info'),
      menuItem('/app/contato.html', 'Fale com o criador', 'mail'),
      canModerate ? menuItem('/app/moderacao.html', 'Moderação', 'mod') : null,
      isMaster ? menuItem('/app/master.html', 'Master', 'master') : null,
      ...menuFactories.map((factory) => factory()),
      h('button', { class: 'shell-menu__item', role: 'menuitem', type: 'button', onclick: async () => { const { signOut } = await import('../core/auth.js'); signOut(); } }, icon('logout'), 'Sair'),
    ].filter(Boolean);
  }
  const closeMenu = () => {
    menu.hidden = true;
    avatarBtn.setAttribute('aria-expanded', 'false');
  };
  const openMenu = () => {
    menu.replaceChildren(...buildMenu());
    menu.hidden = false;
    avatarBtn.setAttribute('aria-expanded', 'true');
    menu.querySelector('[role="menuitem"]')?.focus();
  };
  avatarBtn.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()));
  document.addEventListener('click', (event) => { if (!avatarWrap.contains(event.target)) closeMenu(); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      closeMenu();
      avatarBtn.focus();
    }
  });

  // "Instalar app" some quando já está instalado.
  menuFactories.push(() => (currentInstallMode() === 'installed'
    ? null
    : h('button', {
      class: 'shell-menu__item', role: 'menuitem', type: 'button',
      onclick: () => { closeMenu(); startInstall(avatarBtn); },
    }, icon('install'), 'Instalar app')));

  instance = {
    setUser({ profile, roles = [], membership }) {
      state.profile = profile;
      state.roles = roles;
      if (membership !== undefined) state.membership = membership;
      avatarImg.src = profile.avatar_url || PLACEHOLDER;
      avatarBtn.setAttribute('aria-label', `Menu da conta de ${profile.nickname || profile.username || 'jogador'}${isGod(roles, profile) ? ', Modo Deus' : ''}`);
      avatarBtn.disabled = false;
      if (profile.onboarding_done && !bellMounted) {
        bellMounted = true;
        import('./notification-bell.js')
          .then(({ mountNotificationBell }) => mountNotificationBell(bellSlot, profile))
          .catch((err) => console.error('[VarzeaPro:bell]', err));
      }
      if (profile.onboarding_done && !releaseChecked) {
        releaseChecked = true;
        import('./release-popup.js')
          .then(({ maybeShowRelease }) => maybeShowRelease(profile))
          .catch((err) => console.error('[VarzeaPro:release]', err));
      }
    },
  };
  return instance;
}
