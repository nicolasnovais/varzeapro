// Fotos do local: fachada obrigatória e até 8 no total. Usa o mesmo preparo do avatar (quadrado, WebP).
import { h } from './dom.js';
import { confirmDialog } from './modal.js';
import { uploadVenuePhoto, removeVenuePhoto } from '../core/api.js';
import { checkRawFile } from '../lib/image.js';
import { PHOTO_LIMITS } from '../lib/venue.js';
import { translateError } from '../core/errors.js';

export function createVenuePhotos({ venueId, photos = [], locked = false, onChange }) {
  let list = [...photos];
  const grid = h('ul', { class: 'photo-grid' });
  const status = h('small', { class: 'field-hint', 'aria-live': 'polite' });
  const input = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1' });
  const facadeButton = h('button', { class: 'btn btn--secondary btn--sm', type: 'button' }, 'Enviar fachada');
  const otherButton = h('button', { class: 'btn btn--secondary btn--sm', type: 'button' }, 'Enviar foto');
  let pendingKind = 'other';

  const render = () => {
    grid.replaceChildren(...list.map((photo) => h('li', { class: 'photo-grid__item' },
      h('img', { src: photo.url, alt: photo.kind === 'facade' ? 'Fachada do local' : 'Foto do local', loading: 'lazy' }),
      h('span', { class: `badge${photo.kind === 'facade' ? ' badge--gold' : ''}` }, photo.kind === 'facade' ? 'Fachada' : 'Foto'),
      (locked && photo.kind === 'facade') || (locked && list.length <= PHOTO_LIMITS.min) ? null
        : h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => remove(photo) }, 'Remover'))));
    facadeButton.hidden = locked;
    otherButton.hidden = list.length >= PHOTO_LIMITS.max;
    facadeButton.disabled = list.length >= PHOTO_LIMITS.max;
    otherButton.disabled = list.length >= PHOTO_LIMITS.max;
  };

  const busy = (on) => {
    facadeButton.disabled = on || list.length >= PHOTO_LIMITS.max;
    otherButton.disabled = on || list.length >= PHOTO_LIMITS.max;
  };

  async function remove(photo) {
    if (!(await confirmDialog({ title: 'Remover foto', message: 'A foto sai do local.', confirmLabel: 'Remover', danger: true }))) return;
    busy(true);
    try {
      await removeVenuePhoto(photo);
      list = list.filter((p) => p.id !== photo.id);
      status.textContent = 'Foto removida.';
      render();
      onChange?.(list);
    } catch (err) {
      status.textContent = translateError(err);
    } finally {
      busy(false);
    }
  }

  const pick = (kind) => { pendingKind = kind; input.click(); };
  facadeButton.addEventListener('click', () => pick('facade'));
  otherButton.addEventListener('click', () => pick('other'));
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = checkRawFile(file);
    if (problem) {
      status.textContent = problem;
      return;
    }
    busy(true);
    status.textContent = 'Enviando...';
    try {
      const saved = await uploadVenuePhoto(venueId, file, pendingKind);
      list = [...list, { id: saved.id, url: saved.url, kind: pendingKind, position: list.length }];
      status.textContent = 'Foto enviada.';
      render();
      onChange?.(list);
    } catch (err) {
      console.error('[VarzeaPro:venue-photo]', err);
      status.textContent = translateError(err);
    } finally {
      busy(false);
    }
  });

  render();
  return {
    el: h('div', { class: 'stack venue-photos' },
      h('p', { class: 'field-hint' }, 'De 2 a 8 fotos. Uma precisa mostrar a fachada com o nome do local.'),
      grid,
      h('div', { class: 'venue-photos__actions' }, facadeButton, otherButton),
      status, input),
  };
}
