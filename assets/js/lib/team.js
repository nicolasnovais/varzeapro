// Regras de time compartilhadas entre telas e testes. O banco repete as críticas.

export const MODALITIES = {
  campo: { label: 'Campo', min: 11, max: 30 },
  society: { label: 'Society', min: 7, max: 20 },
  futsal: { label: 'Futsal', min: 5, max: 15 },
};

export const ROLE_LABELS = { captain: 'Capitão', vice: 'Vice-capitão', player: 'Jogador' };

export const DEFAULT_COLORS = { primary: '#00FF87', secondary: '#0B0F1A' };

export function rosterMax(modality) {
  return Object.hasOwn(MODALITIES, modality ?? '') ? MODALITIES[modality].max : 0;
}

// Mesma regra de public.slugify no banco. Mantenha as duas iguais.
export function slugify(name) {
  const base = String(name ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base.slice(0, 40).replace(/-+$/, '');
}

export function normalizeTag(raw) {
  return String(raw ?? '').trim().toUpperCase();
}

export function normalizeColor(raw) {
  return String(raw ?? '').trim().toUpperCase();
}
