// Itens da bottom nav e do rail, e qual deles fica ativo em cada página.
export const NAV_ITEMS = [
  { id: 'home', label: 'Início', icon: 'home', href: '/app/painel.html' },
  { id: 'teams', label: 'Times', icon: 'shield', href: '/app/times.html' },
  { id: 'courts', label: 'Quadras', icon: 'court', href: '/app/quadras.html' },
  { id: 'profile', label: 'Perfil', icon: 'user', href: '/app/perfil.html' },
];

const SECTIONS = [
  ['home', ['/app/painel.html']],
  ['teams', ['/app/times.html', '/app/time.html', '/app/time-novo.html', '/time/']],
  ['courts', ['/app/quadras.html', '/app/quadra.html', '/app/local.html', '/app/local-novo.html', '/app/reserva.html', '/quadra/']],
  ['profile', ['/app/perfil.html']],
];

export function navSection(pathname) {
  for (const [id, paths] of SECTIONS) {
    if (paths.some((p) => (p.endsWith('/') ? pathname.startsWith(p) : pathname === p))) return id;
  }
  return null;
}
