// Missões de onboarding: calculadas do perfil e do time, sem tabela nova. Não dão XP nem moedas.
const DAY_MS = 24 * 60 * 60 * 1000;
export const BADGE_DAYS = 7;

const filled = (value) => (typeof value === 'string' ? value.trim() !== '' : value != null);

const MISSIONS = [
  {
    id: 'photo', title: 'Coloque foto ou avatar na carta', href: '/app/perfil.html#foto',
    check: ({ profile }) => filled(profile.avatar_url),
  },
  {
    id: 'shirt', title: 'Escolha seu número da camisa', href: '/app/perfil.html#profile-form',
    check: ({ profile }) => profile.shirt_number != null,
  },
  {
    id: 'about', title: 'Conte quem você é', href: '/app/perfil.html#profile-form',
    check: ({ profile }) => filled(profile.bio) && filled(profile.neighborhood),
  },
  {
    id: 'team', title: 'Entre ou crie um time', href: '/app/times.html',
    check: ({ membership }) => Boolean(membership?.team),
  },
  {
    // Sem link: a página abre o fluxo de instalação.
    id: 'install', title: 'Instale o app', href: null,
    check: ({ isStandalone }) => Boolean(isStandalone),
  },
];

export function getMissions(ctx) {
  return MISSIONS.map(({ id, title, href, check }) => ({ id, title, href, done: check(ctx) }));
}

export function missionProgress(list) {
  const done = list.filter((m) => m.done).length;
  return { done, total: list.length, complete: done === list.length };
}

// doneAt: momento (ms) em que tudo ficou completo, ou null se ainda não foi gravado.
export function showCompleteBadge(doneAt, now = Date.now()) {
  return doneAt == null || now - doneAt < BADGE_DAYS * DAY_MS;
}
