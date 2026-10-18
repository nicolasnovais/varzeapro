import { h } from './dom.js';
import { translateError } from '../core/errors.js';

// Formatos de skeleton. Quem usa marca o contêiner com aria-busy="true" até os dados chegarem.
const LAYOUTS = {
  card: ['card'],
  list: ['title', 'line', 'short', 'line', 'short', 'line'],
  panel: ['title', 'line', 'short'],
};

export function skeleton(kind = 'panel') {
  const parts = LAYOUTS[kind] ?? LAYOUTS.panel;
  return h('div', { class: 'skeleton', 'aria-hidden': 'true' },
    parts.map((part) => h('div', { class: `skeleton__block skeleton__block--${part}` })));
}

function actionButton(action) {
  if (!action) return null;
  if (action.href) return h('a', { class: 'btn btn--primary btn--sm', href: action.href }, action.label);
  return h('button', { class: 'btn btn--primary btn--sm', type: 'button', onclick: action.onClick }, action.label);
}

export function emptyState({ icon = null, title, text = '', action = null }) {
  return h('div', { class: 'empty-state' },
    icon ? h('span', { class: 'empty-state__icon', 'aria-hidden': 'true' }, icon) : null,
    h('p', { class: 'empty-state__title' }, title),
    text ? h('p', { class: 'empty-state__text' }, text) : null,
    actionButton(action));
}

export function errorState({ error, onRetry = null }) {
  return h('div', { class: 'error-state', role: 'alert' },
    h('p', {}, translateError(error)),
    onRetry ? h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: onRetry }, 'Tentar de novo') : null);
}
