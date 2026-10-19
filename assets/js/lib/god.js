// Modo Deus: o master não banido passa por cima das regras de permissão. O banco aplica a mesma
// regra em public.vp_is_god (0010). Mantenha as duas iguais.
export const GOD_CONFIRM = 'Você está usando o Modo Deus.';

export function isGod(roles = [], profile = null) {
  return !profile?.banned && (roles ?? []).some((r) => r.role === 'master');
}
