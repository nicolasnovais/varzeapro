import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getRegions, createVenue, getMyVenues } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { VENUE_STATUS_LABELS } from '../lib/venue.js';
import { venueManageHref } from '../lib/url.js';

boot();
const shell = mountAppShell();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions, mine] = await Promise.all([getMyRoles(), getRegions(), getMyVenues()]);
shell.setUser({ profile, roles });

const form = document.querySelector('#venue-form');
form.elements.namedItem('region_id').append(...regions.map((r) => h('option', { value: r.id }, `${r.name}/${r.state}`)));

document.querySelector('#my-venues').replaceChildren(...(mine.length
  ? mine.map((v) => h('li', {},
    h('a', { href: venueManageHref(v.id) }, v.name),
    h('span', { class: `badge badge--${v.status}` }, VENUE_STATUS_LABELS[v.status] ?? v.status)))
  : [h('li', { class: 'muted' }, 'Você ainda não cadastrou nenhum local.')]));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(form);
  const name = form.elements.namedItem('name').value.trim();
  const regionId = Number(form.elements.namedItem('region_id').value) || null;
  const errors = {};
  if (name.length < 3 || name.length > 60) errors.name = 'Use de 3 a 60 caracteres.';
  if (!regionId) errors.region_id = 'Escolha a cidade.';
  if (Object.keys(errors).length) return showFieldErrors(form, errors);
  await withBusy(form, async () => {
    const created = await createVenue(name, regionId);
    window.location.replace(`${venueManageHref(created.id)}&novo=1`);
  }, 'venue-create');
});
