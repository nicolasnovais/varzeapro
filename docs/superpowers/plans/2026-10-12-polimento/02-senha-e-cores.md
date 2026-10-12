# Fase 2.5 · Parte 2: senha e cores do time (Tarefas 5 e 6)

Leia antes `00-overview.md` (Global Constraints e Esclarecimentos). Estas tarefas não dependem da migração `0006` e vão para a `main` normalmente.

---

### Task 5: Auxílio de criação de senha

**Files:**
- Create: `assets/js/components/password-helper.js`
- Modify: `assets/css/components.css` (acrescentar no fim o bloco "Auxílio de senha")
- Modify: `cadastro.html`, `nova-senha.html`, `app/perfil.html` (remover a dica fixa de senha)
- Modify: `assets/js/pages/cadastro.js`, `assets/js/pages/nova-senha.js`, `assets/js/pages/perfil.js`

**Interfaces:**
- Consumes: `passwordStrength`, `generatePassword`, `PASSWORD_CHECKS` (Tarefa 3); `h` de `components/dom.js`; o botão `.password-field__toggle` que `password-toggle.js` cria dentro de `.password-field` (chamado por `boot()`).
- Produces: `attachPasswordHelper({ input: HTMLInputElement, confirmInput?: HTMLInputElement }): { update(): void }`. Insere o auxílio dentro do `.field` do `input`, logo antes do `.field-error`.

- [ ] **Step 1: Criar o componente**

`assets/js/components/password-helper.js`:

```js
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
```

- [ ] **Step 2: CSS**

No fim de `assets/css/components.css`:

```css
/* Auxílio de senha */
.pw-helper { display: grid; gap: var(--s-2); margin-top: var(--s-2); }
.pw-meter { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
.pw-meter__seg { height: 6px; border-radius: 3px; background: var(--surface-2); }
.pw-meter[data-score='0'] .is-on { background: var(--danger); }
.pw-meter[data-score='1'] .is-on { background: var(--gold); }
.pw-meter[data-score='2'] .is-on { background: var(--neon-dim); }
.pw-meter[data-score='3'] .is-on { background: var(--neon); }
.pw-meter__label { color: var(--text-2); font-size: .8rem; }
.pw-meter__label:empty { display: none; }
.pw-checks { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; font-size: .8rem; color: var(--text-2); }
.pw-checks li::before { content: '○'; display: inline-block; width: 1.3em; }
.pw-checks li.is-ok { color: var(--text); }
.pw-checks li.is-ok::before { content: '✓'; color: var(--neon); }
.pw-helper__actions { display: flex; flex-wrap: wrap; gap: var(--s-2); }
```

- [ ] **Step 3: Tirar a dica fixa dos três HTML**

Em `cadastro.html`, `nova-senha.html` e `app/perfil.html`, apague a linha (o checklist novo a substitui):

```html
<small class="field-hint">Pelo menos 8 caracteres, com letra e número.</small>
```

Run: `git grep -n "Pelo menos 8 caracteres, com letra" -- "*.html"`
Expected: nenhuma linha.

- [ ] **Step 4: Ligar nas páginas**

`assets/js/pages/cadastro.js`: acrescente o import e a chamada logo depois de `const form = document.querySelector('#signup-form');`:

```js
import { attachPasswordHelper } from '../components/password-helper.js';
```

```js
attachPasswordHelper({ input: form.password, confirmInput: form.password2 });
```

`assets/js/pages/nova-senha.js`: o mesmo import e, logo depois de `const form = document.querySelector('#new-password-form');`:

```js
attachPasswordHelper({ input: form.password, confirmInput: form.password2 });
```

`assets/js/pages/perfil.js`: o mesmo import; logo depois de `const passwordForm = document.querySelector('#password-form');`:

```js
const passwordHelper = attachPasswordHelper({ input: passwordForm.password, confirmInput: passwordForm.password2 });
```

e, dentro do `withBusy` da troca de senha, logo depois de `passwordForm.reset();`:

```js
    passwordHelper.update();
```

- [ ] **Step 5: Testes e conferência no navegador**

Run: `npm test`
Expected: PASS em tudo (nada de lógica nova sem teste; a lógica está em `lib/password.js`).

Run (em outro terminal): `npm run dev` e abra `http://localhost:3000/cadastro.html` a 375 px de largura.
Expected:
- abaixo de "Senha" aparecem a barra de 4 segmentos (apagada), a lista de 5 itens com "(recomendado)" nos dois últimos e o botão "Gerar senha forte";
- digitar `abcdefgh` acende 1 segmento vermelho e "Força: Fraca"; `abcdefg1` mostra "Média" e marca três itens; `Abcdefgh12!x` acende os 4 em verde neon com "Muito forte";
- "Gerar senha forte" preenche "Senha" e "Repita a senha", mostra as duas (o ícone de olho muda), mostra "Copiar" e a força "Muito forte";
- sem rolagem horizontal.

