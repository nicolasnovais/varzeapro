// Mapa do OpenStreetMap com Leaflet: escolher o pino de um local ou mostrar vários locais.
import { h } from './dom.js';

const LEAFLET_URL = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet-src.esm.js';
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const DEFAULT_CENTER = { lat: -23.4538, lng: -46.5333 }; // Guarulhos

let leaflet = null;
function loadLeaflet() {
  leaflet ??= import(LEAFLET_URL).catch((err) => { leaflet = null; throw err; });
  return leaflet;
}

function baseMap(L, container, center, zoom) {
  const map = L.map(container, { scrollWheelZoom: false }).setView([center.lat, center.lng], zoom);
  L.tileLayer(TILES, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  return map;
}

const round6 = (n) => Number(n.toFixed(6));

export async function createPinPicker(container, { value = null, onChange }) {
  const L = await loadLeaflet();
  const map = baseMap(L, container, value ?? DEFAULT_CENTER, value ? 17 : 13);
  let marker = null;

  const place = (latlng, notify = true) => {
    if (marker) marker.setLatLng(latlng);
    else {
      marker = L.marker(latlng, { draggable: true, keyboard: true, title: 'Local da quadra' }).addTo(map);
      marker.on('dragend', () => place(marker.getLatLng()));
    }
    if (notify) onChange({ lat: round6(latlng.lat), lng: round6(latlng.lng) });
  };
  if (value) place(L.latLng(value.lat, value.lng), false);
  map.on('click', (event) => place(event.latlng));

  return {
    moveTo(point) {
      map.setView([point.lat, point.lng], 17);
      place(L.latLng(point.lat, point.lng));
    },
    destroy: () => map.remove(),
  };
}

export async function createVenuesMap(container, venues, { onSelect } = {}) {
  const L = await loadLeaflet();
  const placed = venues.filter((v) => v.lat != null && v.lng != null);
  const map = baseMap(L, container, placed[0] ?? DEFAULT_CENTER, 12);
  for (const venue of placed) {
    const popup = h('div', { class: 'map-popup' },
      h('strong', {}, venue.name),
      h('small', {}, [venue.street, venue.number].filter(Boolean).join(', ')),
      onSelect ? h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: () => onSelect(venue) }, 'Ver quadra') : null);
    L.marker([venue.lat, venue.lng], { title: venue.name }).addTo(map).bindPopup(popup);
  }
  if (placed.length > 1) map.fitBounds(placed.map((v) => [v.lat, v.lng]), { padding: [24, 24] });
  return { destroy: () => map.remove() };
}
