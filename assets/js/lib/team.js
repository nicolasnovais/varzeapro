// Regras de time compartilhadas entre telas e testes. O banco repete as críticas.

export const MODALITIES = {
  campo: { label: 'Campo', min: 11, max: 30 },
  society: { label: 'Society', min: 7, max: 20 },
  futsal: { label: 'Futsal', min: 5, max: 15 },
};

export const ROLE_LABELS = { captain: 'Capitão', vice: 'Vice-capitão', player: 'Jogador' };

export const DEFAULT_COLORS = { primary: '#00FF87', secondary: '#0B0F1A' };

// Cores oferecidas no seletor do time e na camisa do avatar. A ordem é a da tela.
export const TEAM_PALETTE = [
  { value: '#00FF87', label: 'Verde neon' },
  { value: '#0F8A3C', label: 'Verde bandeira' },
  { value: '#0B0F1A', label: 'Azul noite' },
  { value: '#0D2A6B', label: 'Azul marinho' },
  { value: '#2F7FE0', label: 'Azul royal' },
  { value: '#4DA3FF', label: 'Azul celeste' },
  { value: '#7A3FD1', label: 'Roxo' },
  { value: '#E8344F', label: 'Vermelho' },
  { value: '#B3122E', label: 'Carmim' },
  { value: '#7A1F2B', label: 'Grená' },
  { value: '#FF7A1A', label: 'Laranja' },
  { value: '#F5C542', label: 'Amarelo ouro' },
  { value: '#FFFFFF', label: 'Branco' },
  { value: '#6B6F7A', label: 'Cinza' },
  { value: '#111111', label: 'Preto' },
];

export const TEAM_COLOR_PAIRS = [
  { primary: '#0B0F1A', secondary: '#00FF87', label: 'Azul noite e verde neon' },
  { primary: '#E8344F', secondary: '#FFFFFF', label: 'Vermelho e branco' },
  { primary: '#0F8A3C', secondary: '#F5C542', label: 'Verde e amarelo ouro' },
  { primary: '#0D2A6B', secondary: '#FFFFFF', label: 'Azul marinho e branco' },
  { primary: '#111111', secondary: '#FFFFFF', label: 'Preto e branco' },
  { primary: '#7A1F2B', secondary: '#F5C542', label: 'Grená e amarelo ouro' },
  { primary: '#2F7FE0', secondary: '#FFFFFF', label: 'Azul royal e branco' },
  { primary: '#FF7A1A', secondary: '#0B0F1A', label: 'Laranja e azul noite' },
];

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
