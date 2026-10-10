import { h } from './dom.js';
import { checkRawFile, processAvatar } from '../lib/image.js';
import { translateError } from '../core/errors.js';

const PLACEHOLDER = '/assets/img/avatar-placeholder.svg';

export function createAvatarUpload({ currentUrl, onProcessed }) {
  let savedUrl = currentUrl || PLACEHOLDER;
  let objectUrl = null;

  const img = h('img', { class: 'avatar-upload__img', src: savedUrl, alt: 'Sua foto de perfil' });
  const input = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1' });
  const button = h('button', { class: 'btn btn--secondary', type: 'button' }, currentUrl ? 'Trocar foto' : 'Escolher foto');
  const status = h('small', { class: 'field-hint', 'aria-live': 'polite' });

  const setPreview = (url) => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = url.startsWith('blob:') ? url : null;
    img.src = url;
  };
  const reset = () => setPreview(savedUrl);

  button.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = checkRawFile(file);
    if (problem) {
      status.textContent = problem;
      return;
    }
    button.disabled = true;
    status.textContent = 'Preparando a foto...';
    try {
      const blob = await processAvatar(file);
      setPreview(URL.createObjectURL(blob));
      status.textContent = 'Enviando...';
      savedUrl = await onProcessed(blob);
      status.textContent = 'Foto salva.';
      button.textContent = 'Trocar foto';
    } catch (err) {
      console.error('[VarzeaPro:avatar]', err);
      status.textContent = translateError(err);
      reset();
    } finally {
      button.disabled = false;
    }
  });

  const el = h('div', { class: 'avatar-upload' }, img, h('div', { class: 'stack' }, button, status), input);
  return { el, reset };
}
