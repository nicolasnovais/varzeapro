// Regras do service worker, num módulo puro para os testes usarem a mesma lógica do sw.js.
// Suba SHELL_VERSION sempre que PRECACHE ou a lógica do sw.js mudar.
export const SHELL_VERSION = '2026-10-18.1';
export const SHELL_CACHE = `vp-shell-${SHELL_VERSION}`;
export const RUNTIME_CACHE = `vp-runtime-${SHELL_VERSION}`;
export const OFFLINE_URL = '/offline.html';

export const PRECACHE = [
  OFFLINE_URL,
  '/assets/js/pages/offline.js',
  '/manifest.webmanifest',
  '/assets/css/tokens.css',
  '/assets/css/base.css',
  '/assets/css/components.css',
  '/assets/css/hud.css',
  '/assets/css/shell.css',
  '/assets/css/states.css',
  '/assets/css/card.css',
  '/assets/fonts/chakra-petch-500.woff2',
  '/assets/fonts/chakra-petch-600.woff2',
  '/assets/fonts/chakra-petch-700.woff2',
  '/assets/fonts/inter-latin.woff2',
  '/assets/fonts/jetbrains-mono-latin.woff2',
  '/assets/fonts/permanent-marker-latin.woff2',
  '/assets/img/favicon.svg',
  '/assets/img/avatar-placeholder.svg',
  '/assets/img/icons/icon-192.png',
];

const SWR_PREFIXES = ['/assets/fonts/', '/assets/img/', '/assets/vendor/'];

export function classifyRequest({ url, method = 'GET', mode = 'no-cors', origin }) {
  if (method !== 'GET') return 'bypass';
  const parsed = new URL(url);
  if (parsed.origin !== origin) return 'bypass';
  if (mode === 'navigate') return 'navigate';
  const path = parsed.pathname;
  if (path === '/manifest.webmanifest' || SWR_PREFIXES.some((p) => path.startsWith(p))) return 'static-swr';
  if (path.startsWith('/assets/')) return 'static-net';
  return 'bypass';
}
