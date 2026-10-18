import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, halt } from '../core/guard.js';
import { getMyRoles, getMyMembership, invitePreview, joinByInvite } from '../core/api.js';
import { translateError } from '../core/errors.js';
import { mountAppShell } from '../components/app-shell.js';
import { renderTeamCrest } from '../components/team-crest.js';
import { notifyError } from '../components/toast.js';
import { MODALITIES } from '../lib/team.js';
import { inviteCodeFromLocation, teamHref } from '../lib/url.js';
import { formatDeadline } from '../lib/format.js';

boot();
const shell = mountAppShell();

const code = inviteCodeFromLocation(window.location.pathname, window.location.search);
const { profile } = await requireAuth();
if (!profile.onboarding_done) {
  const here = window.location.pathname + window.location.search;
  window.location.replace(`/app/onboarding.html?next=${encodeURIComponent(here)}`);
  await halt();
}
const [roles, membership] = await Promise.all([getMyRoles(), getMyMembership()]);
shell.setUser({ profile, roles, membership });

const root = document.querySelector('#invite');

function problem(title, message) {
  root.replaceChildren(
    h('h1', {}, title),
    h('p', { class: 'muted' }, message),
    h('a', { class: 'btn btn--secondary btn--block', href: '/app/times.html' }, 'Ver times'));
}

async function main() {
  if (!code) return problem('Convite inválido', 'Confira o link que você recebeu.');
  let team;
  try {
    team = await invitePreview(code);
  } catch (err) {
    return problem('Não deu para abrir o convite', translateError(err));
  }
  if (!team) return problem('Convite não encontrado', 'Peça um link novo ao capitão.');

  document.title = `Convite: ${team.name} · VarzeaPro`;
  const modality = MODALITIES[team.modality];
  const already = membership?.team?.id === team.team_id;
  const blockedCaptain = membership?.role === 'captain' && !already;
  const full = team.roster_count >= team.roster_max;

  let note = null;
  if (blockedCaptain) {
    note = `Você é capitão do ${membership.team.name}. Transfira a capitania ou dissolva o time antes de entrar em outro.`;
  } else if (membership && !already) {
    note = `Ao entrar, você sai do ${membership.team.name}.`;
  } else if (full) {
    note = 'O elenco está cheio.';
  }

  const join = h('button', { class: 'btn btn--primary btn--block', type: 'button', disabled: blockedCaptain || full }, 'Entrar no time');
  join.addEventListener('click', async () => {
    join.disabled = true;
    try {
      const slug = await joinByInvite(code);
      window.location.replace(`${teamHref(slug)}&entrou=1`);
    } catch (err) {
      notifyError(err, 'join-invite');
      join.disabled = false;
    }
  });

  root.replaceChildren(
    h('div', { class: 'team-hero' },
      renderTeamCrest({ ...team, id: team.team_id }, { size: 'md' }),
      h('div', {},
        h('p', { class: 'muted' }, 'Você foi convidado para o'),
        h('h1', {}, team.name))),
    h('p', {}, `${modality?.label ?? ''} · elenco ${team.roster_count}/${team.roster_max} · convite válido até ${formatDeadline(team.expires_at)}`),
    note ? h('p', { class: 'field-hint' }, note) : null,
    already
      ? h('a', { class: 'btn btn--secondary btn--block', href: teamHref(team.slug) }, 'Você já está neste time. Ver o time')
      : join);
}

await main();
