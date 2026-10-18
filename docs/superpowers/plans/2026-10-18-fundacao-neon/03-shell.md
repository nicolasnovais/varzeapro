# Fundação Neon · Parte 3: shell de app (Tarefa 8)

Leia antes `00-overview.md`. As Tarefas 1 a 7 já estão na `main`.

---

### Task 8: Shell de app (topo, bottom nav, rail, folha de ações, menu do avatar)

**Files:**
- Create:
  - `assets/js/components/icons.js`
  - `assets/js/components/sheet.js`
  - `assets/js/components/app-shell.js`
  - `scratch-shell.html` e `scratch-375.html`, só para teste local. Não vão para o commit, porque o `.gitignore` já ignora `scratch-*.html`.
- Modify:
  - `assets/css/shell.css` (preenchido)
  - `assets/css/components.css` (remove a navbar; posição do sino no rail)
  - `index.html` (topo público)
  - as 14 páginas logadas em `assets/js/pages/` e seus HTML em `app/` (`<body class="has-shell">`)
- Delete: `assets/js/components/navbar.js`

**Interfaces:**
- Consumes:
  - `NAV_ITEMS` e `navSection(pathname)` de `lib/nav.js` (Tarefa 2).
  - `visibleActions(ctx)` de `lib/quick-actions.js` (Tarefa 2).
  - `mountNotificationBell(host, profile)` de `components/notification-bell.js`.
  - `signOut()` de `core/auth.js` e `getMyMembership()` de `core/api.js`.
  - `notifyError(err, ctx)` de `components/toast.js`.
- Produces:
  - `icon(name)` devolve um `SVGElement` com classe `icon`. Nomes: `home`, `shield`, `court`, `user`, `plus`, `search`, `pin`, `invite`, `card`, `mod`, `master`, `logout`, `install`, `share`, `close`.
  - `openSheet({ title, content, opener })` devolve `{ close, dialog }`.
  - `mountAppShell()` devolve `{ setUser({ profile, roles, membership }) }`.
    - Dentro do módulo, `menuFactories` é uma lista de funções `() => Node | null`, chamadas a cada abertura do menu do avatar. Os itens aparecem antes de "Sair". A Tarefa 9 acrescenta "Instalar app" nessa lista.
  - Classes CSS `.shell-top`, `.shell-top--app`, `.shell-top--public`, `.shell-brand`, `.shell-nav`, `.shell-action`, `.has-shell`, `.sheet` e `.quick-actions`.

- [ ] **Step 1: Ícones (`assets/js/components/icons.js`)**

```js
// Ícones de traço (24×24), desenhados com createElementNS. A cor vem de currentColor.
const SVG_NS = 'http://www.w3.org/2000/svg';

const PATHS = {
  home: ['M3 10.5 12 3l9 7.5', 'M5 9.5V21h5v-6h4v6h5V9.5'],
  shield: ['M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z'],
  court: ['M3 5h18v14H3z', 'M12 5v14', 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'],
  user: ['M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M4 21c0-4 3.6-6 8-6s8 2 8 6'],
  plus: ['M12 5v14', 'M5 12h14'],
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M21 21l-5-5'],
  pin: ['M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z', 'M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'],
  invite: ['M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M8.5 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M19 8v6', 'M16 11h6'],
  card: ['M6 2h12l2 3v12l-8 5-8-5V5z'],
  mod: ['M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z', 'M9 12l2 2 4-4'],
  master: ['M3 7l4 4 5-7 5 7 4-4-2 12H5z'],
  logout: ['M9 21H5V3h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  install: ['M12 3v12', 'M7 10l5 5 5-5', 'M5 21h14'],
  share: ['M12 3v13', 'M8 7l4-4 4 4', 'M5 12v9h14v-9'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
};

export function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  for (const d of PATHS[name] ?? []) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}
```

- [ ] **Step 2: Folha (`assets/js/components/sheet.js`)**

