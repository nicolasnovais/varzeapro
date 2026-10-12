// Validações de formulário. O banco repete as regras críticas;
// aqui elas existem para dar resposta imediata ao usuário.
import {
  ATTR_KEYS, ATTR_MIN, ATTR_MAX, CAP, POSITIONS, FOOT_LABELS, attrSum, computeOverall,
} from './overall.js';
import { MODALITIES } from './team.js';

export const RESERVED_USERNAMES = ['admin', 'master', 'varzeapro', 'suporte', 'moderador', 'root'];
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function normalizeUsername(raw) {
  return String(raw ?? '').trim().toLowerCase().replace(/^@/, '');
}

export function validateUsername(raw) {
  const username = normalizeUsername(raw);
  if (!USERNAME_RE.test(username)) return 'Use de 3 a 20 caracteres: letras minúsculas, números ou _.';
  if (RESERVED_USERNAMES.includes(username)) return 'Esse nome de usuário é reservado.';
  return null;
}

export function validatePassword(pw) {
  const value = String(pw ?? '');
  if (value.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (!/[a-zA-Z]/.test(value) || !/\d/.test(value)) return 'A senha precisa ter pelo menos uma letra e um número.';
  return null;
}

export function validateEmail(email) {
  return EMAIL_RE.test(String(email ?? '').trim()) ? null : 'Informe um e-mail válido.';
}

function toIsoDate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function validateBirthDate(value, today) {
  if (!value) return 'A data de nascimento é obrigatória.';
  const match = DATE_RE.exec(value);
  if (!match) return 'Data inválida.';
  const [, y, m, d] = match.map(Number);
  const parsed = new Date(y, m - 1, d);
  if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d || y < 1940) {
    return 'Data inválida.';
  }
  if (value > toIsoDate(today)) return 'A data não pode estar no futuro.';
  return null;
}

const lengthBetween = (value, min, max) => {
  const len = String(value ?? '').trim().length;
  return len >= min && len <= max;
};

export function validateShirtNumber(n) {
  if (n == null) return null;
  return Number.isInteger(n) && n >= 1 && n <= 99 ? null : 'O número da camisa vai de 1 a 99.';
}

export function validateBasics(values, today = new Date()) {
  const errors = {};
  const usernameError = validateUsername(values.username);
  if (usernameError) errors.username = usernameError;
  if (!lengthBetween(values.full_name, 3, 80)) errors.full_name = 'Informe seu nome completo (3 a 80 caracteres).';
  if (!lengthBetween(values.nickname, 2, 20)) errors.nickname = 'O apelido da carta precisa ter de 2 a 20 caracteres.';
  const birthError = validateBirthDate(values.birth_date, today);
  if (birthError) errors.birth_date = birthError;
  if (!values.region_id) errors.region_id = 'Escolha sua cidade.';
  if (values.neighborhood && !lengthBetween(values.neighborhood, 1, 60)) errors.neighborhood = 'Use até 60 caracteres.';
  if (values.height_cm != null && !(Number.isInteger(values.height_cm) && values.height_cm >= 120 && values.height_cm <= 230)) {
    errors.height_cm = 'Altura entre 120 e 230 cm.';
  }
  if (values.bio && String(values.bio).length > 160) errors.bio = 'A bio tem limite de 160 caracteres.';
  const shirtError = validateShirtNumber(values.shirt_number);
  if (shirtError) errors.shirt_number = shirtError;
  return errors;
}

export function validatePositionFoot({ position, foot }) {
  const errors = {};
  if (!POSITIONS.includes(position)) errors.position = 'Escolha sua posição.';
  if (!(foot in FOOT_LABELS)) errors.foot = 'Escolha seu pé dominante.';
  return errors;
}

export function validateAttributes(position, attrs) {
  for (const key of ATTR_KEYS) {
    const value = attrs[key];
    if (!Number.isInteger(value) || value < ATTR_MIN || value > ATTR_MAX) {
      return 'Cada atributo precisa estar entre 1 e 99.';
    }
  }
  const sum = attrSum(attrs);
  if (sum > CAP.sum) return `A soma dos atributos é ${sum}; o máximo é ${CAP.sum}.`;
  const overall = computeOverall(position, attrs);
  if (overall > CAP.overall) return `Seu overall ficou ${overall}; o máximo inicial é ${CAP.overall}.`;
  return null;
}

export function isEmpty(errors) {
  return Object.keys(errors).length === 0;
}

const TAG_RE = /^[A-Z]{3}$/;
const COLOR_RE = /^#[0-9A-F]{6}$/;

export function validateTeam(values, today = new Date()) {
  const errors = {};
  const year = today.getFullYear();
  if (!lengthBetween(values.name, 3, 40)) errors.name = 'O nome do time precisa ter de 3 a 40 caracteres.';
  if (!TAG_RE.test(String(values.tag ?? ''))) errors.tag = 'A sigla tem 3 letras sem acento (ex.: COR).';
  if (!Object.hasOwn(MODALITIES, values.modality ?? '')) errors.modality = 'Escolha a modalidade.';
  if (!values.region_id) errors.region_id = 'Escolha a cidade.';
  if (values.neighborhood && String(values.neighborhood).trim().length > 60) errors.neighborhood = 'Use até 60 caracteres.';
  if (values.founded_year != null
      && !(Number.isInteger(values.founded_year) && values.founded_year >= 1900 && values.founded_year <= year)) {
    errors.founded_year = `Informe um ano entre 1900 e ${year}.`;
  }
  if (!COLOR_RE.test(String(values.color_primary ?? ''))) errors.color_primary = 'Escolha uma cor válida.';
  if (!COLOR_RE.test(String(values.color_secondary ?? ''))) errors.color_secondary = 'Escolha uma cor válida.';
  return errors;
}
