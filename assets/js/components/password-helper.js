// Medidor de força, checklist e gerador para campos de senha nova. Não bloqueia nada: quem bloqueia é validatePassword.
import { h } from './dom.js';
import { passwordStrength, generatePassword, PASSWORD_CHECKS } from '../lib/password.js';

// Usa o botão de olho do password-toggle.js, para o ícone acompanhar o estado.
function reveal(input) {
  if (!input || input.type !== 'password') return;
  const toggle = input.closest('.password-field')?.querySelector('.password-field__toggle');
  if (toggle) toggle.click();
  else input.type = 'text';
}

export function attachPasswordHelper({ input, confirmInput }) {
  const segments = [0, 1, 2, 3].map(() => h('span', { class: 'pw-meter__seg' }));
  const meter = h('div', { class: 'pw-meter', 'aria-hidden': 'true' }, segments);
  const strength = h('small', { class: 'pw-meter__label', 'aria-live': 'polite' });
  const items = PASSWORD_CHECKS.map((check) => h('li', { dataset: { key: check.key } },
    check.label, check.required ? null : h('span', { class: 'muted' }, ' (recomendado)')));
  const status = h('small', { class: 'field-hint', 'aria-live': 'polite' });
  const generate = h('button', { class: 'btn btn--secondary btn--sm', type: 'button' }, 'Gerar senha forte');
  const copy = h('button', { class: 'btn btn--ghost btn--sm', type: 'button', hidden: true }, 'Copiar');

  const update = () => {
    const { score, label, checks } = passwordStrength(input.value);
    const lit = input.value ? score + 1 : 0;
    meter.dataset.score = String(score);
    segments.forEach((segment, i) => segment.classList.toggle('is-on', i < lit));
    strength.textContent = label ? `Força: ${label}` : '';
    items.forEach((li) => li.classList.toggle('is-ok', checks[li.dataset.key]));
  };

  generate.addEventListener('click', () => {
    const password = generatePassword();
    for (const field of [input, confirmInput]) {
      if (!field) continue;
      field.value = password;
      reveal(field);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    copy.hidden = false;
    status.textContent = 'Senha gerada. Guarde num lugar seguro antes de continuar.';
  });

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      status.textContent = 'Senha copiada.';
    } catch {
      status.textContent = 'Copie manualmente.';
    }
  });

  input.addEventListener('input', update);
  update();

  const helper = h('div', { class: 'pw-helper' },
    meter, strength,
    h('ul', { class: 'pw-checks' }, items),
    h('div', { class: 'pw-helper__actions' }, generate, copy),
    status);
  const field = input.closest('.field');
  field.insertBefore(helper, field.querySelector('.field-error'));
  return { update };
}
