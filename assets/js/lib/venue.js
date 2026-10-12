// Regras de local e quadra compartilhadas entre telas e testes. O banco repete as críticas.

export const PRICE_OPTIONS = Array.from({ length: 10 }, (_, i) => (i + 1) * 500);
export const DURATIONS = [60, 90, 120];
export const DURATION_LABELS = { 60: '1 h', 90: '1 h 30', 120: '2 h' };
export const PIX_KEY_TYPES = { cpf: 'CPF', cnpj: 'CNPJ', email: 'E-mail', phone: 'Celular', random: 'Chave aleatória' };
export const VENUE_STATUS_LABELS = {
  draft: 'Rascunho', pending: 'Em análise', approved: 'Aprovado', rejected: 'Recusado', suspended: 'Suspenso',
};
export const PHOTO_LIMITS = { min: 2, max: 8 };
export const DUPLICATE_RADIUS_M = 100;
export const WEEKDAY_LABELS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// DDD + fixo (8 dígitos começando de 2 a 5) ou celular (9 + 8 dígitos).
const PHONE_RE = /^[1-9][1-9](?:[2-5][0-9]{7}|9[0-9]{8})$/;

export const onlyDigits = (raw) => String(raw ?? '').replace(/\D/g, '');

export function normalizeCep(raw) {
  const digits = onlyDigits(raw);
  return digits.length === 8 ? digits : null;
}

export function formatCep(cep) {
  return /^\d{8}$/.test(cep ?? '') ? `${cep.slice(0, 5)}-${cep.slice(5)}` : '';
}

export function normalizePhone(raw) {
  let digits = onlyDigits(raw);
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) digits = digits.slice(2);
  return PHONE_RE.test(digits) ? digits : null;
}

export function formatPhone(digits) {
  const d = String(digits ?? '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

function cpfOk(d) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (len) => {
    let sum = 0;
    for (let i = 0; i < len; i += 1) sum += Number(d[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

function cnpjOk(d) {
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  const dv = (len) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < len; i += 1) sum += Number(d[i]) * weights[i];
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}

// Devolve a chave no formato gravado no banco, ou null se for inválida para o tipo.
export function normalizePixKey(type, raw) {
  const value = String(raw ?? '').trim();
  switch (type) {
    case 'cpf': {
      const digits = onlyDigits(value);
      return cpfOk(digits) ? digits : null;
    }
    case 'cnpj': {
      const digits = onlyDigits(value);
      return cnpjOk(digits) ? digits : null;
    }
    case 'email': {
      const email = value.toLowerCase();
      return email.length <= 77 && EMAIL_RE.test(email) ? email : null;
    }
    case 'phone': {
      const phone = normalizePhone(value);
      return phone ? `+55${phone}` : null;
    }
    case 'random': {
      const key = value.toLowerCase();
      return UUID_RE.test(key) ? key : null;
    }
    default:
      return null;
  }
}

export function isValidPrice(cents) {
  return PRICE_OPTIONS.includes(cents);
}

export function formatCents(cents) {
  return `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`;
}

// Mesma fórmula de public.venues_near no banco. Mantenha as duas iguais.
export function haversineMeters(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function googleMapsUrl(lat, lng) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

// Mesmos requisitos de public.submit_venue. Mantenha os dois iguais.
export function venueMissing({ venue, photos = [], courts = [] }) {
  const v = venue ?? {};
  const missing = [];
  if (!v.cep || !v.street || !v.number || !v.neighborhood || !v.city || !v.state) missing.push('Endereço completo');
  if (v.lat == null || v.lng == null) missing.push('Pino no mapa');
  if (photos.length < PHOTO_LIMITS.min || photos.length > PHOTO_LIMITS.max) missing.push('De 2 a 8 fotos');
  if (!photos.some((p) => p.kind === 'facade')) missing.push('Foto da fachada');
  if (!v.phone) missing.push('Telefone');
  if (!v.pix_key || !v.pix_key_type) missing.push('Chave Pix');
  if (!courts.some((c) => c.active && c.hours > 0 && c.prices > 0)) missing.push('Uma quadra ativa com horário e preço');
  return missing;
}
