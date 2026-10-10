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
