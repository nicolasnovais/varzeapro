// Detecção de instalação (PWA), pura para os testes. Quem chama passa os dados do navegador.
export function isIosDevice(userAgent = '', maxTouchPoints = 0) {
  // iPad no iPadOS 13+ se apresenta como Mac; o toque denuncia.
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

export function isStandaloneDisplay({ displayModeStandalone = false, navigatorStandalone = false } = {}) {
  return Boolean(displayModeStandalone || navigatorStandalone);
}

export function installMode({ standalone, hasPrompt, ios }) {
  if (standalone) return 'installed';
  if (hasPrompt) return 'prompt';
  if (ios) return 'ios';
  return 'manual';
}