```js
import { h } from './dom.js';
import { icon } from './icons.js';

let seq = 0;

// Folha que sobe de baixo no celular e vira modal central no desktop (shell.css).
// <dialog> com showModal(): Esc fecha, o foco fica preso e o fundo fica inerte.
export function openSheet({ title, content, opener = null }) {
  const titleId = `sheet-title-${++seq}`;
  const handle = h('div', { class: 'sheet__handle', 'aria-hidden': 'true' }, h('span'));
  const dialog = h('dialog', { class: 'sheet', 'aria-labelledby': titleId },
    h('div', { class: 'sheet__body' },
      handle,
      h('div', { class: 'sheet__head' },
        h('h2', { class: 'sheet__title', id: titleId }, title),
        h('button', { class: 'sheet__close', type: 'button', 'aria-label': 'Fechar', onclick: () => dialog.close() }, icon('close'))),
      content));

  // Clique fora do conteúdo (no fundo) fecha.
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });

  // Arrastar a alça para baixo fecha.
  let startY = null;
  handle.addEventListener('pointerdown', (event) => {
    startY = event.clientY;
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointerup', (event) => {
    if (startY != null && event.clientY - startY > 60) dialog.close();
    startY = null;
  });

  dialog.addEventListener('close', () => {
    dialog.remove();
    opener?.focus();
  });
  document.body.append(dialog);
  dialog.showModal();
  return { close: () => dialog.close(), dialog };
}
```

- [ ] **Step 3: Shell (`assets/js/components/app-shell.js`)**

```js
import { h } from './dom.js';
import { icon } from './icons.js';
import { openSheet } from './sheet.js';
import { notifyError } from './toast.js';
import { mountNotificationBell } from './notification-bell.js';
import { signOut } from '../core/auth.js';
import { getMyMembership } from '../core/api.js';
import { NAV_ITEMS, navSection } from '../lib/nav.js';
import { visibleActions } from '../lib/quick-actions.js';

const PLACEHOLDER = '/assets/img/avatar-placeholder.svg';

// Monta topo + bottom nav (rail no desktop). Chame logo depois de boot(), antes de qualquer await,
// para a navegação aparecer no primeiro quadro. Os dados do usuário chegam depois, por setUser().
export function mountAppShell() {
  const state = { profile: null, roles: [], membership: undefined };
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
    const canModerate = state.roles.some((r) => r.role === 'master' || r.role === 'moderator');
    return [
      state.profile?.username
        ? menuItem(`/app/jogador.html?u=${encodeURIComponent(state.profile.username)}`, 'Minha carta', 'card') : null,
      canModerate ? menuItem('/app/moderacao.html', 'Moderação', 'mod') : null,
      isMaster ? menuItem('/app/master.html', 'Master', 'master') : null,
      ...menuFactories.map((factory) => factory()),
      h('button', { class: 'shell-menu__item', role: 'menuitem', type: 'button', onclick: () => signOut() }, icon('logout'), 'Sair'),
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

  return {
    setUser({ profile, roles = [], membership }) {
      state.profile = profile;
      state.roles = roles;
      if (membership !== undefined) state.membership = membership;
      avatarImg.src = profile.avatar_url || PLACEHOLDER;
      avatarBtn.setAttribute('aria-label', `Menu da conta de ${profile.nickname || profile.username || 'jogador'}`);
      avatarBtn.disabled = false;
      if (profile.onboarding_done && !bellSlot.firstChild) mountNotificationBell(bellSlot, profile);
    },
  };
}
```

- [ ] **Step 4: Estilos (`assets/css/shell.css`)**

Substitua o comentário provisório por:

