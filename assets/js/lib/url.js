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

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const INVITE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$/;

function fromPathOrQuery(pathname, search, prefix, param) {
  const match = pathname.match(new RegExp(`^/${prefix}/([^/]+)/?$`));
  try {
    return match ? decodeURIComponent(match[1]) : new URLSearchParams(search).get(param);
  } catch {
    return null;
  }
}

// Lê o slug de /time/{slug} (Vercel) ou de ?t={slug} (local).
export function teamSlugFromLocation(pathname, search) {
  const slug = (fromPathOrQuery(pathname, search, 'time', 't') ?? '').trim().toLowerCase();
  return SLUG_RE.test(slug) ? slug : null;
}

// Lê o código de /convite/{codigo} (Vercel) ou de ?c={codigo} (local).
export function inviteCodeFromLocation(pathname, search) {
  const code = (fromPathOrQuery(pathname, search, 'convite', 'c') ?? '').trim().toUpperCase();
  return INVITE_RE.test(code) ? code : null;
}

export function teamHref(slug) {
  return `/app/time.html?t=${encodeURIComponent(slug)}`;
}

export function teamShareUrl(origin, slug) {
  return `${origin}/time/${encodeURIComponent(slug)}`;
}

export function inviteUrl(origin, code) {
  return `${origin}/convite/${code}`;
}

// Lê o slug de /quadra/{slug} (Vercel) ou de ?q={slug} (local).
export function venueSlugFromLocation(pathname, search) {
  const slug = (fromPathOrQuery(pathname, search, 'quadra', 'q') ?? '').trim().toLowerCase();
  return SLUG_RE.test(slug) ? slug : null;
}

export function venueHref(slug) {
  return `/app/quadra.html?q=${encodeURIComponent(slug)}`;
}

export function venueManageHref(id) {
  return `/app/local.html?id=${encodeURIComponent(id)}`;
}

export function reservationHref(id) {
  return `/app/reserva.html?id=${encodeURIComponent(id)}`;
}