- [ ] **Step 6: Commit e entrega**

```bash
git add assets/js/components/password-helper.js assets/css/components.css cadastro.html nova-senha.html app/perfil.html assets/js/pages/cadastro.js assets/js/pages/nova-senha.js assets/js/pages/perfil.js
git commit -m "feat: add password strength meter, checklist and generator

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`. Em produção, repita a conferência do Step 5 em https://varzeapro.vercel.app/cadastro.html e confira que o console não tem erro de CSP.

---

### Task 6: Seletor de cores do time

**Files:**
- Create: `assets/js/components/color-picker.js`
- Modify: `assets/js/components/team-form.js` (imports e o bloco das cores)
- Modify: `assets/css/components.css` (remove `.color-pair` e `.field input[type='color']`; acrescenta o bloco "Seletor de cores")

**Interfaces:**
- Consumes: `TEAM_PALETTE`, `TEAM_COLOR_PAIRS`, `normalizeColor`, `DEFAULT_COLORS` de `lib/team.js` (Tarefa 1).
- Produces: `createColorPicker({ name: string, label: string, value: string }): { el: HTMLElement, set(color: string): void }`.
  - O valor vai num `input type=hidden` com o mesmo `name` de hoje (`color_primary`/`color_secondary`), então `readTeam` não muda.
  - Cada mudança dispara `input` (com `bubbles`) nesse campo escondido, então o `form.addEventListener('input', refresh)` de `time-novo.js` continua atualizando a prévia do escudo.
  - As cores entram por propriedades CSS (`el.style.setProperty('--swatch', cor)`), que a CSP permite. Nunca pelo atributo `style`.

- [ ] **Step 1: Criar o componente**

`assets/js/components/color-picker.js`:

```js
// Seletor de cor do time: bolinhas da paleta, "Outra cor" (seletor nativo escondido) e um campo escondido
// com o valor que o formulário lê. As cores entram por propriedade CSS, que a CSP permite.
import { h } from './dom.js';
import { TEAM_PALETTE, normalizeColor } from '../lib/team.js';

export function createColorPicker({ name, label, value }) {
  const labelId = `${name}-label`;
  const hidden = h('input', { type: 'hidden', name });
  const native = h('input', { type: 'color', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });

  const swatches = TEAM_PALETTE.map((color) => {
    const button = h('button', {
      type: 'button', class: 'swatch', 'aria-label': color.label, 'aria-pressed': 'false', dataset: { color: color.value },
    });
    button.style.setProperty('--swatch', color.value);
    button.addEventListener('click', () => set(color.value));
    return button;
  });
  const other = h('button', { type: 'button', class: 'swatch swatch--other', 'aria-label': 'Outra cor', 'aria-pressed': 'false' });
  other.addEventListener('click', () => {
    native.value = hidden.value.toLowerCase();
    try {
      native.showPicker();
    } catch {
      native.click();
    }
  });
  native.addEventListener('input', () => set(native.value));

  function set(color) {
    const next = normalizeColor(color);
    hidden.value = next;
    let inPalette = false;
    for (const button of swatches) {
      const on = button.dataset.color === next;
      button.setAttribute('aria-pressed', String(on));
      inPalette ||= on;
    }
    other.setAttribute('aria-pressed', String(!inPalette));
    if (inPalette) other.style.removeProperty('--swatch');
    else other.style.setProperty('--swatch', next);
    hidden.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const el = h('div', { class: 'field' },
    h('span', { class: 'field-label', id: labelId }, label, h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')),
    h('div', { class: 'swatches', role: 'group', 'aria-labelledby': labelId }, swatches, other),
    hidden, native,
    h('small', { class: 'field-error', 'data-error-for': name }));
  set(value);
  return { el, set };
}
```

- [ ] **Step 2: Usar no formulário de time**

Em `assets/js/components/team-form.js`, troque a linha de import de `lib/team.js` por estas duas:

```js
import { MODALITIES, DEFAULT_COLORS, TEAM_COLOR_PAIRS, normalizeTag, normalizeColor } from '../lib/team.js';
import { createColorPicker } from './color-picker.js';
```

Acrescente, antes de `export function teamFieldset`:

