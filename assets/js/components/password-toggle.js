// Adiciona o botão de olho para mostrar ou esconder a senha em todo input[type=password].
const SVG_NS = 'http://www.w3.org/2000/svg';

const ICONS = {
  show: ['M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  hide: ['M17.94 17.94A10.07 10.07 0 0 1 12 19c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94',
    'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19', 'M14.12 14.12a3 3 0 1 1-4.24-4.24',
    'M1 1l22 22'],
};

function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

function enhance(input) {
  if (input.dataset.passwordToggle) return;
  input.dataset.passwordToggle = 'on';

  const wrapper = document.createElement('div');
  wrapper.className = 'password-field';
  input.replaceWith(wrapper);
  wrapper.append(input);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'password-field__toggle';
  const render = () => {
    const visible = input.type === 'text';
    button.setAttribute('aria-label', visible ? 'Esconder senha' : 'Mostrar senha');
    button.setAttribute('aria-pressed', String(visible));
    button.replaceChildren(icon(visible ? 'hide' : 'show'));
  };
  button.addEventListener('click', () => {
    input.type = input.type === 'password' ? 'text' : 'password';
    render();
    input.focus();
  });
  render();
  wrapper.append(button);
}

export function enhancePasswordFields(root = document) {
  root.querySelectorAll('input[type="password"]').forEach(enhance);
}
