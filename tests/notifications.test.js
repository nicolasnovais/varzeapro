import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeNotification } from '../assets/js/lib/notifications.js';

const base = { team_id: 7, team_name: 'Unidos FC', team_slug: 'unidos-fc' };
const until = new Date(2026, 9, 12, 18, 5).toISOString();

test('inclusão mostra quem incluiu, prazo e permite responder', () => {
  const d = describeNotification({ type: 'team_inclusion', payload: { ...base, actor: 'ze', refuse_until: until } });
  assert.equal(d.text, '@ze incluiu você no Unidos FC. Você pode recusar até 12/10 às 18h05.');
  assert.equal(d.href, '/app/time.html?t=unidos-fc');
  assert.equal(d.canRespond, true);
});

test('pedido de entrada leva à gestão do time', () => {
  const d = describeNotification({ type: 'team_join_request', payload: { ...base, actor: 'beto' } });
  assert.equal(d.text, '@beto pediu para entrar no Unidos FC.');
  assert.equal(d.href, '/app/time.html?t=unidos-fc#gestao');
  assert.equal(d.canRespond, false);
});

test('cada tipo conhecido tem texto próprio', () => {
  const cases = {
    team_captaincy_received: 'Você agora é o capitão do Unidos FC.',
    team_player_transferred_out: '@beto foi incluído no Vila FC. A vaga dele no Unidos FC fica guardada até 12/10 às 18h05.',
    team_reservation_released: 'O Unidos FC liberou sua vaga. Se recusar a inclusão atual, você ficará sem time.',
    team_inclusion_refused: '@beto recusou entrar no Unidos FC e voltou ao time anterior, se tinha vaga guardada.',
    team_joined_by_invite: '@beto entrou no Unidos FC pelo link de convite.',
    team_removed: 'Você foi removido do Unidos FC.',
    team_dissolved: 'O Unidos FC foi dissolvido.',
  };
  for (const [type, text] of Object.entries(cases)) {
    const payload = { ...base, player: 'beto', new_team_name: 'Vila FC', reserved_until: until };
    assert.equal(describeNotification({ type, payload }).text, text, type);
  }
});

test('textos com variação', () => {
  assert.equal(describeNotification({ type: 'team_request_answered', payload: { ...base, approved: true } }).text,
    'Seu pedido para entrar no Unidos FC foi aceito.');
  assert.equal(describeNotification({ type: 'team_request_answered', payload: { ...base, approved: false } }).text,
    'Seu pedido para entrar no Unidos FC foi recusado.');
  assert.equal(describeNotification({ type: 'team_vice_changed', payload: { ...base, is_vice: true } }).text,
    'Você agora é vice-capitão do Unidos FC.');
  assert.equal(describeNotification({ type: 'team_vice_changed', payload: { ...base, is_vice: false } }).text,
    'Você deixou de ser vice-capitão do Unidos FC.');
});

test('tipo desconhecido e payload vazio não quebram', () => {
  assert.deepEqual(describeNotification({ type: 'outro', payload: null }),
    { text: 'Você tem um novo aviso.', href: '/app/notificacoes.html', canRespond: false });
  assert.equal(describeNotification({ type: 'team_removed', payload: {} }).href, '/app/times.html');
});

test('avisos de locais levam à gestão do local', () => {
  const venue = { venue_id: 9, venue_name: 'Arena Centro', venue_slug: 'arena-centro' };
  assert.deepEqual(describeNotification({ type: 'venue_approved', payload: venue }),
    { text: 'Seu local Arena Centro foi aprovado e já aparece na busca.', href: '/app/local.html?id=9', canRespond: false });
  assert.equal(describeNotification({ type: 'venue_rejected', payload: { ...venue, note: 'Foto escura' } }).text,
    'Seu local Arena Centro precisa de ajustes: Foto escura');
  assert.equal(describeNotification({ type: 'venue_suspended', payload: { ...venue, note: 'Denúncia' } }).text,
    'Seu local Arena Centro foi suspenso: Denúncia');
  const added = describeNotification({ type: 'venue_operator_added', payload: venue });
  assert.equal(added.text, 'Você agora é operador do local Arena Centro.');
  assert.equal(added.href, '/app/quadra.html?q=arena-centro');
});

test('avisos de reserva', () => {
  const p = {
    reservation_id: 9, starts_at: '2026-10-21T22:00:00Z', minutes: 60, court_name: 'Campo 1',
    venue_id: 3, venue_name: 'Arena Teste', venue_slug: 'arena-teste', team_name: 'Unidos FC', team_slug: 'unidos-fc',
    actor: 'ze',
  };
  const slot = 'qua, 21/10 · 19h00–20h00';
  const cases = {
    reservation_requested: [p, `@ze (Unidos FC) pediu o Campo 1 do Arena Teste: ${slot}.`],
    reservation_accepted: [p, `O Arena Teste confirmou a reserva do Unidos FC: ${slot}.`],
    reservation_rejected: [{ ...p, reason: 'Gramado em obra' }, `O Arena Teste recusou a reserva do Unidos FC (${slot}): Gramado em obra`],
    reservation_expired: [p, `O pedido do Unidos FC no Arena Teste (${slot}) expirou sem resposta.`],
    reservation_guest_added: [p, `@ze colocou você na lista do Unidos FC no Arena Teste: ${slot}.`],
  };
  for (const [type, [payload, text]] of Object.entries(cases)) {
    const d = describeNotification({ type, payload });
    assert.equal(d.text, text, type);
    assert.equal(d.href, '/app/reserva.html?id=9', type);
  }
  assert.equal(describeNotification({ type: 'reservation_rejected', payload: p }).text,
    `O Arena Teste recusou a reserva do Unidos FC (${slot}).`);
  assert.equal(describeNotification({ type: 'reservation_cancelled', payload: { ...p, by: 'team' } }).text,
    `O Unidos FC cancelou a reserva de ${slot} no Arena Teste.`);
  assert.equal(describeNotification({ type: 'reservation_cancelled', payload: { ...p, by: 'owner', reason: 'Chuva' } }).text,
    `O Arena Teste cancelou a reserva do Unidos FC (${slot}): Chuva`);
});

test('reativação do local', () => {
  const d = describeNotification({ type: 'venue_reactivated', payload: { venue_id: 3, venue_name: 'Arena Teste' } });
  assert.equal(d.text, 'Seu local Arena Teste foi reativado e voltou para a busca.');
  assert.equal(d.href, '/app/local.html?id=3');
});

test('describeNotification: novidades e contato', () => {
  const news = describeNotification({ type: 'release_news', payload: { version: '2026.10.19', title: 'Bem-vindo ao VP' } });
  assert.equal(news.text, 'Novidades da versão 2026.10.19: Bem-vindo ao VP');
  assert.equal(news.href, '/app/novidades.html');
  const msg = describeNotification({ type: 'contact_message', payload: { username: 'joao', subject: 'Ideia' } });
  assert.equal(msg.text, '@joao mandou uma mensagem: Ideia');
  assert.equal(msg.href, '/app/master.html#contato');
});
