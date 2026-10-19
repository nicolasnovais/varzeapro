import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import {
  getMyRoles, getRegions, getTeamBySlug, getTeamMembers, getTeamRequests, getTeamInvites, getMyPendingRequest,
  includePlayer, respondInclusion, releaseReservation, removePlayer, leaveTeam, setVice, transferCaptaincy,
  requestJoin, cancelRequest, answerRequest, createInvite, revokeInvite, updateTeam, uploadTeamCrest, clearTeamCrest,
  dissolveTeam,
} from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { renderPlayerCard } from '../components/player-card.js';
import { renderTeamCrest } from '../components/team-crest.js';
import { teamFieldset, readTeam } from '../components/team-form.js';
import { createCrestPicker } from '../components/crest-upload.js';
import { confirmRefusal } from '../components/notification-bell.js';
import { confirmDialog } from '../components/modal.js';
import { isGod, GOD_CONFIRM } from '../lib/god.js';
import { showToast, notifyError } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { MODALITIES, ROLE_LABELS } from '../lib/team.js';
import { teamSlugFromLocation, teamShareUrl, inviteUrl } from '../lib/url.js';
import { formatDeadline, isOpen } from '../lib/format.js';
import { attachPlayerSearch } from '../components/player-search.js';
import { validateTeam, validateUsername, normalizeUsername, isEmpty } from '../lib/validate.js';

boot();
const shell = mountAppShell();

const { profile: me } = await requireAuth();
await requireOnboarding(me);
const [roles, regions] = await Promise.all([getMyRoles(), getRegions()]);
shell.setUser({ profile: me, roles });
const god = isGod(roles, me);

const root = document.querySelector('#team');
const slug = teamSlugFromLocation(window.location.pathname, window.location.search);
let team = slug ? await getTeamBySlug(slug) : null;

const regionName = (id) => {
  const region = regions.find((r) => r.id === id);
  return region ? `${region.name}/${region.state}` : '';
};

const copy = (text) => navigator.clipboard.writeText(text)
  .then(() => showToast('Link copiado!', 'success'))
  .catch((err) => notifyError(err, 'clipboard'));

function button(label, variant, onClick) {
  const el = h('button', { class: `btn ${variant} btn--sm`, type: 'button' }, label);
  el.addEventListener('click', async () => {
    el.disabled = true;
    try {
      await onClick();
    } finally {
      el.disabled = false;
    }
  });
  return el;
}

// Roda a ação, mostra o resultado e redesenha a página com dados novos.
async function act(fn, success, context) {
  try {
    await fn();
    if (success) showToast(success, 'success');
    await reload();
  } catch (err) {
    notifyError(err, context);
  }
}

async function confirmAndAct(dialog, fn, success, context) {
  if (await confirmDialog(dialog)) await act(fn, success, context);
}

async function reload() {
  team = await getTeamBySlug(slug);
  if (!team) {
    window.location.replace('/app/times.html');
    return;
  }
  await render();
}

function playerLabel(p) {
  return h('a', { class: 'mini-team', href: `/app/jogador.html?u=${encodeURIComponent(p.username)}` },
    `${p.nickname} · @${p.username} · ${p.position ?? '—'} ${p.overall}`);
}

function heroSection(active, mine, modality) {
  const facts = [
    team.tag, modality?.label, regionName(team.region_id), team.neighborhood,
    team.founded_year ? `desde ${team.founded_year}` : null,
  ].filter(Boolean).join(' · ');
  return h('section', { class: 'panel stack' },
    h('div', { class: 'team-hero' },
      renderTeamCrest(team, { size: 'lg' }),
      h('div', { class: 'stack' },
        h('h1', {}, team.name),
        h('p', { class: 'muted' }, facts),
        h('p', {}, `Elenco: ${active.length} de ${modality?.max ?? '?'} · mínimo para jogo: ${modality?.min ?? '?'}`),
        mine ? h('span', { class: 'badge badge--neon' }, ROLE_LABELS[mine.role]) : null)),
    button('Copiar link do time', 'btn--secondary', () => copy(teamShareUrl(window.location.origin, team.slug))));
}

