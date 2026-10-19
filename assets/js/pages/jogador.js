import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getRegions, getProfileByUsername, getMembershipOf, isGodProfile, adminSetBanned, adminUpdateProfile } from '../core/api.js';
import { renderTeamCrest } from '../components/team-crest.js';
import { teamHref } from '../lib/url.js';
import { mountAppShell } from '../components/app-shell.js';
import { renderPlayerCard } from '../components/player-card.js';
import { showToast, notifyError } from '../components/toast.js';
import { confirmDialog, promptDialog } from '../components/modal.js';
import { isGod, GOD_CONFIRM } from '../lib/god.js';
import { usernameFromLocation } from '../lib/url.js';
import { POSITION_LABELS, FOOT_LABELS, divisionFor } from '../lib/overall.js';

boot();
const shell = mountAppShell();

const { profile: me } = await requireAuth();
await requireOnboarding(me);
const [roles, regions] = await Promise.all([getMyRoles(), getRegions()]);
shell.setUser({ profile: me, roles });
const viewerGod = isGod(roles, me);

const root = document.querySelector('#player');
const username = usernameFromLocation(window.location.pathname, window.location.search);
const player = username ? await getProfileByUsername(username) : null;
const [god, membership] = player
  ? await Promise.all([isGodProfile(player.id).catch(() => false), getMembershipOf(player.id)])
  : [false, null];

function godActions(target, targetIsGod) {
  return h('div', { class: 'manage-row__actions' },
    h('button', {
      class: 'btn btn--secondary is-god', type: 'button',
      onclick: async (event) => {
        const btn = event.currentTarget;
        const nickname = await promptDialog({
          title: 'Editar jogador', label: `Apelido (2 a 20 letras). ${GOD_CONFIRM}`, confirmLabel: 'Salvar', required: true, maxLength: 20,
        });
        if (!nickname) return;
        btn.disabled = true;
        try {
          await adminUpdateProfile({ profileId: target.id, nickname, shirtNumber: target.shirt_number ?? null, position: target.position ?? null });
          showToast('Jogador atualizado.', 'success');
          window.location.reload();
        } catch (err) {
          btn.disabled = false;
          notifyError(err, 'admin-update-profile');
        }
      },
    }, 'Editar apelido'),
    targetIsGod ? null : h('button', {
      class: 'btn btn--danger is-god', type: 'button',
      onclick: async (event) => {
        const btn = event.currentTarget;
        const banned = Boolean(target.banned);
        const ok = await confirmDialog({
          title: banned ? 'Desbanir jogador' : 'Banir jogador',
          message: `${banned ? 'O jogador volta a usar o app.' : 'O jogador perde o acesso ao app.'} ${GOD_CONFIRM}`,
          confirmLabel: banned ? 'Desbanir' : 'Banir', danger: !banned,
        });
        if (!ok) return;
        btn.disabled = true;
        try {
          await adminSetBanned(target.id, !banned);
          showToast(banned ? 'Jogador desbanido.' : 'Jogador banido.', 'success');
          window.location.reload();
        } catch (err) {
          btn.disabled = false;
          notifyError(err, 'admin-ban');
        }
      },
    }, target.banned ? 'Desbanir' : 'Banir'));
}

if (!player) {
  document.title = 'Jogador não encontrado · VarzeaPro';
  root.replaceChildren(h('div', { class: 'panel stack' },
    h('h1', {}, 'Jogador não encontrado'),
    h('p', { class: 'muted' }, 'Confira o nome de usuário ou volte ao painel.'),
    h('a', { class: 'btn btn--secondary', href: '/app/painel.html' }, 'Voltar ao painel')));
} else {
  document.title = `${player.nickname} · VarzeaPro`;
  const region = regions.find((r) => r.id === player.region_id);
  const division = divisionFor(player, { god });
  const shareUrl = `${window.location.origin}/jogador/${player.username}`;
  const item = (label, value) => (value ? [h('dt', {}, label), h('dd', {}, String(value))] : []);

  root.replaceChildren(
    h('div', { class: 'editor__preview' }, renderPlayerCard(player, { size: 'lg', team: membership?.team, mine: player.id === me.id, god })),
    h('section', { class: 'panel stack' },
      h('h1', {}, player.nickname),
      h('p', { class: 'muted' }, `@${player.username}`),
      membership?.team
        ? h('a', { class: 'mini-team', href: teamHref(membership.team.slug) },
          renderTeamCrest(membership.team, { size: 'xs' }), membership.team.name)
        : null,
      h('dl', { class: 'detail-list' },
        item('Nome', player.full_name),
        item('Posição', POSITION_LABELS[player.position]),
        item('Pé', FOOT_LABELS[player.foot]),
        item('Altura', player.height_cm ? `${player.height_cm} cm` : null),
        item('Cidade', region ? `${region.name}/${region.state}` : null),
        item('Bairro', player.neighborhood),
        item('Nível', god ? 'Dono da Rua' : `${player.level} · ${division.label}`),
        item('Overall', player.overall)),
      player.bio ? h('p', {}, player.bio) : null,
      h('button', {
        class: 'btn btn--secondary btn--block', type: 'button',
        onclick: () => navigator.clipboard.writeText(shareUrl)
          .then(() => showToast('Link copiado!', 'success'))
          .catch((err) => notifyError(err, 'clipboard')),
      }, 'Copiar link do perfil'),
      viewerGod && player.id !== me.id ? godActions(player, god) : null,
      player.id === me.id ? h('a', { class: 'btn btn--primary btn--block', href: '/app/perfil.html' }, 'Editar perfil') : null));
}
