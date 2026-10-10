import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { sendPasswordReset } from '../core/auth.js';
import { validateEmail } from '../lib/validate.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';

boot();

const form = document.querySelector('#reset-form');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(form);
  const email = form.email.value.trim();
  const emailError = validateEmail(email);
  if (emailError) return showFieldErrors(form, { email: emailError });

  await withBusy(form, async () => {
    await sendPasswordReset(email);
    // Mesma resposta exista ou não a conta, para não revelar quais e-mails estão cadastrados.
    document.querySelector('#reset-panel').replaceChildren(
      h('h1', {}, 'Confira seu e-mail'),
      h('p', {}, 'Se existir uma conta com esse e-mail, você vai receber um link para criar uma senha nova.'),
      h('a', { class: 'btn btn--secondary btn--block', href: '/login.html' }, 'Voltar ao login'));
  }, 'reset');
});
