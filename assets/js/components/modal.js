import { h } from './dom.js';

export function confirmDialog({ title, message, confirmLabel = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog', class: 'stack' },
        h('h2', { class: 'dialog__title' }, title),
        h('p', {}, message),
        h('div', { class: 'dialog__actions' },
          h('button', { class: 'btn btn--ghost', value: 'cancel' }, 'Cancelar'),
          h('button', { class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`, value: 'ok' }, confirmLabel))));
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'ok');
      dialog.remove();
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

export function promptDialog({ title, label, confirmLabel = 'Confirmar', required = false, danger = false, maxLength = 500 }) {
  return new Promise((resolve) => {
    const input = h('textarea', { id: 'f-prompt', rows: '3', maxlength: String(maxLength) });
    const ok = h('button', { class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`, value: 'ok', disabled: required }, confirmLabel);
    input.addEventListener('input', () => { ok.disabled = required && !input.value.trim(); });
    const dialog = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog', class: 'stack' },
        h('h2', { class: 'dialog__title' }, title),
        h('div', { class: 'field' }, h('label', { for: 'f-prompt' }, label), input),
        h('div', { class: 'dialog__actions' },
          h('button', { class: 'btn btn--ghost', value: 'cancel' }, 'Cancelar'),
          ok)));
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'ok' ? input.value.trim() : null);
      dialog.remove();
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
