import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passwordStrength, generatePassword, PASSWORD_CHECKS } from '../assets/js/lib/password.js';
import { validatePassword } from '../assets/js/lib/validate.js';

const level = (pw) => passwordStrength(pw).score;

test('senha vazia não tem rótulo', () => {
  assert.deepEqual(passwordStrength(''), {
    score: 0, label: '', checks: { len: false, letter: false, number: false, upper: false, symbol: false },
  });
});

test('abaixo da regra mínima é Fraca', () => {
  for (const pw of ['abc12', 'abcdefgh', '12345678']) assert.equal(level(pw), 0, pw);
  assert.equal(passwordStrength('abcdefgh').label, 'Fraca');
});

test('regra mínima é Média, mesmo com maiúscula se tiver menos de 10', () => {
  assert.equal(level('abcdefg1'), 1);
  assert.equal(level('Abcdefg1'), 1);
  assert.equal(level('abcdefgh12'), 1);
  assert.equal(passwordStrength('abcdefg1').label, 'Média');
});

test('Forte pede 10 ou mais e maiúscula ou símbolo', () => {
  assert.equal(level('Abcdefgh12'), 2);
  assert.equal(level('abcdefgh1!'), 2);
  assert.equal(level('Abcdefgh12!'), 2);
  assert.equal(passwordStrength('Abcdefgh12').label, 'Forte');
});

test('Muito forte pede 12 ou mais e as cinco checagens', () => {
  assert.equal(level('Abcdefgh12!x'), 3);
  assert.equal(level('abcdefgh12!x'), 2);
  assert.equal(passwordStrength('Abcdefgh12!x').label, 'Muito forte');
});

test('Média ou mais é exatamente o que validatePassword aceita', () => {
  for (const pw of ['', 'abc', 'abcdefgh', '12345678', 'abcdefg1', 'Abcdefgh12!x', 'ççççççç1', 'ABCDEFG1']) {
    assert.equal(level(pw) >= 1, validatePassword(pw) === null, pw);
  }
});

test('PASSWORD_CHECKS lista as cinco checagens, três obrigatórias', () => {
  assert.deepEqual(PASSWORD_CHECKS.map((c) => c.key), ['len', 'letter', 'number', 'upper', 'symbol']);
  assert.deepEqual(PASSWORD_CHECKS.filter((c) => c.required).map((c) => c.key), ['len', 'letter', 'number']);
});

test('generatePassword: 16 caracteres, todas as classes, sem ambíguos', () => {
  for (let i = 0; i < 50; i += 1) {
    const pw = generatePassword();
    assert.equal(pw.length, 16);
    assert.match(pw, /[a-z]/);
    assert.match(pw, /[A-Z]/);
    assert.match(pw, /\d/);
    assert.match(pw, /[^a-zA-Z0-9]/);
    assert.doesNotMatch(pw, /[0Oo1lI]/);
    assert.equal(level(pw), 3);
  }
});

test('generatePassword respeita o tamanho e recusa menos de 8', () => {
  assert.equal(generatePassword(20).length, 20);
  assert.throws(() => generatePassword(6), RangeError);
});

test('generatePassword não repete em 200 tentativas', () => {
  const all = new Set(Array.from({ length: 200 }, () => generatePassword()));
  assert.equal(all.size, 200);
});

test('generatePassword usa a fonte aleatória injetada', () => {
  const zeros = (arr) => {
    arr.fill(0);
    return arr;
  };
  assert.equal(generatePassword(8, zeros), 'A2!aaaaa');
});
