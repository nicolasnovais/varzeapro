// Seletor de cor do time: bolinhas da paleta, "Outra cor" (seletor nativo escondido) e um campo escondido
// com o valor que o formulário lê. As cores entram por propriedade CSS, que a CSP permite.
import { h } from './dom.js';
import { TEAM_PALETTE, normalizeColor } from '../lib/team.js';

export function createColorPicker({ name, label, value }) {
  const labelId = `${name}-label`;
  const hidden = h('input', { type: 'hidden', name });
  const native = h('input', { type: 'color', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });

  const swatches = TEAM_PALETTE.map((color) => {
    const button = h('button', {
      type: 'button', class: 'swatch', 'aria-label': color.label, 'aria-pressed': 'false', dataset: { color: color.value },
    });
    button.style.setProperty('--swatch', color.value);
    button.addEventListener('click', () => set(color.value));
    return button;
  });
  const other = h('button', { type: 'button', class: 'swatch swatch--other', 'aria-label': 'Outra cor', 'aria-pressed': 'false' });
  other.addEventListener('click', () => {
    native.value = hidden.value.toLowerCase();
    try {
      native.showPicker();
    } catch {
      native.click();
    }
  });
  native.addEventListener('input', () => set(native.value));

  function set(color) {
    const next = normalizeColor(color);
    hidden.value = next;
    let inPalette = false;
    for (const button of swatches) {
      const on = button.dataset.color === next;
      button.setAttribute('aria-pressed', String(on));
      inPalette ||= on;
    }
    other.setAttribute('aria-pressed', String(!inPalette));
    if (inPalette) other.style.removeProperty('--swatch');
    else other.style.setProperty('--swatch', next);
    hidden.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const el = h('div', { class: 'field' },
    h('span', { class: 'field-label', id: labelId }, label, h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')),
    h('div', { class: 'swatches', role: 'group', 'aria-labelledby': labelId }, swatches, other),
    hidden, native,
    h('small', { class: 'field-error', 'data-error-for': name }));
  set(value);
  return { el, set };
}
