// Horários livres de uma quadra num dia. Mesma regra de public.request_reservation (Fase 3B).
// Mantenha as duas iguais.

export const SLOT_STEP = 30;
export const MIN_LEAD_MINUTES = 60;
export const GOD_LEAD_MINUTES = 1;
export const MAX_DAYS_AHEAD = 60;
// America/Sao_Paulo não tem horário de verão desde 2019.
const TZ_OFFSET = '-03:00';
const DAY_MS = 86400000;

export function toMinutes(hhmm) {
  const match = /^(\d{2}):(\d{2})/.exec(hhmm ?? '');
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function fromMinutes(total) {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function weekdayOf(date) {
  return new Date(`${date}T12:00:00${TZ_OFFSET}`).getUTCDay();
}

export function addDays(date, n) {
  return new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

export function saoPauloToday(now = new Date()) {
  return new Date(now.getTime() - 3 * 3600000).toISOString().slice(0, 10);
}

export function freeStarts({ date, minutes, hours = [], extras = [], peaks = [], busy = [], now = new Date(), minLeadMinutes = MIN_LEAD_MINUTES }) {
  const weekday = weekdayOf(date);
  const windows = [
    ...hours.filter((h) => h.weekday === weekday).map((h) => [toMinutes(h.opens), toMinutes(h.closes)]),
    ...extras.filter((e) => e.day === date).map((e) => [toMinutes(e.starts), toMinutes(e.ends)]),
  ];
  const busyMs = busy.map((b) => [Date.parse(b.starts_at), Date.parse(b.ends_at)]);
  const earliest = now.getTime() + minLeadMinutes * 60000;
  const latest = now.getTime() + MAX_DAYS_AHEAD * DAY_MS;

  const candidates = new Set();
  for (const [open, close] of windows) {
    for (let t = Math.ceil(open / SLOT_STEP) * SLOT_STEP; t + minutes <= close; t += SLOT_STEP) candidates.add(t);
  }

  return [...candidates].sort((a, b) => a - b).flatMap((t) => {
    const startMs = Date.parse(`${date}T${fromMinutes(t)}:00${TZ_OFFSET}`);
    const endMs = startMs + minutes * 60000;
    if (startMs < earliest || startMs > latest) return [];
    if (busyMs.some(([busyStart, busyEnd]) => startMs < busyEnd && busyStart < endMs)) return [];
    const isPeak = peaks.some((p) => p.weekday === weekday && toMinutes(p.starts) <= t && t < toMinutes(p.ends));
    return [{ start: fromMinutes(t), startsAt: new Date(startMs).toISOString(), endsAt: new Date(endMs).toISOString(), isPeak }];
  });
}

export function priceFor(prices, minutes, isPeak) {
  const entry = prices.find((p) => p.minutes === minutes);
  if (!entry) return null;
  return isPeak ? entry.peak_price_cents : entry.price_cents;
}

// Faixas do mesmo grupo (dia da semana ou data) não podem se sobrepor. Mesma regra do banco.
export function rangesValid(ranges) {
  const parsed = ranges.map((r) => ({ group: String(r.group), start: toMinutes(r.start), end: toMinutes(r.end) }));
  const bad = (r) => r.start == null || r.end == null || r.start % SLOT_STEP || r.end % SLOT_STEP
    || r.start >= r.end || r.end > 1440;
  if (parsed.some(bad)) return false;
  const sorted = [...parsed].sort((a, b) => a.group.localeCompare(b.group) || a.start - b.start);
  return sorted.every((r, i) => i === 0 || sorted[i - 1].group !== r.group || sorted[i - 1].end <= r.start);
}

const SHORT_WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// Rótulo dos chips de dia (agenda da quadra e reservas do local).
export function dayChipLabel(date, today) {
  if (date === today) return 'Hoje';
  if (date === addDays(today, 1)) return 'Amanhã';
  const [, month, day] = date.split('-');
  return `${SHORT_WEEKDAYS[weekdayOf(date)]} ${day}/${month}`;
}
