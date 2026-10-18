// Service worker do VarzeaPro (módulo). As regras de rota ficam em lib/sw-routes.js, testadas com node --test.
import { SHELL_CACHE, RUNTIME_CACHE, OFFLINE_URL, PRECACHE, classifyRequest } from '/assets/js/lib/sw-routes.js';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, RUNTIME_CACHE]);
    for (const key of await caches.keys()) {
      if (key.startsWith('vp-') && !keep.has(key)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

// A página pede para ativar a versão nova (toast "Atualização disponível").
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

const cacheable = (response) => response && response.ok && response.type === 'basic';

async function remember(request, response) {
  const cache = await caches.open(RUNTIME_CACHE);
  await cache.put(request, response);
}

async function networkFirst(event, fallbackUrl) {
  const { request } = event;
  try {
    const response = await fetch(request);
    if (cacheable(response)) event.waitUntil(remember(request, response.clone()));
    return response;
  } catch (err) {
    // Páginas são HTML estático (os dados vêm por JS), então ignorar a query na navegação é seguro.
    const cached = await caches.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (cached) return cached;
    if (fallbackUrl) {
      const offline = await caches.match(fallbackUrl);
      if (offline) return offline;
    }
    throw err;
  }
}

async function staleWhileRevalidate(event) {
  const { request } = event;
  const cached = await caches.match(request);
  const network = fetch(request).then((response) => {
    if (cacheable(response)) event.waitUntil(remember(request, response.clone()));
    return response;
  });
  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }
  return network;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const kind = classifyRequest({
    url: request.url, method: request.method, mode: request.mode, origin: self.location.origin,
  });
  if (kind === 'bypass') return; // Supabase, ViaCEP, tiles, jsDelivr, POST...: direto à rede.
  if (kind === 'navigate') event.respondWith(networkFirst(event, OFFLINE_URL));
  else if (kind === 'static-net') event.respondWith(networkFirst(event, null));
  else event.respondWith(staleWhileRevalidate(event));
});