```css
/* Shell do app: topo + bottom nav no celular, rail lateral no desktop (a partir de 860px). */
.has-shell {
  --toast-offset: calc(var(--shell-nav-h) + 16px + env(safe-area-inset-bottom));
  padding-top: calc(var(--shell-top-h) + env(safe-area-inset-top));
  padding-bottom: calc(var(--shell-nav-h) + 24px + env(safe-area-inset-bottom));
}

.shell-top {
  z-index: 30;
  display: flex; align-items: center; justify-content: space-between; gap: var(--s-3);
  background: rgba(5, 6, 12, .9);
  border-bottom: 1px solid var(--line);
  view-transition-name: shell-top;
}
.shell-top--app {
  position: fixed; inset: 0 0 auto 0;
  height: calc(var(--shell-top-h) + env(safe-area-inset-top));
  padding: env(safe-area-inset-top) var(--s-4) 0;
}
.shell-top--public { position: sticky; top: 0; padding: var(--s-2) var(--s-4); }
@supports (backdrop-filter: blur(1px)) {
  .shell-top { background: rgba(5, 6, 12, .7); backdrop-filter: blur(12px); }
}

.shell-brand {
  display: inline-flex; align-items: center; gap: var(--s-2);
  min-height: 44px;
  color: var(--text); text-decoration: none;
  font: 700 1.05rem var(--font-display); text-transform: uppercase; letter-spacing: .06em;
}
.shell-brand:hover { color: var(--text); }
.shell-brand__mark {
  display: grid; place-items: center;
  width: 32px; height: 36px;
  clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
  background: var(--grad-primary);
  color: var(--bg);
  font: 700 .8rem var(--font-display);
}
.shell-top__actions { display: flex; align-items: center; gap: var(--s-2); }

.shell-avatar-wrap { position: relative; }
.shell-avatar { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer; }
.shell-avatar:disabled { cursor: default; }
.shell-avatar__img {
  width: 34px; height: 34px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--cyan);
  box-shadow: var(--glow-cyan);
  background: var(--bg-2);
}
.shell-menu {
  position: absolute; right: 0; top: calc(100% + 8px); z-index: 40;
  display: grid; gap: 2px;
  min-width: 210px;
  padding: var(--s-2);
  background: var(--surface-solid);
  border: 1px solid var(--line);
  box-shadow: var(--shadow-card);
}
.shell-menu__item {
  display: flex; align-items: center; gap: var(--s-3);
  width: 100%; min-height: 44px; padding: 0 var(--s-3);
  border: 0; background: none; cursor: pointer;
  color: var(--text); font: 600 .9rem var(--font-body); text-align: left; text-decoration: none;
}
.shell-menu__item:hover, .shell-menu__item:focus-visible { background: rgba(0, 229, 255, .08); color: var(--cyan); }
.shell-menu__item .icon { width: 18px; height: 18px; flex: none; }

/* Bottom nav */
.shell-nav {
  position: fixed; left: 10px; right: 10px; bottom: calc(10px + env(safe-area-inset-bottom)); z-index: 31;
  display: grid; grid-template-columns: repeat(5, 1fr); align-items: center;
  height: var(--shell-nav-h);
  background: rgba(10, 12, 24, .94);
  border: 1px solid var(--line);
  border-radius: 14px 14px 6px 6px;
  view-transition-name: shell-nav;
}
@supports (backdrop-filter: blur(1px)) {
  .shell-nav { background: rgba(14, 16, 34, .72); backdrop-filter: blur(12px); }
}
.shell-nav__link {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
  height: 100%; min-height: 44px;
  color: var(--text-2); text-decoration: none;
  font: 600 .7rem var(--font-display); text-transform: uppercase; letter-spacing: .08em;
}
.shell-nav__link .icon { width: 22px; height: 22px; }
.shell-nav__link:hover { color: var(--text); }
.shell-nav__link[aria-current='page'] { color: var(--cyan); text-shadow: var(--glow-cyan); }
.shell-nav__link[aria-current='page'] .icon { filter: drop-shadow(0 0 6px var(--cyan)); }

/* Botão central (hexágono) */
.shell-action {
  display: grid; justify-items: center; align-content: center;
  height: 100%; padding: 0;
  border: 0; background: none; cursor: pointer;
  color: var(--text-2); font: 600 .7rem var(--font-display); text-transform: uppercase; letter-spacing: .08em;
  filter: drop-shadow(var(--glow-magenta));
}
.shell-action__hex {
  display: grid; place-items: center;
  width: 54px; height: 58px;
  margin-top: -30px;
  clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
  background: var(--grad-primary);
  color: var(--bg);
  transition: transform .15s;
}
.shell-action:hover .shell-action__hex { transform: scale(1.06); }
.shell-action__hex .icon { width: 26px; height: 26px; stroke-width: 2.5; }
.shell-action__label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

/* Folha (ações rápidas, instalar app) */
.sheet {
  width: 100%; max-width: none;
  margin: auto 0 0; padding: 0;
  border: 1px solid var(--line); border-bottom: 0;
  border-radius: 18px 18px 0 0;
  background: var(--surface-solid);
  color: var(--text);
  animation: sheet-up .22s ease-out;
}
.sheet::backdrop { background: rgba(0, 0, 0, .6); }
.sheet__body { padding: 0 var(--s-4) calc(var(--s-5) + env(safe-area-inset-bottom)); }
.sheet__handle { display: grid; place-items: center; height: 28px; cursor: grab; touch-action: none; }
.sheet__handle span { width: 44px; height: 4px; border-radius: 2px; background: var(--line-strong); }
.sheet__head { display: flex; align-items: center; justify-content: space-between; gap: var(--s-2); margin-bottom: var(--s-3); }
.sheet__title { margin: 0; font-size: 1.1rem; }
.sheet__close { display: grid; place-items: center; width: 44px; height: 44px; border: 0; background: none; color: var(--text-2); cursor: pointer; }
.sheet__close .icon { width: 22px; height: 22px; }
@keyframes sheet-up { from { transform: translateY(40px); opacity: 0; } }

.quick-actions { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-2); }
.quick-action {
  display: flex; align-items: center; gap: var(--s-3);
  min-height: 52px; padding: 0 var(--s-3);
  border: 1px solid var(--line);
  background: rgba(0, 229, 255, .04);
  color: var(--text); text-decoration: none;
  font: 700 .9rem var(--font-display); text-transform: uppercase; letter-spacing: .06em;
}
.quick-action:hover { color: var(--cyan); border-color: var(--cyan); }
.quick-action__icon { display: grid; place-items: center; width: 36px; height: 36px; color: var(--magenta); border: 1px solid rgba(255, 43, 214, .5); background: rgba(255, 43, 214, .1); }
.quick-action__icon .icon { width: 20px; height: 20px; }

/* Desktop: rail lateral */
@media (min-width: 860px) {
  .has-shell { --toast-offset: 0px; padding-top: 0; padding-bottom: 0; padding-left: var(--shell-rail-w); }
  .shell-top--app {
    inset: 0 auto 0 0;
    width: var(--shell-rail-w); height: auto;
    flex-direction: column; justify-content: space-between;
    padding: var(--s-4) 0;
    border-bottom: 0; border-right: 1px solid var(--line);
  }
  .shell-top--app .shell-brand__name { display: none; }
  .shell-top--app .shell-top__actions { flex-direction: column; }
  .shell-top--app .shell-menu { right: auto; top: auto; left: calc(100% + 8px); bottom: 0; }
  .shell-top--app .bell__panel { right: auto; top: auto; left: calc(100% + 8px); bottom: 0; }
  .shell-nav {
    left: 0; right: auto; top: 50%; bottom: auto;
    translate: 0 -50%;
    width: var(--shell-rail-w); height: auto;
    grid-template-columns: 1fr; gap: var(--s-1);
    padding: var(--s-2) 0;
    border: 0; border-radius: 0;
    background: none;
    backdrop-filter: none;
  }
  .shell-nav__link { height: 64px; }
  .shell-action { order: -1; padding-bottom: var(--s-3); }
  .shell-action__hex { margin-top: 0; width: 48px; height: 52px; }
  .shell-action__label { position: static; width: auto; height: auto; overflow: visible; clip: auto; margin-top: 4px; }
  .sheet { width: min(92vw, 440px); margin: auto; border-bottom: 1px solid var(--line); border-radius: var(--r-lg); }
  .sheet__handle { display: none; }
  .sheet__body { padding-top: var(--s-4); }
}
```

