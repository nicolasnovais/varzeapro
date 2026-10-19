import { h } from './dom.js';
import { getLatestRelease, ackRelease } from '../core/api.js';
import { translateError } from '../core/errors.js';
import { pendingRelease, formatReleaseDate } from '../lib/releases.js';

// Pop-up de novidades: abre quando há versão não vista; só "Ciente" fecha.
// Depois do Ciente o banco cria o aviso no sino, e o sino recarrega a contagem.
export async function maybeShowRelease(profile) {
  let release;
  try {
    release = pendingRelease(await getLatestRelease(), profile.last_seen_release ?? null);
  } catch (err) {
    console.error('[VarzeaPro:release]', err);
    return;
  }
  if (!release) return;

  const error = h('p', { class: 'field-error', role: 'alert' });
  const ok = h('button', { class: 'btn btn--primary btn--block', type: 'button' }, 'Ciente');
  const dialog = h('dialog', { class: 'dialog release-dialog', 'aria-labelledby': 'release-title' },
    h('div', { class: 'stack' },
      h('p', { class: 'mono release-dialog__kicker' }, `NOVIDADES · ${formatReleaseDate(release.published_at)}`),
      h('h2', { class: 'dialog__title', id: 'release-title' }, release.title),
      h('ul', { class: 'release-dialog__list' }, (release.items ?? []).map((item) => h('li', {}, item))),
      error,
      ok));
  let acked = false;
  // Esc não fecha: a pessoa precisa marcar "Ciente". O clique no fundo também não fecha (showModal não fecha sozinho).
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  // O close watcher do Chrome pode fechar com Esc/voltar do Android mesmo com cancel bloqueado: reabre.
  dialog.addEventListener('close', () => { if (!acked && dialog.isConnected) dialog.showModal(); });
  ok.addEventListener('click', async () => {
    ok.disabled = true;
    error.textContent = '';
    try {
      await ackRelease(release.version);
      profile.last_seen_release = release.version;
      acked = true;
      dialog.close();
      dialog.remove();
      window.dispatchEvent(new CustomEvent('vp:notifications-changed'));
    } catch (err) {
      console.error('[VarzeaPro:release-ack]', err);
      error.textContent = translateError(err);
      ok.disabled = false;
      ok.focus();
    }
  });
  document.body.append(dialog);
  dialog.showModal();
  ok.focus();
}