async function viewerSection(mine) {
  if (mine && isOpen(mine.refuse_until)) {
    return h('section', { class: 'panel stack pending-banner' },
      h('h2', {}, 'Você foi incluído neste time'),
      h('p', { class: 'muted' },
        `Se não quiser ficar, recuse até ${formatDeadline(mine.refuse_until)}. Se você tinha vaga guardada no time anterior, volta para ele.`),
      h('div', { class: 'manage-row__actions' },
        button('Aceitar', 'btn--primary', () => act(() => respondInclusion(team.id, true), 'Bem-vindo ao time!', 'accept')),
        button('Recusar', 'btn--ghost', async () => {
          if (await confirmRefusal(team.name)) await act(() => respondInclusion(team.id, false), 'Inclusão recusada.', 'refuse');
        })));
  }
  if (mine) {
    if (mine.role === 'captain') return null;
    return h('section', { class: 'panel' },
      button('Sair do time', 'btn--ghost', () => confirmAndAct(
        { title: 'Sair do time', message: `Sair do ${team.name}? Para voltar, você vai precisar de um novo pedido ou convite.`, confirmLabel: 'Sair', danger: true },
        () => leaveTeam(team.id), 'Você saiu do time.', 'leave')));
  }
  const pending = await getMyPendingRequest(team.id);
  if (pending) {
    return h('section', { class: 'panel stack' },
      h('p', {}, 'Seu pedido para entrar está esperando a resposta do capitão.'),
      button('Cancelar pedido', 'btn--ghost', () => act(() => cancelRequest(pending.id), 'Pedido cancelado.', 'cancel-request')));
  }
  return h('section', { class: 'panel stack' },
    h('p', { class: 'muted' }, 'Quer jogar aqui? O capitão ou um vice aprova o pedido.'),
    button('Pedir para entrar', 'btn--primary', () => act(() => requestJoin(team.id), 'Pedido enviado!', 'request-join')));
}

function memberCard(m) {
  return h('li', {},
    h('a', { href: `/app/jogador.html?u=${encodeURIComponent(m.profile.username)}`, 'aria-label': `Ver a carta de ${m.profile.nickname}` },
      renderPlayerCard(m.profile, { size: 'sm', flippable: false, team })),
    isOpen(m.refuse_until) ? h('span', { class: 'badge badge--gold' }, 'pendente') : null);
}

function rosterSection(active, modality) {
  const byRole = (role) => active.filter((m) => m.role === role);
  const group = (title, list) => (list.length
    ? h('div', { class: 'stack' }, h('h3', {}, title), h('ul', { class: 'roster' }, list.map(memberCard)))
    : null);
  const missing = (modality?.min ?? 0) - active.length;
  return h('section', { class: 'panel stack' },
    h('h2', {}, 'Elenco'),
    group('Capitão', byRole('captain')),
    group(byRole('vice').length > 1 ? 'Vices' : 'Vice', byRole('vice')),
    group('Jogadores', byRole('player')),
    missing > 0 ? h('p', { class: 'field-hint' }, `Faltam ${missing} jogadores para o mínimo do ${modality.label.toLowerCase()}.`) : null);
}

function includePanel() {
  const form = h('form', { class: 'stack', novalidate: true },
    h('div', { class: 'field' },
      h('label', { for: 'f-include' }, 'Nome de usuário'),
      h('div', { class: 'input-prefix' },
        h('span', {}, '@'),
        h('input', { id: 'f-include', name: 'username', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '21' })),
      h('small', { class: 'field-hint' },
        'Entra na hora. O jogador tem 48 horas para recusar; se ele tinha time, a vaga dele lá fica guardada nesse prazo.'),
      h('small', { class: 'field-error', 'data-error-for': 'username' })),
    h('button', { class: 'btn btn--primary', type: 'submit' }, 'Incluir'));
  attachPlayerSearch(form.elements.namedItem('username'), { prefix: '' });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const username = normalizeUsername(form.elements.namedItem('username').value);
    const error = validateUsername(username);
    if (error) return showFieldErrors(form, { username: error });
    await withBusy(form, async () => {
      await includePlayer(team.id, username);
      showToast(`@${username} incluído no time.`, 'success');
      await reload();
    }, 'include');
  });
  return h('div', { class: 'panel stack' }, h('h2', {}, 'Incluir jogador'), form);
}

