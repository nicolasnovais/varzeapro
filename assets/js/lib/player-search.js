// Regras da busca de jogador enquanto digita. O banco aplica o mínimo de 2 letras em public.search_players (0011).
export const SEARCH_DEBOUNCE_MS = 200;

export function normalizeQuery(raw = '') {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function shouldSearch(raw) {
  return normalizeQuery(raw).length >= 2;
}
