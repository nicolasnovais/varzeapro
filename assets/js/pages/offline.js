// Página servida pelo service worker sem rede. Sem dependências, para funcionar só com o cache.
document.querySelector('#retry').addEventListener('click', () => window.location.reload());