function invitesPanel(invites) {
  const rows = invites.map((inv) => {
    const url = inviteUrl(window.location.origin, inv.code);
    const message = `Entra no ${team.name} no VarzeaPro: ${url}`;
    return h('li', { class: 'manage-row' },
      h('div', {},
        h('span', { class: 'invite-code' }, inv.code),
        h('small', { class: 'field-hint' },
          `Vale até ${formatDeadline(inv.expires_at)} · ${inv.uses} ${inv.uses === 1 ? 'entrada' : 'entradas'}`)),
      h('div', { class: 'manage-row__actions' },
        button('Copiar link', 'btn--secondary', () => copy(url)),
        h('a', {
          class: 'btn btn--secondary btn--sm', href: `https://wa.me/?text=${encodeURIComponent(message)}`,
          target: '_blank', rel: 'noopener',
        }, 'WhatsApp'),
        button('Revogar', 'btn--ghost', () => confirmAndAct(
          { title: 'Revogar convite', message: 'Quem tiver este link não vai mais conseguir entrar.', confirmLabel: 'Revogar', danger: true },
          () => revokeInvite(inv.code), 'Convite revogado.', 'revoke'))));
  });
  return h('div', { class: 'panel stack' },
    h('h2', {}, 'Links de convite'),
    h('p', { class: 'muted' }, 'Cole no grupo do WhatsApp. Quem abrir o link entra direto no time. Cada link vale 7 dias.'),
    rows.length ? h('ul', { class: 'manage-list' }, rows) : null,
    button('Gerar link de convite', 'btn--primary', () => act(() => createInvite(team.id), 'Link criado!', 'invite')));
}

function requestsPanel(requests) {
  const rows = requests.filter((r) => r.requester).map((r) => h('li', { class: 'manage-row' },
    playerLabel(r.requester),
    h('div', { class: 'manage-row__actions' },
      button('Aprovar', 'btn--primary', () => act(() => answerRequest(r.id, true), `@${r.requester.username} entrou no time.`, 'approve')),
      button('Recusar', 'btn--ghost', () => act(() => answerRequest(r.id, false), 'Pedido recusado.', 'reject')))));
  return h('div', { class: 'panel stack' },
    h('h2', {}, `Pedidos de entrada (${rows.length})`),
    rows.length ? h('ul', { class: 'manage-list' }, rows) : h('p', { class: 'muted' }, 'Nenhum pedido pendente.'));
}

function reservedPanel(reserved, isCaptain) {
  return h('div', { class: 'panel stack' },
    h('h2', {}, 'Vagas guardadas'),
    h('p', { class: 'muted' }, 'Jogadores incluídos em outro time. Se recusarem a inclusão no prazo, voltam para cá.'),
    h('ul', { class: 'manage-list' }, reserved.map((m) => h('li', { class: 'manage-row' },
      h('div', {}, playerLabel(m.profile), h('small', { class: 'field-hint' }, `Vaga guardada até ${formatDeadline(m.reserved_until)}`)),
      isCaptain ? button('Liberar vaga', 'btn--ghost', () => confirmAndAct(
        { title: 'Liberar vaga', message: `@${m.profile.username} não vai poder voltar se recusar a inclusão no outro time.`, confirmLabel: 'Liberar', danger: true },
        () => releaseReservation(team.id, m.profile.id), 'Vaga liberada.', 'release')) : null))));
}

