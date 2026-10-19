import { boot } from '../components/boot.js';
import { requireAuth, requireOnboarding, halt } from '../core/guard.js';
import { getMyRoles, getMyMembership, getRegions, getMyUpcomingReservations } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { showToast } from '../components/toast.js';
import { skeleton, errorState } from '../components/states.js';
import { isInstalled, startInstall } from '../components/pwa.js';
import { headView, cardStageView, missionsView, teamView, reservationsView } from '../components/painel-view.js';
import { isGod } from '../lib/god.js';
import { getMissions, missionProgress, showCompleteBadge } from '../lib/missions.js';

boot();
const shell = mountAppShell();

const slots = {
  head: document.querySelector('#hud-head'),
  card: document.querySelector('#my-card'),
  missions: document.querySelector('#missions'),
  team: document.querySelector('#my-team'),
  reservations: document.querySelector('#my-reservations'),
};
slots.head.append(skeleton('panel'));
slots.card.append(skeleton('card'));
slots.missions.append(skeleton('list'));
slots.team.append(skeleton('panel'));
slots.reservations.append(skeleton('list'));

const fill = (slot, nodes) => {
  slot.replaceChildren(...[nodes].flat().filter(Boolean));
  slot.removeAttribute('aria-busy');
};

// Quando todas as missões ficaram completas (ms). Sem armazenamento, o selo aparece sempre.
const doneAtKey = (id) => `vp.missions.doneAt.${id}`;
function completedAt(id, complete) {
  const key = doneAtKey(id);
  try {
    if (!complete) {
      localStorage.removeItem(key);
      return null;
    }
    const saved = Number(localStorage.getItem(key));
    if (saved > 0) return saved;
    localStorage.setItem(key, String(Date.now()));
    return Number(localStorage.getItem(key)) || null;
  } catch {
    return null;
  }
}

const { profile } = await requireAuth();
await requireOnboarding(profile);

let roles;
let membership;
let regions;
let reservations;
try {
  [roles, membership, regions, reservations] = await Promise.all([
    getMyRoles(), getMyMembership(), getRegions(), getMyUpcomingReservations(),
  ]);
} catch (err) {
  Object.values(slots).forEach((slot) => fill(slot, null));
  fill(slots.head, errorState({ error: err, onRetry: () => window.location.reload() }));
  console.error('[VarzeaPro:painel]', err);
  shell.setUser({ profile, roles: [] });
  await halt();
}
shell.setUser({ profile, roles, membership });

if (new URLSearchParams(window.location.search).get('bemvindo') === '1') {
  showToast('Sua carta está pronta! Bem-vindo à VarzeaPro.', 'achievement', 6000);
  history.replaceState(null, '', '/app/painel.html');
}

const god = isGod(roles, profile);
const regionName = regions.find((r) => r.id === profile.region_id)?.name ?? null;
fill(slots.head, headView({ profile, regionName, god }));
fill(slots.card, cardStageView({ profile, team: membership?.team ?? null, god }));

const missions = getMissions({ profile, membership, isStandalone: isInstalled() });
const { complete } = missionProgress(missions);
if (complete && !showCompleteBadge(completedAt(profile.id, complete))) {
  slots.missions.remove();
} else {
  fill(slots.missions, missionsView({ missions, complete, onInstall: (button) => startInstall(button) }));
}

fill(slots.team, teamView({ membership }));
const canBook = Boolean(membership?.team) && ['captain', 'vice'].includes(membership.role);
fill(slots.reservations, reservationsView({ reservations, canBook }));
