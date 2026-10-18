import { boot } from '../components/boot.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getMyMembership, getRegions } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { showToast } from '../components/toast.js';
import { skeleton, errorState } from '../components/states.js';
import { isInstalled, startInstall } from '../components/pwa.js';
import { headView, cardStageView, missionsView, teamView } from '../components/painel-view.js';
import { getMissions, missionProgress, showCompleteBadge } from '../lib/missions.js';

boot();
const shell = mountAppShell();

const slots = {
  head: document.querySelector('#hud-head'),
  card: document.querySelector('#my-card'),
  missions: document.querySelector('#missions'),
  team: document.querySelector('#my-team'),
};
slots.head.append(skeleton('panel'));
slots.card.append(skeleton('card'));
slots.missions.append(skeleton('list'));
slots.team.append(skeleton('panel'));

const fill = (slot, nodes) => {
  slot.replaceChildren(...[nodes].flat().filter(Boolean));
  slot.removeAttribute('aria-busy');
};

// Quando todas as missões ficaram completas (ms). Sem armazenamento, o selo aparece sempre.
const DONE_AT_KEY = 'vp.missions.doneAt';
function completedAt() {
  try {
    const saved = Number(localStorage.getItem(DONE_AT_KEY));
    if (saved > 0) return saved;
    localStorage.setItem(DONE_AT_KEY, String(Date.now()));
    return Number(localStorage.getItem(DONE_AT_KEY)) || null;
  } catch {
    return null;
  }
}

const { profile } = await requireAuth();
await requireOnboarding(profile);

let roles;
let membership;
let regions;
try {
  [roles, membership, regions] = await Promise.all([getMyRoles(), getMyMembership(), getRegions()]);
} catch (err) {
  Object.values(slots).forEach((slot) => fill(slot, null));
  fill(slots.head, errorState({ error: err, onRetry: () => window.location.reload() }));
  throw err;
}
shell.setUser({ profile, roles, membership });

if (new URLSearchParams(window.location.search).get('bemvindo') === '1') {
  showToast('Sua carta está pronta! Bem-vindo à VarzeaPro.', 'achievement', 6000);
  history.replaceState(null, '', '/app/painel.html');
}

const regionName = regions.find((r) => r.id === profile.region_id)?.name ?? null;
fill(slots.head, headView({ profile, regionName }));
fill(slots.card, cardStageView({ profile, team: membership?.team ?? null }));

const missions = getMissions({ profile, membership, isStandalone: isInstalled() });
const { complete } = missionProgress(missions);
if (complete && !showCompleteBadge(completedAt())) {
  slots.missions.remove();
} else {
  fill(slots.missions, missionsView({ missions, complete, onInstall: (button) => startInstall(button) }));
}

fill(slots.team, teamView({ membership }));
