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
