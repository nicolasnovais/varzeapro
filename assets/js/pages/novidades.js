import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { mountAppShell } from '../components/app-shell.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, listReleases } from '../core/api.js';
import { skeleton, emptyState, errorState } from '../components/states.js';
import { formatReleaseDate } from '../lib/releases.js';

boot();
const shell = mountAppShell();
const root = document.querySelector('#content');
root.setAttribute('aria-busy', 'true');
root.replaceChildren(skeleton('list'));

const { profile } = await requireAuth();
await requireOnboarding(profile);
shell.setUser({ profile, roles: await getMyRoles() });

async function render() {
  root.setAttribute('aria-busy', 'true');
  try {
    const releases = await listReleases();
    root.replaceChildren(
      h('h1', {}, 'Novidades'),
      ...(releases.length
        ? releases.map((r) => h('section', { class: 'panel stack' },
          h('p', { class: 'mono release-dialog__kicker' }, `VERSÃO ${r.version} · ${formatReleaseDate(r.published_at)}`),
          h('h2', {}, r.title),
          h('ul', { class: 'release-dialog__list' }, (r.items ?? []).map((item) => h('li', {}, item)))))
        : [emptyState({ title: 'Nada por aqui', text: 'As novidades de cada versão aparecem aqui.' })]));
  } catch (err) {
    console.error('[VarzeaPro:novidades]', err);
    root.replaceChildren(errorState({ error: err, onRetry: render }));
  } finally {
    root.removeAttribute('aria-busy');
  }
}
render();
