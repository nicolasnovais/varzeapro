import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateContact, CONTACT_LIMITS } from '../assets/js/lib/contact.js';

test('validateContact: aceita assunto e mensagem dentro dos limites', () => {
  assert.deepEqual(validateContact({ subject: 'Ideia', body: 'Bora pôr placar ao vivo.' }), {});
});

test('validateContact: recusa vazio e longo demais', () => {
  assert.ok(validateContact({ subject: '   ', body: 'x' }).subject);
  assert.ok(validateContact({ subject: 'x', body: '' }).body);
  assert.ok(validateContact({ subject: 'x'.repeat(CONTACT_LIMITS.subject + 1), body: 'x' }).subject);
  assert.ok(validateContact({ subject: 'x', body: 'x'.repeat(CONTACT_LIMITS.body + 1) }).body);
});
