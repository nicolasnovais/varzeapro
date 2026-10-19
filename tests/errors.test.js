import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translateError, MESSAGES } from '../assets/js/core/errors.js';

test('erros de negócio VP_ do banco', () => {
  assert.equal(translateError({ message: 'VP_ATTR_CAP' }), MESSAGES.VP_ATTR_CAP);
  assert.equal(translateError(new Error('VP_IMAGE_TOO_BIG')), MESSAGES.VP_IMAGE_TOO_BIG);
  assert.equal(translateError({ code: 'P0001', message: 'VP_FORBIDDEN' }), MESSAGES.VP_FORBIDDEN);
});

test('erros de autenticação', () => {
  assert.equal(translateError({ message: 'Invalid login credentials' }), 'E-mail ou senha incorretos.');
  assert.match(translateError({ message: 'Email not confirmed' }), /Confirme seu e-mail/);
  assert.match(translateError({ message: 'User already registered' }), /Já existe uma conta/);
});

test('username duplicado', () => {
  const err = { code: '23505', message: 'duplicate key value violates unique constraint "profiles_username_key"' };
  assert.equal(translateError(err), 'Esse nome de usuário já está em uso.');
});

test('permissão, limite e rede', () => {
  assert.equal(translateError({ code: '42501', message: 'permission denied' }), MESSAGES.VP_FORBIDDEN);
  assert.equal(translateError({ message: 'new row violates row-level security policy' }), MESSAGES.VP_FORBIDDEN);
  assert.match(translateError({ status: 429, message: 'Too many' }), /Muitas tentativas/);
  assert.match(translateError(new TypeError('Failed to fetch')), /Sem conexão/);
});

test('fallback genérico', () => {
  assert.equal(translateError(null), MESSAGES.GENERIC);
  assert.equal(translateError({ message: 'qualquer coisa' }), MESSAGES.GENERIC);
});

test('erros de time da Fase 2', () => {
  assert.equal(translateError({ message: 'VP_TEAM_FULL' }), MESSAGES.VP_TEAM_FULL);
  assert.equal(translateError({ code: 'P0001', message: 'VP_NOT_TEAM_STAFF' }), 'Só o capitão ou um vice pode fazer isso.');
  assert.equal(translateError({ message: 'VP_INVITE_EXPIRED' }), 'Este convite expirou.');
  for (const key of [
    'VP_INVALID_TEAM', 'VP_TEAM_NAME_TAKEN', 'VP_ALREADY_CAPTAIN', 'VP_TARGET_IS_CAPTAIN', 'VP_ALREADY_MEMBER',
    'VP_INCLUSION_PENDING', 'VP_PLAYER_NOT_FOUND', 'VP_NOT_CAPTAIN', 'VP_NOT_MEMBER', 'VP_CAPTAIN_CANNOT_LEAVE',
    'VP_VICE_LIMIT', 'VP_REQUEST_PENDING', 'VP_REQUEST_CLOSED', 'VP_REFUSE_WINDOW_CLOSED', 'VP_INVITE_REVOKED',
    'VP_INVITE_NOT_FOUND', 'VP_TEAM_DISSOLVED',
  ]) {
    assert.ok(MESSAGES[key], `falta mensagem para ${key}`);
    assert.equal(translateError({ message: key }), MESSAGES[key]);
  }
});

test('índices únicos de times viram mensagens claras', () => {
  const dup = (index) => ({ code: '23505', message: `duplicate key value violates unique constraint "${index}"` });
  assert.equal(translateError(dup('teams_name_active')), MESSAGES.VP_TEAM_NAME_TAKEN);
  assert.equal(translateError(dup('requests_one_pending')), MESSAGES.VP_REQUEST_PENDING);
  assert.equal(translateError(dup('team_members_one_active')), MESSAGES.CONFLICT);
});

test('erros do avatar e do número da camisa', () => {
  assert.equal(translateError({ message: 'VP_SHIRT_NUMBER' }), 'O número da camisa vai de 1 a 99.');
  assert.equal(translateError({ code: 'P0001', message: 'VP_AVATAR_CONFIG' }), 'Não deu para salvar o avatar. Tente de novo.');
});

test('falha ao gerar o avatar sugere enviar foto', () => {
  assert.equal(translateError(new Error('VP_AVATAR_RENDER')), 'Não deu para gerar o avatar. Envie uma foto.');
});

test('erros de locais e quadras da Fase 3A', () => {
  for (const key of [
    'VP_INVALID_VENUE', 'VP_VENUE_NOT_FOUND', 'VP_NOT_VENUE_OWNER', 'VP_VENUE_LOCKED', 'VP_VENUE_STATE',
    'VP_VENUE_INCOMPLETE', 'VP_VENUE_DUPLICATE', 'VP_PHOTO_LIMIT', 'VP_PIX_INVALID', 'VP_NOTE_REQUIRED',
    'VP_OPERATOR_LIMIT', 'VP_OPERATOR_INVALID', 'VP_HOURS_INVALID', 'VP_PRICE_INVALID',
  ]) {
    assert.ok(MESSAGES[key], `falta mensagem para ${key}`);
    assert.equal(translateError({ message: key }), MESSAGES[key]);
  }
  const dup = { code: '23505', message: 'duplicate key value violates unique constraint "venues_address_active"' };
  assert.equal(translateError(dup), MESSAGES.VP_VENUE_DUPLICATE);
});

test('erros de reserva da Fase 3B', () => {
  for (const key of [
    'VP_VENUE_NOT_APPROVED', 'VP_SLOT_OUTSIDE_HOURS', 'VP_SLOT_UNAVAILABLE', 'VP_SLOT_TOO_SOON', 'VP_RESERVATION_CLOSED',
    'VP_CANCEL_TOO_LATE', 'VP_GUEST_LIMIT', 'VP_GUEST_IN_TEAM', 'VP_DURATION_UNAVAILABLE', 'VP_INVALID_RESERVATION',
    'VP_RESERVATION_NOT_FOUND', 'VP_GUEST_ALREADY', 'VP_GUEST_NOT_FOUND',
  ]) {
    assert.ok(MESSAGES[key], `falta mensagem para ${key}`);
    assert.equal(translateError({ message: key }), MESSAGES[key]);
  }
  const overlap = { code: '23P01', message: 'conflicting key value violates exclusion constraint "reservations_no_overlap"' };
  assert.equal(translateError(overlap), MESSAGES.VP_SLOT_UNAVAILABLE);
});

test('erro do Modo Deus', () => {
  assert.equal(translateError({ message: 'VP_INVALID_PROFILE' }), MESSAGES.VP_INVALID_PROFILE);
});

test('erros de contato e novidades', () => {
  assert.equal(translateError({ message: 'VP_CONTACT_LIMIT' }), 'Você já mandou 3 mensagens hoje. Tente amanhã.');
  assert.equal(translateError({ message: 'VP_INVALID_CONTACT' }), MESSAGES.VP_INVALID_CONTACT);
  assert.equal(translateError({ message: 'VP_RELEASE_NOT_FOUND' }), MESSAGES.VP_RELEASE_NOT_FOUND);
});
