import { getSession, onAuthChange, isSigningOut, signOut } from './auth.js';
import { getMyProfile, getMyRoles } from './api.js';
import { h } from '../components/dom.js';

// Promessa que nunca resolve: interrompe o script da página após um redirecionamento.
export function halt() {
  return new Promise(() => {});
}

export function loginUrlWithNext() {
  return `/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
}

function renderBlocked(title, message, withLogout) {
  document.body.replaceChildren(
    h('main', { class: 'container container--narrow page' },
      h('div', { class: 'panel stack' },
        h('h1', {}, title),
        h('p', { class: 'muted' }, message),
        withLogout
          ? h('button', { class: 'btn btn--secondary btn--block', type: 'button', onclick: () => signOut() }, 'Sair')
          : h('a', { class: 'btn btn--secondary btn--block', href: '/app/painel.html' }, 'Voltar ao painel'))));
}

export async function requireAuth() {
  const session = await getSession();
  if (!session) {
    window.location.replace(loginUrlWithNext());
    return halt();
  }
  onAuthChange((event) => {
    if (event === 'SIGNED_OUT' && !isSigningOut()) window.location.replace(loginUrlWithNext());
  });
  const profile = await getMyProfile();
  if (profile.banned) {
    renderBlocked('Conta suspensa', 'Sua conta foi suspensa pela moderação. Se acha que foi engano, escreva para varzeapro.master@gmail.com.', true);
    return halt();
  }
  return { session, profile };
}

export async function requireOnboarding(profile) {
  if (!profile.onboarding_done) {
    window.location.replace('/app/onboarding.html');
    await halt();
  }
}

export async function requireRole(role) {
  const roles = await getMyRoles();
  if (!roles.some((r) => r.role === role)) {
    renderBlocked('Acesso negado', 'Você não tem permissão para ver esta página.', false);
    return halt();
  }
  return roles;
}

export async function requireAnyRole(wanted) {
  const roles = await getMyRoles();
  if (!roles.some((r) => wanted.includes(r.role))) {
    renderBlocked('Acesso negado', 'Você não tem permissão para ver esta página.', false);
    return halt();
  }
  return roles;
}
