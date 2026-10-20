import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireRole } from '../core/guard.js';
import {
  getRegions, adminListUsers, adminGrantRole, adminRevokeRole, adminSetBanned, getAuditLog,
  listContactMessages,
} from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { confirmDialog } from '../components/modal.js';
import { showToast, notifyError } from '../components/toast.js';

boot();
const shell = mountAppShell();

const { profile } = await requireAuth();
const roles = await requireRole('master');
shell.setUser({ profile, roles });

const PAGE_SIZE = 50;
const ROLE_LABELS = { master: 'Master', moderator: 'Moderador', partner: 'Parceiro' };
const ACTION_LABELS = {
  grant_role: 'concedeu papel', revoke_role: 'removeu papel', ban: 'baniu', unban: 'reativou',
  team_create: 'criou o time', team_update: 'editou o time', team_crest: 'trocou o escudo do',
  team_dissolve: 'dissolveu o time', team_include: 'incluiu jogador no', team_inclusion_accept: 'aceitou entrar no',
  team_inclusion_refuse: 'recusou entrar no', team_release_reservation: 'liberou vaga no', team_remove: 'removeu jogador do',
  team_leave: 'saiu do', team_set_vice: 'mudou vice no', team_transfer_captaincy: 'passou a capitania do',
  team_request: 'pediu para entrar no', team_request_answer: 'respondeu pedido no', team_request_cancel: 'cancelou pedido no',
  team_invite_create: 'criou convite do', team_invite_revoke: 'revogou convite do', team_join_invite: 'entrou por convite no',
  venue_create: 'criou o local', venue_submit: 'enviou para análise o local', venue_approve: 'aprovou o local',
  venue_reject: 'recusou o local', venue_suspend: 'suspendeu o local', venue_reactivate: 'reativou o local',
  venue_operator_add: 'adicionou operador no local', venue_operator_remove: 'removeu operador do local',
  court_update: 'mexeu na agenda do local',
};

const regions = await getRegions();
const searchForm = document.querySelector('#search-form');
const regionSelect = document.querySelector('#f-region');
const list = document.querySelector('#user-list');
const moreButton = document.querySelector('#more-btn');
const auditList = document.querySelector('#audit-list');

regionSelect.append(
  ...regions.map((r) => h('option', { value: r.id }, `${r.name}/${r.state}`)),
  h('option', { value: '' }, 'Global (todas as regiões)'));

const knownUsers = new Map();
let offset = 0;

function selectedRegion() {
  return regionSelect.value ? Number(regionSelect.value) : null;
}

async function runAction({ title, message, danger = false, action, success }) {
  if (!(await confirmDialog({ title, message, confirmLabel: 'Confirmar', danger }))) return;
  try {
    await action();
    showToast(success, 'success');
    await Promise.all([loadUsers({ reset: true }), loadAudit()]);
  } catch (err) {
    notifyError(err, 'master-action');
  }
}

function userRow(user) {
  const isMasterUser = user.roles.includes('master');
  const isModerator = user.roles.includes('moderator');
  const isPartner = user.roles.includes('partner');
  const name = user.username ? `@${user.username}` : '(sem username)';

  const actions = isMasterUser ? [] : [
    h('button', {
      class: 'btn btn--secondary btn--sm', type: 'button',
      onclick: () => runAction(isModerator
        ? { title: 'Remover moderador', message: `Remover ${name} da moderação?`, action: () => adminRevokeRole(user.id, 'moderator'), success: 'Moderador removido.' }
        : { title: 'Nomear moderador', message: `Nomear ${name} moderador?`, action: () => adminGrantRole(user.id, 'moderator', selectedRegion()), success: 'Moderador nomeado.' }),
    }, isModerator ? 'Remover moderador' : 'Tornar moderador'),
    h('button', {
      class: 'btn btn--secondary btn--sm', type: 'button',
      onclick: () => runAction(isPartner
        ? { title: 'Remover parceiro', message: `Remover ${name} dos parceiros?`, action: () => adminRevokeRole(user.id, 'partner'), success: 'Parceiro removido.' }
        : { title: 'Aprovar parceiro', message: `Aprovar ${name} como parceiro?`, action: () => adminGrantRole(user.id, 'partner'), success: 'Parceiro aprovado.' }),
    }, isPartner ? 'Remover parceiro' : 'Tornar parceiro'),
    h('button', {
      class: `btn btn--sm ${user.banned ? 'btn--secondary' : 'btn--danger'}`, type: 'button',
      onclick: () => runAction(user.banned
        ? { title: 'Reativar conta', message: `Reativar a conta de ${name}?`, action: () => adminSetBanned(user.id, false), success: 'Conta reativada.' }
        : { title: 'Banir conta', message: `Banir ${name}? A pessoa perde o acesso ao app.`, danger: true, action: () => adminSetBanned(user.id, true), success: 'Conta banida.' }),
    }, user.banned ? 'Reativar' : 'Banir'),
  ];

  return h('li', { class: 'user-row' },
    h('div', {},
      h('strong', {}, user.full_name || '(sem nome)'), ' ',
      h('span', { class: 'muted' }, name)),
    user.email ? h('small', { class: 'muted' }, user.email) : null,
    h('div', { class: 'user-row__actions' },
      user.roles.map((role) => h('span', { class: `badge ${role === 'master' ? 'badge--gold' : 'badge--neon'}` }, ROLE_LABELS[role] ?? role)),
      user.banned ? h('span', { class: 'badge badge--danger' }, 'Banido') : null,
      user.onboarding_done ? null : h('span', { class: 'badge' }, 'Perfil incompleto')),
    actions.length ? h('div', { class: 'user-row__actions' }, actions) : null);
}