```js
function colorFields(t) {
  const primary = createColorPicker({ name: 'color_primary', label: 'Cor principal', value: t.color_primary ?? DEFAULT_COLORS.primary });
  const secondary = createColorPicker({ name: 'color_secondary', label: 'Cor secundária', value: t.color_secondary ?? DEFAULT_COLORS.secondary });
  const pairs = TEAM_COLOR_PAIRS.map((pair) => {
    const button = h('button', {
      type: 'button', class: 'pair', 'aria-label': pair.label,
      onclick: () => {
        primary.set(pair.primary);
        secondary.set(pair.secondary);
      },
    });
    button.style.setProperty('--pair-a', pair.primary);
    button.style.setProperty('--pair-b', pair.secondary);
    return button;
  });
  return [
    primary.el,
    secondary.el,
    h('div', { class: 'field' },
      h('span', { class: 'field-label', id: 'color-pairs-label' }, 'Combinações prontas'),
      h('div', { class: 'color-pairs', role: 'group', 'aria-labelledby': 'color-pairs-label' }, pairs)),
  ];
}
```

Dentro de `teamFieldset`, troque todo o bloco `h('div', { class: 'color-pair' }, ...)` (os dois `input type=color`) por:

```js
    colorFields(t));
```

(`h()` achata arrays de filhos, então os três elementos entram direto no `fieldset`.)

- [ ] **Step 3: CSS**

Em `assets/css/components.css`, apague as duas linhas:

```css
.color-pair { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-3); }
.field input[type='color'] { padding: 4px; height: 44px; }
```

e acrescente no fim:

```css
/* Seletor de cores */
.field-label { display: block; font-weight: 600; font-size: .9rem; margin-bottom: var(--s-1); }
.swatches { display: flex; flex-wrap: wrap; gap: var(--s-2); }
.swatch {
  width: 40px; height: 40px; padding: 0; cursor: pointer;
  border-radius: 50%; border: 2px solid var(--border);
  background: var(--swatch, transparent);
  box-shadow: inset 0 -3px 6px rgba(0, 0, 0, .35), inset 0 2px 3px rgba(255, 255, 255, .25);
}
.swatch--other { background: var(--swatch, conic-gradient(#FF4D6D, #F5C542, #00FF87, #4DA3FF, #9B5DE5, #FF4D6D)); }
.swatch[aria-pressed='true'] { outline: 3px solid var(--neon); outline-offset: 2px; }
.color-pairs { display: flex; flex-wrap: wrap; gap: var(--s-2); }
.pair {
  width: 56px; height: 34px; padding: 0; cursor: pointer;
  border-radius: 17px; border: 1px solid var(--border);
  background: linear-gradient(90deg, var(--pair-a) 50%, var(--pair-b) 50%);
  box-shadow: 0 2px 4px rgba(0, 0, 0, .4);
}
.swatch:focus-visible, .pair:focus-visible { outline: 3px solid var(--info); outline-offset: 2px; }
```

- [ ] **Step 4: Testes e conferência no navegador**

Run: `npm test`
Expected: PASS em tudo.

Run: `git grep -n "type: 'color'\|color-pair'" -- assets/js`
Expected: só a linha do `native` em `color-picker.js`.

A tela de criar time exige login. Para conferir sem login, crie `scratch-colors.html` na raiz (está no `.gitignore` desde a Tarefa 4):

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Oswald:wght@500;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
</head>
<body>
  <main class="container stack" style="padding:16px">
    <div id="preview"></div>
    <form id="f" class="stack"></form>
    <pre id="values"></pre>
  </main>
  <script type="module">
    import { teamFieldset, readTeam } from '/assets/js/components/team-form.js';
    import { renderTeamCrest } from '/assets/js/components/team-crest.js';
    const form = document.querySelector('#f');
    form.append(teamFieldset({ name: 'Teste', tag: 'VPM' }, [{ id: 1, name: 'Guarulhos', state: 'SP' }]));
    const refresh = () => {
      const values = readTeam(form);
      document.querySelector('#preview').replaceChildren(renderTeamCrest(values, { size: 'lg' }));
      document.querySelector('#values').textContent = `${values.color_primary} ${values.color_secondary}`;
    };
    form.addEventListener('input', refresh);
    refresh();
  </script>
</body>
</html>
```

Abra `http://localhost:3000/scratch-colors.html` a 375 px.
Expected:
- duas fileiras de 15 bolinhas mais o arco-íris, sem rolagem horizontal; a cor atual tem o anel neon;
- tocar numa bolinha muda o escudo da prévia e o texto com os valores (`#RRGGBB` maiúsculo);
- tocar numa combinação pronta muda as duas cores de uma vez;
- "Outra cor" abre o seletor nativo; escolher uma cor fora da paleta pinta a bolinha do arco-íris com ela e a deixa marcada.

Apague `scratch-colors.html` depois.

- [ ] **Step 5: Commit e entrega**

```bash
git add assets/js/components/color-picker.js assets/js/components/team-form.js assets/css/components.css
git commit -m "feat: replace native team color inputs with swatch picker and preset pairs

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`. Em produção (logado), abra "Criar time" e "Editar time" e confira: as bolinhas aparecem, a prévia acompanha na criação e salvar grava as cores escolhidas.
