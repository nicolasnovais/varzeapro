import { h } from './dom.js';
import { openAvatarMaker } from './avatar-maker.js';
import { checkRawFile, processAvatar } from '../lib/image.js';
import { translateError } from '../core/errors.js';

const PLACEHOLDER = '/assets/img/avatar-placeholder.svg';

// Foto enviada ou avatar gerado: os dois sobem pelo mesmo onProcessed. A página decide o que gravar depois
// (onPhotoSaved zera o avatar_config; onAvatarSaved grava o config e o número).
export function createAvatarUpload({ currentUrl, onProcessed, onPhotoSaved, getAvatarState, onAvatarSaved }) {
  let savedUrl = currentUrl || PLACEHOLDER;
  let objectUrl = null;

  const img = h('img', { class: 'avatar-upload__img', src: savedUrl, alt: 'Sua foto de perfil' });
  const input = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1' });
  const button = h('button', { class: 'btn btn--secondary', type: 'button' }, currentUrl ? 'Trocar foto' : 'Escolher foto');
  const makerButton = getAvatarState ? h('button', { class: 'btn btn--secondary', type: 'button' }, 'Criar avatar') : null;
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
      await onPhotoSaved?.();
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

  makerButton?.addEventListener('click', () => {
    openAvatarMaker({
      ...getAvatarState(),
      onSave: async (blob, config) => {
        setPreview(URL.createObjectURL(blob));
        try {
          savedUrl = await onProcessed(blob);
          await onAvatarSaved?.(config);
        } catch (err) {
          reset();
          throw err;
        }
        status.textContent = 'Avatar salvo.';
        button.textContent = 'Trocar foto';
      },
    });
  });

  const el = h('div', { class: 'avatar-upload' },
    img,
    h('div', { class: 'stack' }, h('div', { class: 'avatar-upload__actions' }, button, makerButton), status),
    input);
  return { el, reset };
}
