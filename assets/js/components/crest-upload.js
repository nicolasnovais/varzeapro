import { h } from './dom.js';
import { checkRawFile, processAvatar } from '../lib/image.js';
import { translateError } from '../core/errors.js';

// Escolhe e prepara a imagem do escudo (mesmo tratamento da foto de perfil).
export function createCrestPicker({ onReady, onClear, hasCrest = false }) {
  const input = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1' });
  const choose = h('button', { class: 'btn btn--secondary', type: 'button' }, hasCrest ? 'Trocar escudo' : 'Enviar escudo');
  const clear = h('button', { class: 'btn btn--ghost', type: 'button', hidden: !hasCrest }, 'Usar escudo gerado');
  const status = h('small', { class: 'field-hint', 'aria-live': 'polite' },
    'Opcional. Sem imagem, o app gera um escudo com a sigla e as cores.');

  choose.addEventListener('click', () => input.click());
  clear.addEventListener('click', async () => {
    clear.disabled = true;
    try {
      await onClear?.();
      clear.hidden = true;
      choose.textContent = 'Enviar escudo';
      status.textContent = 'Usando o escudo gerado.';
    } catch (err) {
      console.error('[VarzeaPro:crest]', err);
      status.textContent = translateError(err);
    } finally {
      clear.disabled = false;
    }
  });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = checkRawFile(file);
    if (problem) {
      status.textContent = problem;
      return;
    }
    choose.disabled = true;
    status.textContent = 'Preparando a imagem...';
    try {
      await onReady(await processAvatar(file));
      status.textContent = 'Escudo pronto.';
      clear.hidden = false;
      choose.textContent = 'Trocar escudo';
    } catch (err) {
      console.error('[VarzeaPro:crest]', err);
      status.textContent = translateError(err);
    } finally {
      choose.disabled = false;
    }
  });

  return h('div', { class: 'stack' }, h('div', { class: 'manage-row__actions' }, choose, clear), status, input);
}
