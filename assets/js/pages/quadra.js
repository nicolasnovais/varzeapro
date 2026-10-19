import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getMyMembership, getVenueBySlug, getCourtBusy, listTeams } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { createVenuesMap } from '../components/venue-map.js';
import { openBookingSheet } from '../components/booking-sheet.js';
import { notifyError } from '../components/toast.js';
import { MODALITIES } from '../lib/team.js';
import { formatCents, DURATIONS, DURATION_LABELS, googleMapsUrl, formatPhone, formatCep } from '../lib/venue.js';
import { freeStarts, GOD_LEAD_MINUTES, priceFor, saoPauloToday, addDays, dayChipLabel } from '../lib/schedule.js';
import { isGod } from '../lib/god.js';
import { venueSlugFromLocation, venueManageHref } from '../lib/url.js';

boot();
const shell = mountAppShell();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, membership] = await Promise.all([getMyRoles(), getMyMembership()]);
shell.setUser({ profile, roles, membership });
const god = isGod(roles, profile);
// list_teams pagina em 60: junta todas as páginas. Se falhar, o master reserva como um usuário comum.
let godTeams = null;
if (god) {
  try {
    const all = [];
    const seenFirst = new Set();
    for (let offset = 0, pages = 0; pages < 50; offset += 60, pages += 1) {
      const page = await listTeams({ limit: 60, offset });
      // Trava contra paginação que repete: para se a primeira linha da página já apareceu.
      if (page.length && seenFirst.has(page[0].id)) break;
      if (page.length) seenFirst.add(page[0].id);
      all.push(...page);
      if (page.length < 60) break;
    }
    godTeams = all.map((t) => ({ id: t.id, name: t.name }));
  } catch (err) {
    console.error('[VarzeaPro:god-teams]', err);
    godTeams = null;
  }
}
const godBook = godTeams !== null;
const isStaffBook = Boolean(membership?.team) && ['captain', 'vice'].includes(membership.role);
const canBook = godBook || isStaffBook;
const bookingHint = godBook
  ? 'Modo Deus: toque num horário e escolha o time.'
  : !membership?.team
    ? 'Entre num time para pedir reserva.'
    : canBook ? 'Toque num horário para pedir a reserva.' : 'Só o capitão ou um vice do time pede reserva.';

const root = document.querySelector('#content');
const slug = venueSlugFromLocation(window.location.pathname, window.location.search);
let venue = null;
if (slug) {
  try {
    venue = await getVenueBySlug(slug);
  } catch (err) {
    notifyError(err, 'venue-page');
  }
}

