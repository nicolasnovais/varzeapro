import { h } from './dom.js';
import { showToast, notifyError } from './toast.js';
import { confirmDialog } from './modal.js';
import { skeleton, emptyState } from './states.js';
import {
  getNotifications, countUnreadNotifications, markNotificationsRead, respondInclusion, subscribeNotifications,
  getMyMembership, getMyReservation,
} from '../core/api.js';
import { describeNotification } from '../lib/notifications.js';
import { timeAgo, isOpen } from '../lib/format.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function bellIcon() {
  const icon = document.createElementNS(SVG_NS, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3a1.5 1.5 0 0 0-3 0v1.16A7 7 0 0 0 5 11v5l-2 2v1h18v-1Z');
  path.setAttribute('fill', 'currentColor');
  icon.append(path);
  return icon;
}

// Time em que o usuário ainda pode recusar a inclusão, ou null.
export async function pendingInclusionTeamId() {
  const membership = await getMyMembership();
  return isOpen(membership?.refuse_until) ? membership.team?.id ?? null : null;
}

// Pergunta antes de recusar e diz para onde o jogador vai.
export async function confirmRefusal(teamName) {
  const reservation = await getMyReservation();
  const message = reservation?.team
    ? `Você sai do ${teamName} e volta ao ${reservation.team.name}.`
    : `Você sai do ${teamName} e fica sem time.`;
  return confirmDialog({ title: 'Recusar inclusão', message, confirmLabel: 'Recusar', danger: !reservation?.team });
}

export function renderNotificationItem(n, { pendingTeamId = null, onChange } = {}) {
  const d = describeNotification(n);
  const canRespond = d.canRespond && n.payload?.team_id != null && n.payload.team_id === pendingTeamId;

  let actions = null;
  if (canRespond) {
    const accept = h('button', { class: 'btn btn--primary btn--sm', type: 'button' }, 'Aceitar');
    const refuse = h('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Recusar');
    const respond = async (yes) => {
      accept.disabled = true;
      refuse.disabled = true;
      try {
        const backTo = await respondInclusion(n.payload.team_id, yes);
        showToast(yes ? 'Bem-vindo ao time!' : (backTo ? 'Recusado. Você voltou ao seu time anterior.' : 'Inclusão recusada.'), 'success');
        onChange?.();
      } catch (err) {
        notifyError(err, 'respond-inclusion');
        accept.disabled = false;
        refuse.disabled = false;
      }
    };
    accept.addEventListener('click', () => respond(true));
    refuse.addEventListener('click', async () => {
      try {
        if (await confirmRefusal(n.payload.team_name ?? 'time')) await respond(false);
      } catch (err) {
        notifyError(err, 'refuse-inclusion');
      }
    });
    actions = h('div', { class: 'notif__actions' }, accept, refuse);
  }

  return h('li', { class: `notif${n.read_at ? '' : ' is-unread'}` },
    h('a', { class: 'notif__text', href: d.href }, d.text),
    h('time', { class: 'notif__time', datetime: n.created_at }, timeAgo(n.created_at)),
    actions);
}

export function mountNotificationBell(host, profile) {
  const badge = h('span', { class: 'bell__count', hidden: true });
  const button = h('button', { class: 'bell', type: 'button', 'aria-label': 'Avisos', 'aria-expanded': 'false' }, bellIcon(), badge);
  const list = h('ul', { class: 'notif-list' });
  const panel = h('div', { class: 'bell__panel', hidden: true },
    h('div', { class: 'bell__head' }, h('strong', {}, 'Avisos'), h('a', { href: '/app/notificacoes.html' }, 'Ver todos')),
    list);
  const wrap = h('div', { class: 'bell-wrap' }, button, panel);

  let unread = 0;
  const setCount = (count) => {
    unread = count;
    badge.hidden = count === 0;
    badge.textContent = count > 9 ? '9+' : String(count);
    button.setAttribute('aria-label', count ? `Avisos, ${count} não lidos` : 'Avisos');
  };

  async function load() {
    list.setAttribute('aria-busy', 'true');
    list.replaceChildren(h('li', {}, skeleton('list')));
    const [items, pendingTeamId] = await Promise.all([getNotifications({ limit: 10 }), pendingInclusionTeamId()]);
    list.removeAttribute('aria-busy');
    list.replaceChildren(...(items.length
      ? items.map((n) => renderNotificationItem(n, { pendingTeamId, onChange: () => window.location.reload() }))
      : [h('li', {}, emptyState({ title: 'Nada por aqui', text: 'Avisos do seu time e das quadras aparecem aqui.' }))]));
  }

  async function open() {
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    try {
      await load();
      if (unread) {
        await markNotificationsRead();
        setCount(0);
      }
    } catch (err) {
      list.replaceChildren();
      list.removeAttribute('aria-busy');
      notifyError(err, 'bell');
    }
  }

  function close() {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }

  button.addEventListener('click', () => (panel.hidden ? open() : close()));
  document.addEventListener('click', (event) => { if (!wrap.contains(event.target)) close(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); });

  host.append(wrap);
  const refreshCount = () => countUnreadNotifications().then(setCount);
  refreshCount().catch((err) => console.error('[VarzeaPro:bell]', err));
  window.addEventListener('vp:notifications-changed', () => {
    refreshCount().catch((err) => console.error('[VarzeaPro:bell]', err));
  });
  subscribeNotifications(profile.id, (n) => {
    // Recontar no servidor: o aviso pode já ter chegado lido (ex.: Novidades após "Ciente")
    refreshCount().catch((err) => console.error('[VarzeaPro:bell]', err));
    showToast(describeNotification(n).text, 'info', 6000);
    if (!panel.hidden) load().catch((err) => notifyError(err, 'bell'));
  });
  return wrap;
}
