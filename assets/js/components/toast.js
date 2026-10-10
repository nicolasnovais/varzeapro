import { h } from './dom.js';
import { translateError } from '../core/errors.js';

let host = null;

export function showToast(message, type = 'info', ms = 4000) {
  if (!host) {
    host = h('div', { class: 'toast-host', 'aria-live': 'polite' });
    document.body.append(host);
  }
  const el = h('div', { class: `toast toast--${type}`, role: type === 'error' ? 'alert' : 'status' }, message);
  host.append(el);
  setTimeout(() => {
    el.classList.add('toast--out');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

export function notifyError(err, context = 'app') {
  console.error(`[VarzeaPro:${context}]`, err);
  showToast(translateError(err), 'error', 6000);
}
