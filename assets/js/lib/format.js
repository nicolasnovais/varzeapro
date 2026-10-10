// Datas em pt-BR para avisos e prazos. "now" é parâmetro para os testes.

const pad = (n) => String(n).padStart(2, '0');

export function formatDeadline(iso) {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} às ${pad(d.getHours())}h${pad(d.getMinutes())}`;
}

export function timeAgo(iso, now = new Date()) {
  const seconds = Math.max(0, Math.round((now - new Date(iso)) / 1000));
  if (seconds < 60) return 'agora';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return days === 1 ? 'há 1 dia' : `há ${days} dias`;
  return new Date(iso).toLocaleDateString('pt-BR');
}

export function isOpen(iso, now = new Date()) {
  return Boolean(iso) && new Date(iso) > now;
}
