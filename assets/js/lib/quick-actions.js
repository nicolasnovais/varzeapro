// Ações da folha do botão central. Fases futuras só acrescentam itens a esta lista.
import { teamHref } from './url.js';

const isStaff = (membership) => Boolean(membership?.team) && ['captain', 'vice'].includes(membership.role);

const QUICK_ACTIONS = [
  { id: 'book-court', label: 'Reservar quadra', icon: 'court', href: () => '/app/quadras.html', visible: ({ membership }) => isStaff(membership) },
  { id: 'search-court', label: 'Buscar quadra', icon: 'search', href: () => '/app/quadras.html', visible: ({ membership }) => !isStaff(membership) },
  {
    id: 'create-team', label: 'Criar time', icon: 'shield',
    href: () => '/app/time-novo.html', visible: ({ membership }) => !membership?.team,
  },
  {
    id: 'invite', label: 'Convidar parça', icon: 'invite',
    href: ({ membership }) => `${teamHref(membership.team.slug)}#gestao`, visible: ({ membership }) => isStaff(membership),
  },
  { id: 'new-venue', label: 'Cadastrar local', icon: 'pin', href: () => '/app/local-novo.html', visible: () => true },
];

export function visibleActions(ctx) {
  return QUICK_ACTIONS
    .filter((action) => action.visible(ctx))
    .map(({ id, label, icon, href }) => ({ id, label, icon, href: href(ctx) }));
}