- [ ] **Step 5: Remover a navbar antiga**

Em `assets/css/components.css`, apague o bloco `/* Navbar */` inteiro: as regras `.navbar`, `.navbar__brand`, `.brand-mark`, `.navbar__links` e as duas regras `.navbar__links a:not(.btn)`. O primeiro bloco que fica é `/* Toast */`.

Apague `assets/js/components/navbar.js`:

```bash
git rm assets/js/components/navbar.js
```

- [ ] **Step 5b: Estados no sino (`components/notification-bell.js`)**

Acrescente o import `import { skeleton, emptyState } from './states.js';`. Em `load()`, troque:

```js
    const [items, pendingTeamId] = await Promise.all([getNotifications({ limit: 10 }), pendingInclusionTeamId()]);
    list.replaceChildren(...(items.length
      ? items.map((n) => renderNotificationItem(n, { pendingTeamId, onChange: () => window.location.reload() }))
      : [h('li', { class: 'muted' }, 'Nenhum aviso ainda.')]));
```

por:

```js
    list.setAttribute('aria-busy', 'true');
    list.replaceChildren(h('li', {}, skeleton('list')));
    const [items, pendingTeamId] = await Promise.all([getNotifications({ limit: 10 }), pendingInclusionTeamId()]);
    list.removeAttribute('aria-busy');
    list.replaceChildren(...(items.length
      ? items.map((n) => renderNotificationItem(n, { pendingTeamId, onChange: () => window.location.reload() }))
      : [h('li', {}, emptyState({ title: 'Nada por aqui', text: 'Avisos do seu time e das quadras aparecem aqui.' }))]));
```

