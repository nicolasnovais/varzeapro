import { h } from './dom.js';
import { notifyError } from './toast.js';
import { enhancePasswordFields } from './password-toggle.js';
import { initPwa } from './pwa.js';

// Chamado no topo de toda página.
export function boot() {
  const bar = h('div', { class: 'offline-banner', role: 'status', hidden: true },
    'Sem conexão. O que você digitou continua aqui; salve quando a internet voltar.');
  document.body.append(bar);
  const update = () => { bar.hidden = navigator.onLine; };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();

  enhancePasswordFields();

  window.addEventListener('unhandledrejection', (event) => notifyError(event.reason, 'unhandled'));
  window.addEventListener('error', (event) => notifyError(event.error ?? event.message, 'error'));

  initPwa();
}
