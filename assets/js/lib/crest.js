// Escudo gerado: escudo na cor principal, faixa na secundária e sigla com o melhor contraste.
import { DEFAULT_COLORS } from './team.js';

export const DARK_INK = '#0B0F1A';
export const LIGHT_INK = '#FFFFFF';
export const CREST_SHIELD_PATH = 'M50 4 L92 16 V50 C92 75 73 91 50 98 C27 91 8 75 8 50 V16 Z';
export const CREST_STRIPE_PATH = 'M8 26 H92 V38 H8 Z';

const COLOR_RE = /^#[0-9A-F]{6}$/i;

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

export function inkFor(background) {
  return contrastRatio(background, DARK_INK) >= contrastRatio(background, LIGHT_INK) ? DARK_INK : LIGHT_INK;
}

export function crestModel(team) {
  const color = (value, fallback) => (COLOR_RE.test(value ?? '') ? value.toUpperCase() : fallback);
  const primary = color(team?.color_primary, DEFAULT_COLORS.primary);
  const secondary = color(team?.color_secondary, DEFAULT_COLORS.secondary);
  const tag = /^[A-Z]{3}$/.test(team?.tag ?? '') ? team.tag : 'VP';
  return { primary, secondary, ink: inkFor(primary), tag };
}