Se a busca falhar, `open()` já chama `notifyError`. Para o skeleton não ficar girando, acrescente `list.replaceChildren();` e `list.removeAttribute('aria-busy');` no `catch` de `open()`, antes de `notifyError(err, 'bell');`.

Inclua `assets/js/components/notification-bell.js` no `git add` do Step 9.

- [ ] **Step 6: Topo público na landing (`index.html`)**

Troque o `<header class="navbar"> ... </header>` inteiro por:

```html
  <header class="shell-top shell-top--public">
    <a class="shell-brand" href="/"><span class="shell-brand__mark" aria-hidden="true">VP</span><span class="shell-brand__name">VarzeaPro</span></a>
    <nav class="shell-top__actions" aria-label="Conta">
      <a class="btn btn--ghost btn--sm" href="/login.html" data-cta-login>Entrar</a>
      <a class="btn btn--primary btn--sm" href="/cadastro.html" data-cta>Criar minha carta</a>
    </nav>
  </header>
```

Os atributos `data-cta` e `data-cta-login` continuam, porque `landing.js` os usa.

- [ ] **Step 7: Ligar o shell nas 14 páginas logadas**

Em cada arquivo da tabela, faça três trocas:

1. `import { renderNavbar } from '../components/navbar.js';` vira `import { mountAppShell } from '../components/app-shell.js';`.
2. Logo abaixo da linha `boot();`, acrescente `const shell = mountAppShell();`.
3. Troque a chamada `renderNavbar(...)` pela linha da coluna "Depois".

| Página | Antes | Depois |
|---|---|---|
| `convite.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles, membership });` |
| `jogador.js` | `renderNavbar({ profile: me, roles });` | `shell.setUser({ profile: me, roles });` |
| `local.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles });` |
| `local-novo.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles });` |
| `master.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles });` |
| `moderacao.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles });` |
| `notificacoes.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles });` |
| `painel.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles, membership });` |
| `perfil.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles, membership });` |
| `quadra.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles });` |
| `quadras.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles });` |
| `time.js` | `renderNavbar({ profile: me, roles });` | `shell.setUser({ profile: me, roles });` |
| `time-novo.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles, membership });` |
| `times.js` | `renderNavbar({ profile, roles });` | `shell.setUser({ profile, roles, membership });` |

Em `perfil.js`, a variável `profile` é `let` e muda quando o perfil é salvo. O shell recebe o perfil inicial, e isso basta: o avatar do topo se atualiza na próxima página.

Nos HTML correspondentes (`app/convite.html`, `app/jogador.html`, `app/local.html`, `app/local-novo.html`, `app/master.html`, `app/moderacao.html`, `app/notificacoes.html`, `app/painel.html`, `app/perfil.html`, `app/quadra.html`, `app/quadras.html`, `app/time.html`, `app/time-novo.html`, `app/times.html`), troque `<body>` por `<body class="has-shell">`. `app/onboarding.html` **não** muda.

Confira:

```bash
grep -rn "navbar" assets/js app *.html          # esperado: vazio
grep -L 'class="has-shell"' app/*.html          # esperado: só app/onboarding.html
grep -c "mountAppShell()" assets/js/pages/*.js | grep -v ":0" | wc -l   # esperado: 14
```

