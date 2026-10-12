import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { waitForSession, updatePassword } from '../core/auth.js';
import { validatePassword, isEmpty } from '../lib/validate.js';
import { showToast } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { attachPasswordHelper } from '../components/password-helper.js';

boot();

const status = document.querySelector('#status');
const form = document.querySelector('#new-password-form');
attachPasswordHelper({ input: form.password, confirmInput: form.password2 });

const session = await waitForSession();
if (!session) {
  status.replaceChildren('Esse link expirou ou já foi usado. ', h('a', { href: '/recuperar-senha.html' }, 'Peça um novo.'));
} else {
  status.textContent = 'Escolha sua nova senha.';
  form.hidden = false;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(form);
  const password = form.password.value;
  const errors = {};
  const passwordError = validatePassword(password);
  if (passwordError) errors.password = passwordError;
  if (form.password2.value !== password) errors.password2 = 'As senhas não conferem.';
  if (!isEmpty(errors)) return showFieldErrors(form, errors);

  await withBusy(form, async () => {
    await updatePassword(password);
    showToast('Senha atualizada!', 'success');
    setTimeout(() => window.location.replace('/app/painel.html'), 800);
  }, 'new-password');
});
