import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { signUp, signInWithGoogle, getSession } from '../core/auth.js';
import { validateEmail, validatePassword, isEmpty } from '../lib/validate.js';
import { notifyError } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { attachPasswordHelper } from '../components/password-helper.js';

boot();

if (await getSession()) window.location.replace('/app/painel.html');

const form = document.querySelector('#signup-form');
attachPasswordHelper({ input: form.password, confirmInput: form.password2 });
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(form);
  const fullName = form.full_name.value.trim();
  const email = form.email.value.trim();
  const password = form.password.value;

  const errors = {};
  if (fullName.length < 3 || fullName.length > 80) errors.full_name = 'Informe seu nome completo (3 a 80 caracteres).';
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  const passwordError = validatePassword(password);
  if (passwordError) errors.password = passwordError;
  if (form.password2.value !== password) errors.password2 = 'As senhas não conferem.';
  if (!form.terms.checked) errors.terms = 'Você precisa aceitar os termos para continuar.';
  if (!isEmpty(errors)) return showFieldErrors(form, errors);

  await withBusy(form, async () => {
    await signUp({ email, password, fullName });
    document.querySelector('#signup-panel').replaceChildren(
      h('h1', {}, 'Confira seu e-mail'),
      h('p', {}, 'Enviamos um link de confirmação para ', h('strong', {}, email), '.'),
      h('p', { class: 'muted' }, 'Abra o link para ativar sua conta. Se não chegar em alguns minutos, olhe o spam.'),
      h('a', { class: 'btn btn--secondary btn--block', href: '/login.html' }, 'Ir para o login'));
  }, 'signup');
});

// Pelo Google, o aceite dos termos acontece no primeiro passo do onboarding.
document.querySelector('#google-btn').addEventListener('click', () => {
  signInWithGoogle('/app/onboarding.html').catch((err) => notifyError(err, 'google'));
});