function priceTable(court) {
  const rows = DURATIONS.map((m) => court.prices?.find((p) => p.minutes === m)).filter(Boolean);
  if (!rows.length) return h('p', { class: 'muted' }, 'Sem preços cadastrados.');
  return h('table', { class: 'price-table' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Duração'), h('th', {}, 'Normal'), h('th', {}, 'Pico'))),
    h('tbody', {}, rows.map((p) => h('tr', {},
      h('td', {}, DURATION_LABELS[p.minutes]), h('td', {}, formatCents(p.price_cents)), h('td', {}, formatCents(p.peak_price_cents))))),
    h('caption', { class: 'field-hint' }, 'Valor por jogador.'));
}

function agenda(court) {
  const today = saoPauloToday();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const offered = DURATIONS.filter((m) => court.prices?.some((p) => p.minutes === m));
  let day = today;
  let minutes = offered[0];
  let seq = 0;
  const slots = h('ul', { class: 'slot-list', 'aria-live': 'polite' });
  const dayButtons = days.map((d) => h('button', {
    class: 'chip', type: 'button', 'aria-pressed': String(d === day),
    onclick: () => { day = d; refresh(); },
  }, dayChipLabel(d, today)));
  const durationSelect = h('select', { 'aria-label': 'Duração', onchange: () => { minutes = Number(durationSelect.value); refresh(); } },
    offered.map((m) => h('option', { value: m }, DURATION_LABELS[m])));

  async function refresh() {
    const mine = ++seq;
    dayButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(days[i] === day)));
    if (!minutes) {
      slots.replaceChildren(h('li', { class: 'muted' }, 'Sem durações com preço.'));
      return;
    }
    slots.replaceChildren(h('li', { class: 'muted' }, 'Carregando...'));
    try {
      const from = new Date(`${day}T00:00:00-03:00`).toISOString();
      const to = new Date(`${addDays(day, 1)}T00:00:00-03:00`).toISOString();
      const busy = await getCourtBusy(court.id, from, to);
      if (mine !== seq) return;
      const free = freeStarts({ date: day, minutes, hours: court.hours, extras: court.extras, peaks: court.peaks, busy,
        minLeadMinutes: godBook ? GOD_LEAD_MINUTES : undefined });
      slots.replaceChildren(...(free.length ? free.map((s) => {
        const price = priceFor(court.prices, minutes, s.isPeak);
        const content = [h('strong', {}, s.start), h('small', {}, formatCents(price)), s.isPeak ? h('small', {}, 'pico') : null];
        if (!canBook) return h('li', { class: `slot${s.isPeak ? ' slot--peak' : ''}` }, content);
        return h('li', { class: `slot slot--pick${s.isPeak ? ' slot--peak' : ''}` },
          h('button', {
            class: `slot__button${godBook && !isStaffBook ? ' is-god' : ''}`, type: 'button',
            'aria-label': `Pedir ${s.start}, ${formatCents(price)} por jogador${s.isPeak ? ', pico' : ''}`,
            onclick: (event) => openBookingSheet({
              venue, court, slot: s, minutes, priceCents: price, team: membership?.team ?? null, teams: godTeams, ownStaff: isStaffBook, opener: event.currentTarget, onFail: refresh,
            }),
          }, content));
      }) : [h('li', { class: 'muted' }, 'Nenhum horário livre nesse dia.')]));
    } catch (err) {
      if (mine !== seq) return;
      slots.replaceChildren(h('li', { class: 'muted' }, 'Não deu para carregar os horários. Tente de novo.'));
      notifyError(err, 'court-agenda');
    }
  }

  refresh();
  return h('div', { class: 'stack agenda' },
    h('div', { class: 'chips day-chips' }, dayButtons),
    h('label', { class: 'agenda__duration' }, 'Duração ', durationSelect),
    h('p', { class: 'field-hint' }, bookingHint),
    slots);
}

if (!venue) {
  root.replaceChildren(h('div', { class: 'panel stack' },
    h('h1', {}, 'Quadra não encontrada'),
    h('p', { class: 'muted' }, 'O endereço pode estar errado ou o local não está disponível.'),
    h('a', { class: 'btn btn--secondary', href: '/app/quadras.html' }, 'Ver quadras')));
} else {
  document.title = `${venue.name} · VarzeaPro`;
  const mapBox = h('div', { class: 'venue-map' });
  const address = [venue.street, venue.number, venue.complement, venue.neighborhood, `${venue.city}/${venue.state}`, formatCep(venue.cep)]
    .filter(Boolean).join(', ');
  root.replaceChildren(
    h('section', { class: 'stack' },
      h('div', { class: 'page-head' },
        h('h1', {}, venue.name),
        venue.owner_id === profile.id || god
          ? h('a', { class: `btn btn--secondary btn--sm${venue.owner_id !== profile.id ? ' is-god' : ''}`, href: venueManageHref(venue.id) }, 'Gerenciar') : null),
      h('ul', { class: 'venue-gallery' }, (venue.photos ?? []).map((p) => h('li', {},
        h('img', { src: p.url, alt: p.kind === 'facade' ? `Fachada do ${venue.name}` : `Foto do ${venue.name}`, loading: 'lazy' })))),
      venue.description ? h('p', {}, venue.description) : null,
      h('p', { class: 'muted' }, address),
      h('div', { class: 'venue-actions' },
        h('a', { class: 'btn btn--secondary btn--sm', href: googleMapsUrl(venue.lat, venue.lng), target: '_blank', rel: 'noopener' }, 'Como chegar'),
        venue.phone ? h('a', { class: 'btn btn--ghost btn--sm', href: `tel:+55${venue.phone}` }, formatPhone(venue.phone)) : null),
      mapBox),
    ...(venue.courts ?? []).filter((c) => c.active).map((court) => h('section', { class: 'panel stack' },
      h('h2', {}, court.name, h('span', { class: 'badge' }, MODALITIES[court.modality]?.label ?? court.modality)),
      priceTable(court),
      h('h3', {}, 'Horários livres'),
      agenda(court))),
    h('div', { id: 'booking-slot' }));
  createVenuesMap(mapBox, [venue]).catch(() => mapBox.replaceChildren(h('p', { class: 'map-error' }, 'Não deu para carregar o mapa.')));
}