async function loadUsers({ reset = false } = {}) {
  if (reset) {
    offset = 0;
    list.replaceChildren();
  }
  const users = await adminListUsers({ search: searchForm.search.value.trim(), limit: PAGE_SIZE, offset });
  users.forEach((user) => knownUsers.set(user.id, user));
  list.append(...users.map(userRow));
  if (reset && users.length === 0) list.append(h('li', { class: 'muted' }, 'Nenhum usuário encontrado.'));
  offset += users.length;
  moreButton.hidden = users.length < PAGE_SIZE;
}

async function loadAudit() {
  const entries = await getAuditLog(20);
  auditList.replaceChildren(...(entries.length ? entries.map((entry) => {
    const target = knownUsers.get(entry.target_id);
    const player = entry.payload?.player ? ` (@${entry.payload.player})` : '';
    const groupName = entry.payload?.team_name ?? entry.payload?.venue_name;
    const targetName = groupName
      ? `${groupName}${player}`
      : (target?.username ? `@${target.username}` : entry.target_id?.slice(0, 8));
    const role = entry.payload?.role ? ` (${ROLE_LABELS[entry.payload.role] ?? entry.payload.role})` : '';
    return h('li', {},
      h('time', { datetime: entry.created_at }, new Date(entry.created_at).toLocaleString('pt-BR')),
      `@${entry.actor?.username ?? 'sistema'} ${ACTION_LABELS[entry.action] ?? entry.action} ${targetName}${role}`);
  }) : [h('li', {}, 'Nenhuma ação registrada ainda.')]));
}

async function loadContacts() {
  const contactList = document.querySelector('#contact-list');
  contactList.setAttribute('aria-busy', 'true');
  try {
    const rows = await listContactMessages(20);
    contactList.replaceChildren(...(rows.length
      ? rows.map((m) => h('li', { class: 'contact-item' },
        h('details', {},
          h('summary', {},
            h('strong', {}, m.subject), ' · ',
            m.profile ? `@${m.profile.username}` : 'conta removida',
            ' · ', new Date(m.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })),
          m.profile ? h('p', { class: 'contact-item__from' },
            'De: ', h('a', { href: `/app/jogador.html?u=${encodeURIComponent(m.profile.username)}` }, `@${m.profile.username}`)) : null,
          h('p', { class: 'contact-item__body' }, m.body))))
      : [h('li', { class: 'muted' }, 'Nenhuma mensagem ainda.')]));
  } catch (err) {
    notifyError(err, 'contact-list');
    contactList.replaceChildren(h('li', { class: 'muted' }, 'Não deu para carregar as mensagens.'));
  } finally {
    contactList.removeAttribute('aria-busy');
  }
}

searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  loadUsers({ reset: true }).catch((err) => notifyError(err, 'master-search'));
});
moreButton.addEventListener('click', () => loadUsers().catch((err) => notifyError(err, 'master-more')));

await loadUsers({ reset: true });
await loadAudit();
loadContacts();
