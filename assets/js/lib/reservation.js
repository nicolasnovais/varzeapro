// Regras de reserva usadas pelas telas. O banco aplica as mesmas em public.cancel_reservation e
// public.answer_reservation (0008). Mantenha as duas iguais.
export const CANCEL_LIMIT_HOURS = 24;
export const GUEST_LIMIT = 10;

export const PAYMENT_MODES = {
  each: 'Cada um paga o seu',
  captain: 'O capitão paga o total',
};

export const STATUS_LABELS = {
  pending: 'Aguardando o dono',
  confirmed: 'Confirmada',
  rejected: 'Recusada',
  cancelled_team: 'Cancelada pelo time',
  cancelled_owner: 'Cancelada pelo dono',
  no_show: 'Não compareceu',
  completed: 'Concluída',
};

const HOUR_MS = 3600000;
// America/Sao_Paulo não tem horário de verão desde 2019.
const SP_OFFSET_MS = -3 * HOUR_MS;
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function isOpenReservation(r, now = new Date()) {
  const t = now.getTime();
  if (r.status === 'pending') return Date.parse(r.starts_at) > t;
  if (r.status === 'confirmed') return Date.parse(r.ends_at) > t;
  return false;
}

export function teamCancelState(r, now = new Date(), { god = false } = {}) {
  if (!isOpenReservation(r, now)) return 'closed';
  if (!god && r.status === 'confirmed' && Date.parse(r.starts_at) - now.getTime() < CANCEL_LIMIT_HOURS * HOUR_MS) return 'too_late';
  return 'ok';
}

export function canAnswer(r, now = new Date()) {
  return r.status === 'pending' && Date.parse(r.starts_at) > now.getTime();
}

const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad(d.getUTCHours())}h${pad(d.getUTCMinutes())}`;

export function formatTimeRange(startsAt, minutes) {
  const start = new Date(Date.parse(startsAt) + SP_OFFSET_MS);
  const end = new Date(start.getTime() + minutes * 60000);
  return `${hhmm(start)}–${hhmm(end)}`;
}

export function formatSlot(startsAt, minutes) {
  const start = new Date(Date.parse(startsAt) + SP_OFFSET_MS);
  return `${WEEKDAYS[start.getUTCDay()]}, ${pad(start.getUTCDate())}/${pad(start.getUTCMonth() + 1)} · ${formatTimeRange(startsAt, minutes)}`;
}