function membersPanel(active, isCaptain, godOnly) {
  const godClass = godOnly ? ' is-god' : '';
  const godNote = godOnly ? ` ${GOD_CONFIRM}` : '';
  const others = active.filter((m) => m.profile.id !== me.id && m.role !== 'captain');
  const rows = others.map((m) => {
    const name = `@${m.profile.username}`;
    const actions = [];
    if (isCaptain) {
      actions.push(m.role === 'vice'
        ? button('Tirar vice', `btn--ghost${godClass}`, () => act(() => setVice(team.id, m.profile.id, false), `${name} voltou a jogador.`, 'unset-vice'))
        : button('Tornar vice', `btn--secondary${godClass}`, () => act(() => setVice(team.id, m.profile.id, true), `${name} agora é vice.`, 'set-vice')));
      actions.push(button('Passar capitania', `btn--ghost${godClass}`, () => confirmAndAct(
        { title: 'Passar capitania', message: `${name} vira capitão e ${godOnly ? 'o capitão atual' : 'você'} passa a jogador. Só o novo capitão pode desfazer.${godNote}`, confirmLabel: 'Passar capitania', danger: true },
        () => transferCaptaincy(team.id, m.profile.id), 'Capitania transferida.', 'transfer')));
    }
    if (isCaptain || m.role === 'player') {
      actions.push(button('Remover', `btn--ghost${godClass}`, () => confirmAndAct(
        { title: 'Remover jogador', message: `Remover ${name} do ${team.name}?${godNote}`, confirmLabel: 'Remover', danger: true },
        () => removePlayer(team.id, m.profile.id), `${name} removido.`, 'remove')));
    }
    const role = isOpen(m.refuse_until)
      ? `${ROLE_LABELS[m.role]} · pode recusar até ${formatDeadline(m.refuse_until)}`
      : ROLE_LABELS[m.role];
    return h('li', { class: 'manage-row' },
      h('div', {}, playerLabel(m.profile), h('small', { class: 'field-hint' }, role)),
      h('div', { class: 'manage-row__actions' }, actions));
  });
  return h('div', { class: 'panel stack' },
    h('h2', {}, 'Elenco'),
    rows.length ? h('ul', { class: 'manage-list' }, rows) : h('p', { class: 'muted' }, 'Ninguém além de você ainda.'));
}

function editPanel() {
  const form = h('form', { class: 'stack', novalidate: true },
    teamFieldset(team, regions, { lockModality: true }),
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Salvar time'));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const values = readTeam(form);
    const errors = validateTeam(values);
    if (!isEmpty(errors)) return showFieldErrors(form, errors);
    await withBusy(form, async () => {
      await updateTeam(team.id, values);
      showToast('Time atualizado!', 'success');
      await reload();
    }, 'team-save');
  });
  const picker = createCrestPicker({
    hasCrest: Boolean(team.crest_url),
    onReady: async (blob) => {
      await uploadTeamCrest(team.id, blob);
      showToast('Escudo atualizado!', 'success');
      await reload();
    },
    onClear: async () => {
      await clearTeamCrest(team.id);
      showToast('Usando o escudo gerado.', 'success');
      await reload();
    },
  });
  return h('div', { class: 'panel stack' },
    h('h2', {}, 'Editar time'),
    h('div', { class: 'team-hero' }, renderTeamCrest(team, { size: 'md' }), picker),
    form);
}

function confirmTypedName(name, godOnly = false) {
  return new Promise((resolve) => {
    const input = h('input', { id: 'f-confirm-name', autocomplete: 'off' });
    const ok = h('button', { class: 'btn btn--danger', value: 'ok', disabled: true }, 'Dissolver');
    input.addEventListener('input', () => { ok.disabled = input.value.trim() !== name; });
    const dialog = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog', class: 'stack' },
        h('h2', { class: 'dialog__title' }, 'Dissolver time'),
        h('div', { class: 'field' }, h('label', { for: 'f-confirm-name' }, godOnly ? `Digite ${name} para confirmar. ${GOD_CONFIRM}` : `Digite ${name} para confirmar`), input),
        h('div', { class: 'dialog__actions' },
          h('button', { class: 'btn btn--ghost', value: 'cancel' }, 'Cancelar'),
          ok)));
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'ok' && input.value.trim() === name);
      dialog.remove();
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

