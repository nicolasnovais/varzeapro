// Utilidades de URL, sem dependência de DOM.

const BASE = 'https://varzeapro.local';

// Aceita só caminhos internos, para evitar redirecionamento aberto após o login.
export function safeNextPath(raw, fallback = '/app/painel.html') {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return fallback;
  }
  try {
    const url = new URL(raw, BASE);
    if (url.origin !== BASE) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

// Lê o username de /jogador/{username} (Vercel) ou de ?u={username} (local).
export function usernameFromLocation(pathname, search) {
  const match = pathname.match(/^\/jogador\/([^/]+)\/?$/);
  const raw = match ? decodeURIComponent(match[1]) : new URLSearchParams(search).get('u');
  return raw ? raw.trim().toLowerCase() : null;
}
