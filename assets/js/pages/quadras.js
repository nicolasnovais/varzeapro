import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getRegions, listVenues } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { renderVenueCard } from '../components/venue-card.js';
import { createVenuesMap } from '../components/venue-map.js';
import { notifyError } from '../components/toast.js';
import { MODALITIES } from '../lib/team.js';
import { venueHref } from '../lib/url.js';

boot();
const shell = mountAppShell();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions] = await Promise.all([getMyRoles(), getRegions()]);
shell.setUser({ profile, roles });

const PAGE_SIZE = 30;
const form = document.querySelector('#filters');
const list = document.querySelector('#venue-list');
const mapBox = document.querySelector('#venue-map');
const moreButton = document.querySelector('#more-btn');
const listButton = document.querySelector('#view-list');
const mapButton = document.querySelector('#view-map');
const field = (name) => form.elements.namedItem(name);
const regionName = (id) => regions.find((r) => r.id === id)?.name ?? '';
let offset = 0;
let loaded = [];
let mapHandle = null;
let mapSeq = 0;

field('region').append(h('option', { value: '' }, 'Todas as cidades'),
  ...regions.map((r) => h('option', { value: r.id }, `${r.name}/${r.state}`)));
field('modality').append(h('option', { value: '' }, 'Todas'),
  ...Object.entries(MODALITIES).map(([value, m]) => h('option', { value }, m.label)));

async function load({ reset }) {
  if (reset) {
    offset = 0;
    loaded = [];
    list.replaceChildren();
  }
  try {
    const venues = await listVenues({
      regionId: Number(field('region').value) || null, modality: field('modality').value || null,
      search: field('search').value, limit: PAGE_SIZE, offset,
    });
    loaded = [...loaded, ...venues];
    list.append(...venues.map((v) => renderVenueCard(v, { regionName: regionName(v.region_id) })));
    if (reset && venues.length === 0) list.append(h('li', { class: 'muted' }, 'Nenhuma quadra encontrada com esses filtros.'));
    offset += venues.length;
    moreButton.hidden = venues.length < PAGE_SIZE;
    if (!mapBox.hidden) await showMap();
  } catch (err) {
    notifyError(err, 'venue-list');
  }
}

async function showMap() {
  const mine = ++mapSeq;
  mapHandle?.destroy();
  mapHandle = null;
  mapBox.replaceChildren();
  try {
    const handle = await createVenuesMap(mapBox, loaded, { onSelect: (v) => { window.location.href = venueHref(v.slug); } });
    if (mine !== mapSeq) {
      handle.destroy();
      return;
    }
    mapHandle = handle;
  } catch {
    if (mine !== mapSeq) return;
    mapBox.replaceChildren(h('p', { class: 'map-error' }, 'Não deu para carregar o mapa.'));
  }
}

function setView(map) {
  listButton.setAttribute('aria-pressed', String(!map));
  mapButton.setAttribute('aria-pressed', String(map));
  list.hidden = map;
  mapBox.hidden = !map;
  if (map) showMap();
}

listButton.addEventListener('click', () => setView(false));
mapButton.addEventListener('click', () => setView(true));
form.addEventListener('submit', (event) => {
  event.preventDefault();
  load({ reset: true });
});
moreButton.addEventListener('click', () => load({ reset: false }));
load({ reset: true });
