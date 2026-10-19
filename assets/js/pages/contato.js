import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { mountAppShell } from '../components/app-shell.js';
import { requireAuth } from '../core/guard.js';
import { getMyRoles, sendContactMessage } from '../core/api.js';
import { translateError } from '../core/errors.js';
import { showToast } from '../components/toast.js';
import { validateContact, CONTACT_LIMITS } from '../lib/contact.js';

boot();
const shell = mountAppShell();
const root = document.querySelector('#content');

const { profile } = await requireAuth();
shell.setUser({ profile, roles: await getMyRoles() });

if (!profile.onboarding_done) {
  root.replaceChildren(h('section', { class: 'panel stack' },
    h('h1', {}, 'Fale com o criador'),
    h('p', { class: 'muted' }, 'Termine sua carta para falar com o criador.'),
    h('a', { class: 'btn btn--primary btn--block', href: '/app/onboarding.html' }, 'Terminar minha carta')));
} else {
  const counter = (input, max) => {
    const out = h('small', { class: 'field-hint' });
    const update = () => { out.textContent = `${input.value.length}/${max}`; };
    input.addEventListener('input', update);
    update();
    return out;
  };
  const subject = h('input', { id: 'f-subject', name: 'subject', maxlength: String(CONTACT_LIMITS.subject), autocomplete: 'off', required: true });
  const body = h('textarea', { id: 'f-body', name: 'body', rows: '6', maxlength: String(CONTACT_LIMITS.body), required: true });
  const subjectError = h('p', { class: 'field-error', role: 'alert' });
  const bodyError = h('p', { class: 'field-error', role: 'alert' });
  const submit = h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Enviar');
  const form = h('form', { class: 'stack', novalidate: true },
    h('label', { for: 'f-subject' }, 'Assunto'), subject, counter(subject, CONTACT_LIMITS.subject), subjectError,
    h('label', { for: 'f-body' }, 'Mensagem'), body, counter(body, CONTACT_LIMITS.body), bodyError,
    submit);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errors = validateContact({ subject: subject.value, body: body.value });
    subjectError.textContent = errors.subject ?? '';
    bodyError.textContent = errors.body ?? '';
    if (errors.subject || errors.body) return;
    submit.disabled = true;
    try {
      await sendContactMessage({ subject: subject.value.trim(), body: body.value.trim() });
      showToast('Mensagem enviada! O Nicolas recebe no e-mail.', 'success');
      form.reset();
      subject.dispatchEvent(new Event('input'));
      body.dispatchEvent(new Event('input'));
    } catch (err) {
      console.error('[VarzeaPro:contact]', err);
      bodyError.textContent = translateError(err);
    } finally {
      submit.disabled = false;
    }
  });
  root.replaceChildren(h('section', { class: 'panel stack' },
    h('h1', {}, 'Fale com o criador'),
    h('p', { class: 'muted' }, `Ideia, crítica ou parceria: a mensagem chega no e-mail do Nicolas. Até ${CONTACT_LIMITS.perDay} mensagens por dia.`),
    form));
}
