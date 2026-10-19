import { h } from '../components/dom.js';
import { getSession } from '../core/auth.js';
import { getFounderCard } from '../core/api.js';

// Página pública. Quem está logado vê "Voltar ao app"; visitante vê Entrar e Criar minha carta,
// e o botão de contato leva ao login com retorno para o contato.
const actions = document.querySelector('#about-actions');
const cta = document.querySelector('#contact-cta');

const session = await getSession().catch(() => null);
if (session) {
  actions.replaceChildren(h('a', { class: 'btn btn--secondary btn--sm', href: '/app/painel.html' }, 'Voltar ao app'));
} else {
  actions.replaceChildren(
    h('a', { class: 'btn btn--ghost btn--sm', href: '/login.html' }, 'Entrar'),
    h('a', { class: 'btn btn--primary btn--sm', href: '/cadastro.html' }, 'Criar minha carta'));
  cta.href = `/login.html?next=${encodeURIComponent('/app/contato.html')}`;
}

try {
  const founder = await getFounderCard();
  if (founder?.avatar_url) document.querySelector('#founder-photo').src = founder.avatar_url;
} catch (err) {
  console.error('[VarzeaPro:founder]', err);
}
