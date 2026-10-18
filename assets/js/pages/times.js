import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getRegions, getMyMembership, listTeams, requestJoin, cancelRequest } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { renderTeamCard } from '../components/team-card.js';
import { confirmDialog } from '../components/modal.js';
import { showToast, notifyError } from '../components/toast.js';
import { MODALITIES } from '../lib/team.js';
import { teamHref } from '../lib/url.js';

boot();
const shell = mountAppShell();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions, membership] = await Promise.all([getMyRoles(), getRegions(), getMyMembership()]);
shell.setUser({ profile, roles, membership });

const PAGE_SIZE = 30;
const form = document.querySelector('#filters');
const list = document.querySelector('#team-list');
const moreButton = document.querySelector('#more-btn');
const field = (name) => form.elements.namedItem(name);
let offset = 0;

if (new URLSearchParams(window.location.search).get('dissolvido') === '1') {
  showToast('Time dissolvido.', 'success');
  history.replaceState(null, '', '/app/times.html');
}

if (membership?.role === 'captain') {
  document.querySelector('#create-link').hidden = true;
  const hint = document.querySelector('#captain-hint');
  hint.hidden = false;
  hint.append('Você é capitão do ', h('a', { href: teamHref(membership.team.slug) }, membership.team.name), '.');
}

field('region').append(
  h('option', { value: '' }, 'Todas as cidades'),
  ...regions.map((r) => h('option', { value: r.id }, `${r.name}/${r.state}`)));
field('modality').append(
  h('option', { value: '' }, 'Todas'),
  ...Object.entries(MODALITIES).map(([value, m]) => h('option', { value }, m.label)));

const regionName = (id) => {
  const region = regions.find((r) => r.id === id);
  return region ? `${region.name}/${region.state}` : '';
};

function card(team) {
  const el = renderTeamCard(team, {
    regionName: regionName(team.region_id),
    onRequest: async () => {
      const message = membership
        ? `Se o ${team.name} aprovar, você sai do ${membership.team.name}.`
        : `O capitão do ${team.name} vai receber seu pedido.`;
      if (!(await confirmDialog({ title: 'Pedir para entrar', message, confirmLabel: 'Enviar pedido' }))) return;
      try {
        const requestId = await requestJoin(team.id);
        showToast('Pedido enviado!', 'success');
        el.replaceWith(card({ ...team, my_request_id: requestId }));
      } catch (err) {
        notifyError(err, 'request-join');
      }
    },
    onCancel: async () => {
      try {
        await cancelRequest(team.my_request_id);
        showToast('Pedido cancelado.', 'success');
        el.replaceWith(card({ ...team, my_request_id: null }));
      } catch (err) {
        notifyError(err, 'cancel-request');
      }
    },
  });
  return el;
}

async function load({ reset = false } = {}) {
  if (reset) {
    offset = 0;
    list.replaceChildren();
  }
  const teams = await listTeams({
    regionId: Number(field('region').value) || null,
    modality: field('modality').value || null,
    search: field('search').value.trim(),
    limit: PAGE_SIZE,
    offset,
  });
  list.append(...teams.map(card));
  if (reset && teams.length === 0) list.append(h('li', { class: 'muted' }, 'Nenhum time encontrado. Que tal criar o seu?'));
  offset += teams.length;
  moreButton.hidden = teams.length < PAGE_SIZE;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  load({ reset: true }).catch((err) => notifyError(err, 'teams-filter'));
});
moreButton.addEventListener('click', () => load().catch((err) => notifyError(err, 'teams-more')));
await load({ reset: true });