function dangerPanel(godOnly) {
  return h('div', { class: 'panel stack' },
    h('h2', {}, 'Dissolver time'),
    h('p', { class: 'muted' }, 'O time some da lista, o elenco é avisado e os convites param de funcionar. Não dá para desfazer.'),
    button('Dissolver time', godOnly ? 'btn--danger is-god' : 'btn--danger', async () => {
      if (!(await confirmTypedName(team.name, godOnly))) return;
      try {
        await dissolveTeam(team.id);
        window.location.replace('/app/times.html?dissolvido=1');
      } catch (err) {
        notifyError(err, 'dissolve');
      }
    }));
}

async function manageSection({ active, reserved, isCaptain, godOnly, godOutsider }) {
  // Convites, pedidos e vagas guardadas leem por is_team_staff: o master que não é do time veria tudo vazio.
  const [requests, invites] = godOutsider ? [[], []] : await Promise.all([getTeamRequests(team.id), getTeamInvites(team.id)]);
  return h('section', { class: 'stack' },
    includePanel(),
    godOutsider ? null : invitesPanel(invites),
    godOutsider ? null : requestsPanel(requests),
    !godOutsider && reserved.length ? reservedPanel(reserved, isCaptain) : null,
    membersPanel(active, isCaptain, godOnly),
    editPanel(),
    isCaptain ? dangerPanel(godOnly) : null);
}

async function render() {
  const members = await getTeamMembers(team.id);
  const active = members.filter((m) => m.status === 'active' && m.profile);
  const reserved = members.filter((m) => m.status === 'reserved' && m.profile);
  const mine = active.find((m) => m.profile.id === me.id) ?? null;
  const godOnly = god && mine?.role !== 'captain';
  // Master de fora do time (nem capitão nem vice): sem leitura de convites/pedidos/vagas por RLS.
  const godOutsider = god && !['captain', 'vice'].includes(mine?.role);
  const isCaptain = mine?.role === 'captain' || godOnly;
  const isStaff = isCaptain || mine?.role === 'vice';
  const modality = MODALITIES[team.modality];
  document.title = `${team.name} · VarzeaPro`;

  const top = [heroSection(active, mine, modality), await viewerSection(mine)].filter(Boolean);
  const rosterPanel = rosterSection(active, modality);
  if (!isStaff) {
    root.replaceChildren(...top, rosterPanel);
    return;
  }

  const managePanel = await manageSection({ active, reserved, isCaptain, godOnly, godOutsider });
  const tabs = [['elenco', 'Elenco', rosterPanel], ['gestao', 'Gestão', managePanel]];
  const tabButtons = tabs.map(([id, label, panel]) => {
    panel.id = `panel-${id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `tab-${id}`);
    const tab = h('button', { type: 'button', role: 'tab', id: `tab-${id}`, 'aria-controls': `panel-${id}` }, label);
    tab.addEventListener('click', () => select(id));
    return tab;
  });
  function select(id) {
    tabs.forEach(([tabId, , panel], i) => {
      const on = tabId === id;
      tabButtons[i].setAttribute('aria-selected', String(on));
      panel.hidden = !on;
    });
    history.replaceState(null, '', window.location.pathname + window.location.search + (id === 'gestao' ? '#gestao' : ''));
  }
  root.replaceChildren(...top, h('div', { class: 'tabs', role: 'tablist' }, tabButtons), rosterPanel, managePanel);
  select(window.location.hash === '#gestao' ? 'gestao' : 'elenco');
}

if (!team) {
  document.title = 'Time não encontrado · VarzeaPro';
  root.replaceChildren(h('div', { class: 'panel stack' },
    h('h1', {}, 'Time não encontrado'),
    h('p', { class: 'muted' }, 'O link pode estar errado ou o time foi dissolvido.'),
    h('a', { class: 'btn btn--secondary', href: '/app/times.html' }, 'Ver times')));
} else {
  await render();
  const params = new URLSearchParams(window.location.search);
  if (params.get('novo') === '1') showToast('Time criado! Agora chame a galera pelo link de convite.', 'success', 6000);
  if (params.get('entrou') === '1') showToast(`Bem-vindo ao ${team.name}!`, 'success', 6000);
  if (params.has('novo') || params.has('entrou')) {
    history.replaceState(null, '', `/app/time.html?t=${encodeURIComponent(team.slug)}${window.location.hash}`);
  }
}
