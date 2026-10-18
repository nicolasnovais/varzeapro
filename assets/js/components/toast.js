import { h } from './dom.js';
import { translateError } from '../core/errors.js';

let host = null;

// ms = 0 mantém o toast até o usuário agir. action = { label, onClick } opcional.
export function showToast(message, type = 'info', ms = 4000, action = null) {
  if (!host) {
    host = h('div', { class: 'toast-host', 'aria-live': 'polite' });
    document.body.append(host);
  }
  const dismiss = () => {
    el.classList.add('toast--out');
    setTimeout(() => el.remove(), 300);
  };
  const el = h('div', { class: `toast toast--${type}`, role: type === 'error' ? 'alert' : 'status' },
    type === 'achievement' ? h('span', { class: 'toast__tag', 'aria-hidden': 'true' }, 'boa!') : null,
    h('span', { class: 'toast__text' }, message),
    action
      ? h('button', {
        class: 'btn btn--secondary btn--sm toast__action',
        type: 'button',
        onclick: () => { dismiss(); action.onClick(); },
      }, action.label)
      : null);
  host.append(el);
  if (ms > 0) setTimeout(dismiss, ms);
}

export function notifyError(err, context = 'app') {
  console.error(`[VarzeaPro:${context}]`, err);
  showToast(translateError(err), 'error', 6000);
}
