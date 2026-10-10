import { boot } from '../components/boot.js';
import { signIn, signInWithGoogle, getSession } from '../core/auth.js';
import { safeNextPath } from '../lib/url.js';
import { validateEmail } from '../lib/validate.js';
import { showToast, notifyError } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';

boot();

const params = new URLSearchParams(window.location.search);
const next = safeNextPath(params.get('next'));

if (await getSession()) window.location.replace(next);
if (params.get('confirmado') === '1') showToast('E-mail confirmado! Agora é só entrar.', 'success');

const form = document.querySelector('#login-form');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(form);
  const email = form.email.value.trim();
  const password = form.password.value;
  const errors = {};
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (!password) errors.password = 'Informe sua senha.';
  if (Object.keys(errors).length) return showFieldErrors(form, errors);

  await withBusy(form, async () => {
    await signIn(email, password);
    window.location.replace(next);
  }, 'login');
});

document.querySelector('#google-btn').addEventListener('click', () => {
  signInWithGoogle(next).catch((err) => notifyError(err, 'google'));
});
