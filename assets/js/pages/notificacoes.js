import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getNotifications, markNotificationsRead } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { renderNotificationItem, pendingInclusionTeamId } from '../components/notification-bell.js';
import { notifyError } from '../components/toast.js';

boot();
const shell = mountAppShell();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const roles = await getMyRoles();
shell.setUser({ profile, roles });

const PAGE_SIZE = 20;
const list = document.querySelector('#notif-list');
const moreButton = document.querySelector('#more-btn');
const pendingTeamId = await pendingInclusionTeamId();
let offset = 0;

async function load() {
  const items = await getNotifications({ limit: PAGE_SIZE, offset });
  list.append(...items.map((n) => renderNotificationItem(n, { pendingTeamId, onChange: () => window.location.reload() })));
  if (offset === 0 && items.length === 0) list.append(h('li', { class: 'muted' }, 'Nenhum aviso ainda.'));
  offset += items.length;
  moreButton.hidden = items.length < PAGE_SIZE;
}

moreButton.addEventListener('click', () => load().catch((err) => notifyError(err, 'notifications-more')));
await load();
// Os destaques de não lido ficam nesta visita; no banco, tudo passa a lido.
await markNotificationsRead().catch((err) => notifyError(err, 'notifications-read'));
