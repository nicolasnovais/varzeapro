import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding, requireAnyRole } from '../core/guard.js';
import { getRegions, getVenuesByStatus, reviewVenue, setVenueStatus, venuesNear } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { confirmDialog, promptDialog } from '../components/modal.js';
import { showToast, notifyError } from '../components/toast.js';
import { googleMapsUrl, formatCep, formatPhone } from '../lib/venue.js';
import { venueHref, venueManageHref } from '../lib/url.js';
import { isGod } from '../lib/god.js';

boot();
const shell = mountAppShell();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const roles = await requireAnyRole(['master', 'moderator']);
shell.setUser({ profile, roles });

const god = isGod(roles, profile);
const regions = await getRegions();
const modRegions = new Set(roles.filter((r) => r.role === 'moderator' && r.region_id != null).map((r) => r.region_id));
const canModerateAll = roles.some((r) => r.role === 'master' || (r.role === 'moderator' && r.region_id == null));
const canModerate = (v) => canModerateAll || modRegions.has(v.region_id);
const regionName = (id) => regions.find((r) => r.id === id)?.name ?? '';
const lists = {
  pending: document.querySelector('#pending-list'),
  approved: document.querySelector('#approved-list'),
  suspended: document.querySelector('#suspended-list'),
};

async function act(action, success) {
  try {
    await action();
    showToast(success, 'success');
    await loadAll();
  } catch (err) {
    notifyError(err, 'venue-moderation');
  }
}

const godLink = (v) => (god ? h('a', { class: 'is-god', href: venueManageHref(v.id) }, 'Gerenciar (Modo Deus)') : null);

function address(v) {
  return [v.street, v.number, v.complement, v.neighborhood, `${v.city ?? ''}/${v.state ?? ''}`, formatCep(v.cep)].filter(Boolean).join(', ');
}

function pendingCard(v) {
  const near = h('p', { class: 'field-hint' }, 'Procurando locais próximos...');
  venuesNear(v.lat, v.lng, v.id)
    .then((rows) => {
      near.textContent = rows.length
        ? `Possíveis duplicatas: ${rows.map((n) => `${n.name} (${n.status === 'approved' ? 'aprovado' : 'em análise'}, ~${n.meters} m)`).join('; ')}`
        : 'Nenhum outro local a menos de 100 m.';
      near.classList.toggle('moderation-alert', rows.length > 0);
    })
    .catch(() => { near.textContent = 'Não deu para checar duplicatas.'; });
  return h('li', { class: 'moderation-card' },
    (v.photos ?? []).length ? h('div', { class: 'moderation-card__photos' }, (v.photos ?? []).map((p) => h('figure', {},
      h('img', { src: p.url, alt: p.kind === 'facade' ? 'Fachada' : 'Foto', loading: 'lazy' }),
      h('figcaption', {}, p.kind === 'facade' ? 'Fachada' : 'Foto'))))
      : h('p', { class: 'muted' }, 'Sem fotos.'),
    h('strong', {}, v.name),
    h('span', { class: 'muted' }, `${regionName(v.region_id)} · por @${v.owner?.username ?? '?'}`),
    h('span', {}, address(v)),
    h('span', {}, v.phone ? formatPhone(v.phone) : 'Sem telefone'),
    h('a', { href: venueHref(v.slug) }, 'Ver página do local'),
    godLink(v),
    h('a', { href: googleMapsUrl(v.lat, v.lng), target: '_blank', rel: 'noopener' }, 'Conferir no Google Maps'),
    near,
    h('div', { class: 'moderation-card__actions' },
      h('button', {
        class: 'btn btn--primary btn--sm', type: 'button',
        onclick: async () => {
          if (await confirmDialog({ title: 'Aprovar local', message: `${v.name} vai aparecer na busca.`, confirmLabel: 'Aprovar' })) {
            await act(() => reviewVenue(v.id, true, null), 'Local aprovado.');
          }
        },
      }, 'Aprovar'),
      h('button', {
        class: 'btn btn--ghost btn--sm', type: 'button',
        onclick: async () => {
          const note = await promptDialog({ title: 'Recusar local', label: 'O que o dono precisa ajustar?', confirmLabel: 'Recusar', required: true, danger: true });
          if (note) await act(() => reviewVenue(v.id, false, note), 'Local recusado.');
        },
      }, 'Recusar')));
}

function approvedCard(v) {
  return h('li', { class: 'moderation-row' },
    h('a', { href: venueHref(v.slug) }, v.name), h('span', { class: 'muted' }, regionName(v.region_id)),
    godLink(v),
    h('button', {
      class: 'btn btn--ghost btn--sm', type: 'button',
      onclick: async () => {
        const note = await promptDialog({ title: 'Suspender local', label: 'Motivo da suspensão', confirmLabel: 'Suspender', required: true, danger: true });
        if (note) await act(() => setVenueStatus(v.id, 'suspended', note), 'Local suspenso.');
      },
    }, 'Suspender'));
}

function suspendedCard(v) {
  return h('li', { class: 'moderation-row' },
    h('strong', {}, v.name), h('span', { class: 'muted' }, v.review_note ?? ''),
    godLink(v),
    h('button', {
      class: 'btn btn--secondary btn--sm', type: 'button',
      onclick: async () => {
        if (await confirmDialog({ title: 'Reativar local', message: `${v.name} volta à busca.`, confirmLabel: 'Reativar' })) {
          await act(() => setVenueStatus(v.id, 'approved', null), 'Local reativado.');
        }
      },
    }, 'Reativar'));
}

async function loadAll() {
  const [pending, approved, suspended] = await Promise.all(['pending', 'approved', 'suspended'].map(getVenuesByStatus));
  const fill = (el, rows, card, empty) => el.replaceChildren(...(rows.length ? rows.map(card) : [h('li', { class: 'muted' }, empty)]));
  fill(lists.pending, pending.filter(canModerate), pendingCard, 'Nenhum local aguardando.');
  fill(lists.approved, approved.filter(canModerate), approvedCard, 'Nenhum local aprovado.');
  fill(lists.suspended, suspended.filter(canModerate), suspendedCard, 'Nenhum local suspenso.');
}

loadAll().catch((err) => notifyError(err, 'venue-moderation'));
