// Modo Deus: o master não banido passa por cima das regras de permissão. O banco aplica a mesma
// regra em public.vp_is_god (0010). Mantenha as duas iguais.
export const GOD_CONFIRM = 'Você está usando o Modo Deus.';

// Reserva em nome do time: o caminho normal (requestReservation) vale quando o master é capitão ou vice
// do time escolhido (que é o próprio) e o horário respeita a antecedência de 1 h. Fora disso usa o Modo Deus,
// para a auditoria só marcar como Deus o que de fato passou por cima das regras.
export function useGodBooking({ selectedTeamId, ownTeamId, ownStaff, startsAt, now = Date.now(), minLeadMinutes = 60 }) {
  const own = ownTeamId != null && Number(selectedTeamId) === Number(ownTeamId) && Boolean(ownStaff);
  const leadOk = new Date(startsAt).getTime() - now >= minLeadMinutes * 60000;
  return !(own && leadOk);
}

export function isGod(roles = [], profile = null) {
  return !profile?.banned && (roles ?? []).some((r) => r.role === 'master');
}
