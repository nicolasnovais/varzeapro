// Força de senha e gerador. A regra que bloqueia o envio continua em validate.js (validatePassword).

export const PASSWORD_CHECKS = [
  { key: 'len', label: '8 caracteres ou mais', required: true },
  { key: 'letter', label: 'Uma letra', required: true },
  { key: 'number', label: 'Um número', required: true },
  { key: 'upper', label: 'Uma letra maiúscula', required: false },
  { key: 'symbol', label: 'Um símbolo (ex.: ! @ #)', required: false },
];

const LABELS = ['Fraca', 'Média', 'Forte', 'Muito forte'];

export function passwordStrength(pw) {
  const value = String(pw ?? '');
  const checks = {
    len: value.length >= 8,
    letter: /[a-zA-Z]/.test(value),
    number: /\d/.test(value),
    upper: /[A-Z]/.test(value),
    symbol: /[^a-zA-Z0-9]/.test(value),
  };
  if (!value) return { score: 0, label: '', checks };
  const minimum = checks.len && checks.letter && checks.number;
  let score = minimum ? 1 : 0;
  if (minimum && value.length >= 10 && (checks.upper || checks.symbol)) score = 2;
  if (minimum && value.length >= 12 && checks.upper && checks.symbol) score = 3;
  return { score, label: LABELS[score], checks };
}

// Sem 0 O o 1 l I, que confundem quem copia a senha à mão.
const LOWER = 'abcdefghijkmnpqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%&*?-_+=';
const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

const cryptoFill = (arr) => globalThis.crypto.getRandomValues(arr);

// Sorteio sem viés: descarta valores acima do maior múltiplo de max.
function randomInt(max, fill) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  do fill(buf); while (buf[0] >= limit);
  return buf[0] % max;
}

export function generatePassword(length = 16, fill = cryptoFill) {
  if (!Number.isInteger(length) || length < 8) throw new RangeError('A senha gerada precisa ter pelo menos 8 caracteres.');
  const chars = [LOWER, UPPER, DIGITS, SYMBOLS].map((set) => set[randomInt(set.length, fill)]);
  while (chars.length < length) chars.push(ALL[randomInt(ALL.length, fill)]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1, fill);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
