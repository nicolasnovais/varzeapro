
import { h } from './dom.js';
import { MODALITIES } from '../lib/team.js';
import { venueHref } from '../lib/url.js';

export function renderVenueCard(venue, { regionName = '' } = {}) {
  const photo = (venue.photos ?? []).find((p) => p.kind === 'facade') ?? venue.photos?.[0];
  const modalities = [...new Set((venue.courts ?? []).filter((c) => c.active).map((c) => MODALITIES[c.modality]?.label))]
    .filter(Boolean).join(', ');
  return h('li', { class: 'venue-card' },
    h('a', { class: 'venue-card__link', href: venueHref(venue.slug) },
      photo ? h('img', { class: 'venue-card__photo', src: photo.url, alt: `Foto do ${venue.name}`, loading: 'lazy' })
        : h('span', { class: 'venue-card__photo venue-card__photo--empty', 'aria-hidden': 'true' }),
      h('span', { class: 'venue-card__body' },
        h('strong', {}, venue.name),
        h('span', { class: 'muted' }, [venue.neighborhood, regionName].filter(Boolean).join(' · ')),
        modalities ? h('span', { class: 'venue-card__tags' }, modalities) : null)));
}
