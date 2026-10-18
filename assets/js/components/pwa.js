import { h } from './dom.js';
import { icon } from './icons.js';
import { openSheet } from './sheet.js';
import { showToast } from './toast.js';
import { isIosDevice, isStandaloneDisplay, installMode } from '../lib/install.js';

const INSTALLED_KEY = 'vp.installed';
let deferredPrompt = null;
let refreshing = false;

function readFlag() {
  try { return localStorage.getItem(INSTALLED_KEY) === '1'; } catch { return false; }
}
function writeFlag() {
  try { localStorage.setItem(INSTALLED_KEY, '1'); } catch { /* sem armazenamento: só não lembra */ }
}

export function isStandalone() {
  return isStandaloneDisplay({
    displayModeStandalone: window.matchMedia?.('(display-mode: standalone)').matches ?? false,
    navigatorStandalone: navigator.standalone === true,
  });
}

// Rodando instalado agora, ou já instalado neste aparelho antes.
export function isInstalled() {
  return isStandalone() || readFlag();
}

export function currentInstallMode() {
  return installMode({
    standalone: isStandalone(),
    hasPrompt: Boolean(deferredPrompt),
    ios: isIosDevice(navigator.userAgent, navigator.maxTouchPoints),
  });
}

function instructions(mode) {
  const steps = mode === 'ios'
    ? [['share', 'Toque em Compartilhar, na barra do Safari.'],
      ['plus', 'Escolha "Adicionar à Tela de Início".'],
      ['install', 'Toque em "Adicionar". O ícone VarzeaPro aparece na tela inicial.']]
    : [['install', 'Abra o menu do navegador (⋮ ou ⋯).'],
      ['plus', 'Escolha "Instalar app" ou "Adicionar à tela inicial".'],
      ['card', 'Confirme. O ícone VarzeaPro aparece na tela inicial.']];
  return h('ol', { class: 'install-steps' },
    steps.map(([name, text]) => h('li', {}, h('span', { class: 'install-steps__icon' }, icon(name)), h('span', {}, text))));
}

export async function startInstall(opener = null) {
  const mode = currentInstallMode();
  if (mode === 'installed') {
    showToast('O app já está instalado neste aparelho.', 'info');
    return;
  }
  if (mode === 'prompt') {
    const prompt = deferredPrompt;
    deferredPrompt = null;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') {
      writeFlag();
      showToast('App instalado! Procure o ícone VarzeaPro na tela inicial.', 'achievement', 6000);
    }
    return;
  }
  openSheet({ title: 'Instalar o app', opener, content: instructions(mode) });
}

function listenUpdates(registration) {
  const offer = (worker) => showToast('Atualização disponível.', 'info', 0, {
    label: 'Recarregar',
    onClick: () => {
      refreshing = true;
      worker.postMessage({ type: 'SKIP_WAITING' });
    },
  });
  // Só oferece se já havia uma versão controlando a página (não na primeira instalação).
  if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
    });
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) window.location.reload();
  });
}

export function initPwa() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    writeFlag();
  });
  if (isStandalone()) writeFlag();

  const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (!('serviceWorker' in navigator) || isLocal) return;
  navigator.serviceWorker.register('/sw.js', { type: 'module', scope: '/' })
    .then(listenUpdates)
    .catch((err) => console.warn('[VarzeaPro:sw] sem service worker', err));
}