- [ ] **Step 8: Prévia local**

Crie `scratch-shell.html` na raiz (ignorado pelo git; o servidor local não aplica CSP):

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Prévia do shell</title>
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <link rel="stylesheet" href="/assets/css/hud.css">
  <link rel="stylesheet" href="/assets/css/shell.css">
  <link rel="stylesheet" href="/assets/css/states.css">
  <link rel="stylesheet" href="/assets/css/card.css">
</head>
<body class="has-shell">
  <main class="container page stack">
    <h1>Prévia do shell</h1>
    <div class="panel stack"><h2>Painel</h2><p class="muted">Conteúdo de teste para ver rolagem e espaçamento.</p></div>
    <div class="panel stack"><h2>Outro</h2><p class="muted">Mais conteúdo.</p><a class="btn btn--primary" href="#">Primário</a> <a class="btn btn--secondary" href="#">Secundário</a></div>
    <div style="height:900px"></div>
  </main>
  <script type="module">
    import { boot } from '/assets/js/components/boot.js';
    import { mountAppShell } from '/assets/js/components/app-shell.js';
    boot();
    const shell = mountAppShell();
    shell.setUser({
      profile: { id: 'x', username: 'nicolas', nickname: 'Nicolas', avatar_url: null, onboarding_done: false },
      roles: [{ role: 'master' }],
      membership: { role: 'captain', team: { slug: 'unidos', name: 'Unidos' } },
    });
    const params = new URLSearchParams(location.search);
    if (params.has('sheet')) document.querySelector('.shell-action').click();
    if (params.has('menu')) document.querySelector('.shell-avatar').click();
  </script>
</body>
</html>
```

E `scratch-375.html`, que embute a prévia num iframe de 375px:

```html
<!doctype html>
<html><body style="margin:0;background:#111">
  <iframe src="/scratch-shell.html" style="width:375px;height:740px;border:0;display:block"></iframe>
  <iframe src="/scratch-shell.html?sheet=1" style="width:375px;height:740px;border:0;display:block;margin-top:8px"></iframe>
</body></html>
```

Rode `npm run dev` e tire os prints:

```bash
CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=600,1500 --virtual-time-budget=4000 --screenshot="$TEMP/shell-375.png" http://localhost:3000/scratch-375.html
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=1280,800 --virtual-time-budget=4000 --screenshot="$TEMP/shell-1280.png" http://localhost:3000/scratch-shell.html
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=1280,800 --virtual-time-budget=4000 --screenshot="$TEMP/shell-menu.png" "http://localhost:3000/scratch-shell.html?menu=1"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=1280,1000 --virtual-time-budget=4000 --screenshot="$TEMP/landing.png" http://localhost:3000/
```

Leia os PNG e confira:
- **375px:**
  - Topo com marca e avatar; bottom nav com 4 itens e o hexágono saltando.
  - Nenhum conteúdo escondido atrás das barras e nenhuma rolagem horizontal.
  - A segunda moldura mostra a folha "Ações rápidas" com "Buscar quadra", "Convidar parça" e "Cadastrar local". Capitão não vê "Criar time".
- **1280px:** rail à esquerda com o hexágono "Ação" no topo, os 4 itens no meio e o avatar embaixo. O conteúdo começa depois do rail.
- **Menu:** "Minha carta", "Moderação", "Master" e "Sair", abrindo à direita do rail.
- **Landing:** topo público com "Entrar" e "Criar minha carta", sem bottom nav.

Corrija o que estiver errado antes de seguir.

- [ ] **Step 9: Verificar e commitar**

Run: `npm test`
Expected: PASS.

```bash
git add assets/js/components/icons.js assets/js/components/sheet.js assets/js/components/app-shell.js \
  assets/css/shell.css assets/css/components.css index.html assets/js/pages app
git status --short    # scratch-*.html não aparece (ignorado)
git commit -m "feat: add app shell with bottom nav, rail and quick actions

Replaces the old navbar on every logged-in page.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, faça a rotina de entrega. Em produção, sem login, confira que `/` mostra o topo público. As páginas logadas o usuário confere no checklist final (Tarefa 11).
