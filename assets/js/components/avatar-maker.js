// Editor do avatar gerado: galeria de prontos, ajustes, prévia ao vivo e exportação para upload.
import { h } from './dom.js';
import { renderSvg, uniqueId } from './svg.js';
import {
  AVATAR_OPTIONS, AVATAR_PRESETS, NUMBER_TEXT, NUMBER_FONT,
  avatarTree, normalizeAvatarConfig, normalizeShirtNumber, randomAvatarConfig,
} from '../lib/avatar.js';
import { AVATAR_MAX, canvasToUpload } from '../lib/image.js';
import { translateError } from '../core/errors.js';

const avatarEl = (config, options = {}) => renderSvg(avatarTree(config, { idPrefix: uniqueId('av'), ...options }));

// Um SVG usado como imagem não carrega fontes externas, então o número é escrito pelo canvas, já com o Oswald.
async function drawNumber(ctx, config, scale) {
  const font = `700 ${NUMBER_TEXT.size * scale}px ${NUMBER_FONT}`;
  try {
    await document.fonts.load(font);
  } catch {
    // Sem a fonte, o canvas usa a reserva da lista.
  }
  const text = String(config.number);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#000000';
  ctx.fillText(text, (NUMBER_TEXT.x + 1) * scale, (NUMBER_TEXT.y + 1) * scale);
  ctx.globalAlpha = 1;
  ctx.fillStyle = config.trim;
  ctx.fillText(text, NUMBER_TEXT.x * scale, NUMBER_TEXT.y * scale);
}

export async function renderAvatarBlob(config, size = AVATAR_MAX) {
  const c = normalizeAvatarConfig(config);
  const svg = avatarEl(c, { withNumber: false });
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, size, size);
    if (c.number) await drawNumber(ctx, c, size / 120);
    return await canvasToUpload(canvas, 0.9);
  } catch (err) {
    if (err?.message === 'VP_IMAGE_TOO_BIG') throw err;
    console.error('[VarzeaPro:avatar-render]', err);
    throw new Error('VP_AVATAR_RENDER');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function openAvatarMaker({ config, shirtNumber, teamColors, onSave }) {
  const initial = normalizeAvatarConfig(config ?? AVATAR_PRESETS[0]);
  const startNumber = normalizeShirtNumber(shirtNumber) ?? initial.number;
  let current = initial;

  const preview = h('div', { class: 'avatar-maker__preview' });
  const numberInput = h('input', {
    id: 'f-avatar-number', type: 'number', inputmode: 'numeric', min: '1', max: '99', value: startNumber ?? '',
  });
  const status = h('small', { class: 'field-hint', 'aria-live': 'polite' });
  const refreshers = [];

  // O número sempre vem do campo, então presets e "Aleatório" não apagam o que o jogador digitou.
  const apply = (next) => {
    current = normalizeAvatarConfig({ ...next, number: normalizeShirtNumber(numberInput.value) });
    preview.replaceChildren(avatarEl(current));
    refreshers.forEach((refresh) => refresh());
  };

  function optionGroup(key, title, kind) {
    const labelId = uniqueId('avatar-opt');
    const buttons = AVATAR_OPTIONS[key].map((option) => {
      const button = h('button', {
        type: 'button',
        class: kind === 'swatch' ? 'swatch swatch--sm' : 'chip',
        'aria-label': kind === 'swatch' ? option.label : null,
        'aria-pressed': 'false',
        onclick: () => apply({ ...current, [key]: option.value }),
      }, kind === 'chip' ? option.label : null);
      if (kind === 'swatch') button.style.setProperty('--swatch', option.value);
      return button;
    });
    refreshers.push(() => buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(AVATAR_OPTIONS[key][i].value === current[key]));
    }));
    return h('div', { class: 'field' },
      h('span', { class: 'field-label', id: labelId }, title),
      h('div', { class: kind === 'swatch' ? 'swatches' : 'chips', role: 'group', 'aria-labelledby': labelId }, buttons));
  }

  const gallery = h('div', { class: 'avatar-maker__gallery', role: 'group', 'aria-label': 'Avatares prontos' },
    AVATAR_PRESETS.map((preset, i) => h('button', {
      type: 'button', class: 'avatar-maker__preset', 'aria-label': `Avatar pronto ${i + 1}`, onclick: () => apply(preset),
    }, avatarEl(preset, { withNumber: false }))));

  numberInput.addEventListener('input', () => apply(current));

  const randomButton = h('button', {
    type: 'button', class: 'btn btn--secondary btn--sm', onclick: () => apply(randomAvatarConfig()),
  }, 'Aleatório');
  const teamButton = teamColors
    ? h('button', {
      type: 'button', class: 'btn btn--secondary btn--sm',
      onclick: () => apply({ ...current, shirt: teamColors.primary, trim: teamColors.secondary }),
    }, 'Usar cores do meu time')
    : null;

  const save = h('button', { type: 'button', class: 'btn btn--primary' }, 'Salvar avatar');
  const dialog = h('dialog', { class: 'dialog dialog--wide', 'aria-labelledby': 'avatar-maker-title' },
    h('div', { class: 'stack' },
      h('h2', { class: 'dialog__title', id: 'avatar-maker-title' }, 'Criar avatar'),
      h('div', { class: 'avatar-maker__layout' },
        preview,
        h('div', { class: 'stack' },
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Escolha um pronto'), gallery),
          optionGroup('skin', 'Pele', 'swatch'),
          optionGroup('hair', 'Cabelo', 'chip'),
          optionGroup('hairColor', 'Cor do cabelo', 'swatch'),
          optionGroup('beard', 'Barba', 'chip'),
          optionGroup('shirt', 'Camisa', 'swatch'),
          optionGroup('trim', 'Detalhe da camisa', 'swatch'),
          h('div', { class: 'field' },
            h('label', { for: 'f-avatar-number' }, 'Número da camisa'),
            numberInput,
            h('small', { class: 'field-hint' }, 'De 1 a 99. Vazio deixa a camisa lisa.')),
          h('div', { class: 'avatar-maker__tools' }, randomButton, teamButton))),
      status,
      h('div', { class: 'dialog__actions' },
        h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => dialog.close() }, 'Cancelar'),
        save)));

  save.addEventListener('click', async () => {
    save.disabled = true;
    status.textContent = 'Gerando o avatar...';
    try {
      const blob = await renderAvatarBlob(current);
      status.textContent = 'Enviando...';
      await onSave(blob, current);
      dialog.close();
    } catch (err) {
      console.error('[VarzeaPro:avatar-maker]', err);
      status.textContent = translateError(err);
    } finally {
      save.disabled = false;
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  apply(current);
  dialog.showModal();
}
