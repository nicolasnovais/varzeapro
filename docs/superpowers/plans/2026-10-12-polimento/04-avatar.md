# Fase 2.5 · Parte 4: avatar gerado (Tarefas 8 e 9)

Leia antes `00-overview.md` (Global Constraints e Esclarecimentos).

**Atenção à entrega:** estas tarefas gravam `avatar_config` e `shirt_number`. Só faça fast-forward da `main` e push se a Tarefa 7 já tiver passado do ponto de parada (migração `0006` aplicada e teste `006` com OK).

---

### Task 8: Editor de avatar e exportação da imagem

**Files:**
- Modify: `assets/js/lib/image.js` (extrai `canvasToUpload`)
- Modify: `assets/js/core/errors.js` (mensagem `VP_AVATAR_RENDER`)
- Create: `assets/js/components/avatar-maker.js`
- Modify: `assets/css/components.css` (acrescentar o bloco "Editor de avatar")
- Test: `tests/errors.test.js`

**Interfaces:**
- Consumes: `avatarTree`, `normalizeAvatarConfig`, `normalizeShirtNumber`, `randomAvatarConfig`, `AVATAR_OPTIONS`, `AVATAR_PRESETS`, `NUMBER_TEXT`, `NUMBER_FONT` (Tarefa 2); `renderSvg`, `uniqueId` (Tarefa 4); classes `.swatch`, `.swatches`, `.field-label` (Tarefa 6); `translateError`.
- Produces:
  - `canvasToUpload(canvas: HTMLCanvasElement, quality: number): Promise<Blob>` em `lib/image.js`: WebP, ou JPEG se o navegador não gerar WebP; lança `VP_IMAGE_UNREADABLE` ou `VP_IMAGE_TOO_BIG`.
  - `renderAvatarBlob(config, size = 512): Promise<Blob>`. Lança `VP_AVATAR_RENDER` se o desenho falhar.
  - `openAvatarMaker({ config, shirtNumber, teamColors, onSave }): void`.
    - `config`: o `avatar_config` salvo, ou `null`. Sem config, abre no preset 1.
    - `shirtNumber`: o número do perfil, ou `null`.
    - `teamColors`: `{ primary, secondary }` ou `null`. Sem cores, o atalho do time não aparece.
    - `onSave(blob: Blob, config): Promise<void>`. Se rejeitar, o editor continua aberto e mostra `translateError(err)`.

- [ ] **Step 1: Teste que falha (mensagem nova)**

Em `tests/errors.test.js`, acrescente no fim:

```js
test('falha ao gerar o avatar sugere enviar foto', () => {
  assert.equal(translateError(new Error('VP_AVATAR_RENDER')), 'Não deu para gerar o avatar. Envie uma foto.');
});
```

Run: `node --test tests/errors.test.js`
Expected: FAIL (cai na mensagem genérica).

- [ ] **Step 2: Mensagem e `canvasToUpload`**

`assets/js/core/errors.js`, em `MESSAGES`, depois de `VP_AVATAR_CONFIG`:

```js
  VP_AVATAR_RENDER: 'Não deu para gerar o avatar. Envie uma foto.',
```

Em `assets/js/lib/image.js`, troque o final de `processAvatar` (do `let blob = ...` até `return blob;`) por `return canvasToUpload(canvas, 0.85);` e acrescente a função logo antes de `processAvatar`:

```js
// Exporta o canvas como WebP. Safari antigo não gera WebP e devolve PNG; nesse caso usamos JPEG.
export async function canvasToUpload(canvas, quality) {
  let blob = await toBlob(canvas, 'image/webp', quality);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', quality);
  if (!blob) throw new Error('VP_IMAGE_UNREADABLE');
  if (blob.size > UPLOAD_MAX_BYTES) throw new Error('VP_IMAGE_TOO_BIG');
  return blob;
}
```

Run: `npm test`
Expected: PASS em tudo.

- [ ] **Step 3: Criar o editor**

`assets/js/components/avatar-maker.js`:

```js
// Editor do avatar gerado: galeria de prontos, ajustes, prévia ao vivo e exportação para upload.
import { h } from './dom.js';
import { renderSvg, uniqueId } from './svg.js';
import {
  AVATAR_OPTIONS, AVATAR_PRESETS, NUMBER_TEXT, NUMBER_FONT,
  avatarTree, normalizeAvatarConfig, normalizeShirtNumber, randomAvatarConfig,
} from '../lib/avatar.js';
import { AVATAR_MAX, canvasToUpload } from '../lib/image.js';
import { translateError } from '../core/errors.js';

const avatarEl = (config, options = {}) => renderSvg(avatarTree(config, { idPrefix: uniqueId('av'), ...options }));

// Um SVG usado como imagem não carrega fontes externas, então o número é escrito pelo canvas, já com o Oswald.
async function drawNumber(ctx, config, scale) {
  const font = `700 ${NUMBER_TEXT.size * scale}px ${NUMBER_FONT}`;
  try {
    await document.fonts.load(font);
  } catch {
    // Sem a fonte, o canvas usa a reserva da lista.
  }
  const text = String(config.number);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#000000';
  ctx.fillText(text, (NUMBER_TEXT.x + 1) * scale, (NUMBER_TEXT.y + 1) * scale);
  ctx.globalAlpha = 1;
  ctx.fillStyle = config.trim;
  ctx.fillText(text, NUMBER_TEXT.x * scale, NUMBER_TEXT.y * scale);
}

export async function renderAvatarBlob(config, size = AVATAR_MAX) {
  const c = normalizeAvatarConfig(config);
  const svg = avatarEl(c, { withNumber: false });
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, size, size);
    if (c.number) await drawNumber(ctx, c, size / 120);
    return await canvasToUpload(canvas, 0.9);
  } catch (err) {
    if (/^VP_/.test(err?.message ?? '')) throw err;
    console.error('[VarzeaPro:avatar-render]', err);
    throw new Error('VP_AVATAR_RENDER');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function openAvatarMaker({ config, shirtNumber, teamColors, onSave }) {
  const initial = normalizeAvatarConfig(config ?? AVATAR_PRESETS[0]);
  const startNumber = normalizeShirtNumber(shirtNumber) ?? initial.number;
  let current = initial;

  const preview = h('div', { class: 'avatar-maker__preview' });
  const numberInput = h('input', {
    id: 'f-avatar-number', type: 'number', inputmode: 'numeric', min: '1', max: '99', value: startNumber ?? '',
  });
  const status = h('small', { class: 'field-hint', 'aria-live': 'polite' });
  const refreshers = [];

  // O número sempre vem do campo, então presets e "Aleatório" não apagam o que o jogador digitou.
  const apply = (next) => {
    current = normalizeAvatarConfig({ ...next, number: normalizeShirtNumber(numberInput.value) });
    preview.replaceChildren(avatarEl(current));
    refreshers.forEach((refresh) => refresh());
  };

  function optionGroup(key, title, kind) {
    const labelId = uniqueId('avatar-opt');
    const buttons = AVATAR_OPTIONS[key].map((option) => {
      const button = h('button', {
        type: 'button',
        class: kind === 'swatch' ? 'swatch swatch--sm' : 'chip',
        'aria-label': kind === 'swatch' ? option.label : null,
        'aria-pressed': 'false',
        onclick: () => apply({ ...current, [key]: option.value }),
      }, kind === 'chip' ? option.label : null);
      if (kind === 'swatch') button.style.setProperty('--swatch', option.value);
      return button;
    });
    refreshers.push(() => buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(AVATAR_OPTIONS[key][i].value === current[key]));
    }));
    return h('div', { class: 'field' },
      h('span', { class: 'field-label', id: labelId }, title),
      h('div', { class: kind === 'swatch' ? 'swatches' : 'chips', role: 'group', 'aria-labelledby': labelId }, buttons));
  }

  const gallery = h('div', { class: 'avatar-maker__gallery', role: 'group', 'aria-label': 'Avatares prontos' },
    AVATAR_PRESETS.map((preset, i) => h('button', {
      type: 'button', class: 'avatar-maker__preset', 'aria-label': `Avatar pronto ${i + 1}`, onclick: () => apply(preset),
    }, avatarEl(preset, { withNumber: false }))));

  numberInput.addEventListener('input', () => apply(current));

  const randomButton = h('button', {
    type: 'button', class: 'btn btn--secondary btn--sm', onclick: () => apply(randomAvatarConfig()),
  }, 'Aleatório');
  const teamButton = teamColors
    ? h('button', {
      type: 'button', class: 'btn btn--secondary btn--sm',
      onclick: () => apply({ ...current, shirt: teamColors.primary, trim: teamColors.secondary }),
    }, 'Usar cores do meu time')
    : null;

  const save = h('button', { type: 'button', class: 'btn btn--primary' }, 'Salvar avatar');
  const dialog = h('dialog', { class: 'dialog dialog--wide', 'aria-labelledby': 'avatar-maker-title' },
    h('div', { class: 'stack' },
      h('h2', { class: 'dialog__title', id: 'avatar-maker-title' }, 'Criar avatar'),
      h('div', { class: 'avatar-maker__layout' },
        preview,
        h('div', { class: 'stack' },
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Escolha um pronto'), gallery),
          optionGroup('skin', 'Pele', 'swatch'),
          optionGroup('hair', 'Cabelo', 'chip'),
          optionGroup('hairColor', 'Cor do cabelo', 'swatch'),
          optionGroup('beard', 'Barba', 'chip'),
          optionGroup('shirt', 'Camisa', 'swatch'),
          optionGroup('trim', 'Detalhe da camisa', 'swatch'),
          h('div', { class: 'field' },
            h('label', { for: 'f-avatar-number' }, 'Número da camisa'),
            numberInput,
            h('small', { class: 'field-hint' }, 'De 1 a 99. Vazio deixa a camisa lisa.')),
          h('div', { class: 'avatar-maker__tools' }, randomButton, teamButton))),
      status,
      h('div', { class: 'dialog__actions' },
        h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => dialog.close() }, 'Cancelar'),
        save)));

  save.addEventListener('click', async () => {
    save.disabled = true;
    status.textContent = 'Gerando o avatar...';
    try {
      const blob = await renderAvatarBlob(current);
      status.textContent = 'Enviando...';
      await onSave(blob, current);
      dialog.close();
    } catch (err) {
      console.error('[VarzeaPro:avatar-maker]', err);
      status.textContent = translateError(err);
    } finally {
      save.disabled = false;
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  apply(current);
  dialog.showModal();
}
```

- [ ] **Step 4: CSS**

No fim de `assets/css/components.css`:

```css
/* Editor de avatar */
.dialog--wide { width: min(96vw, 760px); max-height: 92vh; overflow-y: auto; }
.avatar-maker__layout { display: grid; gap: var(--s-4); }
.avatar-maker__preview svg {
  display: block; width: 160px; height: 160px; margin: 0 auto;
  border-radius: 50%; border: 3px solid var(--neon);
}
.avatar-maker__gallery {
  display: flex; gap: var(--s-2); overflow-x: auto;
  padding-bottom: var(--s-1); scroll-snap-type: x mandatory;
}
.avatar-maker__preset {
  flex: 0 0 auto; width: 56px; height: 56px; padding: 0; overflow: hidden; cursor: pointer;
  border-radius: 50%; border: 2px solid var(--border); background: none; scroll-snap-align: start;
}
.avatar-maker__preset svg { display: block; width: 100%; height: 100%; }
.avatar-maker__preset:hover, .avatar-maker__preset:focus-visible { border-color: var(--neon); }
.avatar-maker__tools { display: flex; flex-wrap: wrap; gap: var(--s-2); }
.chips { display: flex; flex-wrap: wrap; gap: var(--s-2); }
.chip {
  min-height: 36px; padding: 0 var(--s-3); cursor: pointer;
  border-radius: 999px; border: 1px solid var(--border);
  background: var(--surface-2); color: var(--text); font: inherit; font-size: .85rem;
}
.chip[aria-pressed='true'] { border-color: var(--neon); color: var(--neon); }
.chip:focus-visible { outline: 3px solid var(--info); outline-offset: 2px; }
.swatch--sm { width: 32px; height: 32px; }
@media (min-width: 720px) {
  .avatar-maker__layout { grid-template-columns: 200px 1fr; align-items: start; }
  .avatar-maker__preview { position: sticky; top: 0; }
  .avatar-maker__preview svg { width: 192px; height: 192px; }
}
```

- [ ] **Step 5: Conferir no navegador**

Crie `scratch-avatar.html` na raiz (está no `.gitignore`):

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
    <button id="open" class="btn btn--primary" type="button">Abrir editor</button>
    <img id="result" alt="" width="256" height="256">
    <pre id="info"></pre>
  </main>
  <script type="module">
    import { openAvatarMaker } from '/assets/js/components/avatar-maker.js';
    document.querySelector('#open').addEventListener('click', () => openAvatarMaker({
      config: null, shirtNumber: 10, teamColors: { primary: '#123ABC', secondary: '#F5C542' },
      onSave: async (blob, config) => {
        document.querySelector('#result').src = URL.createObjectURL(blob);
        document.querySelector('#info').textContent = `${blob.type} ${blob.size} bytes\n${JSON.stringify(config)}`;
      },
    }));
  </script>
</body>
</html>
```

Run (em outro terminal): `npm run dev` e abra `http://localhost:3000/scratch-avatar.html`, a 375 px e no desktop.
Expected:
- "Abrir editor" abre o diálogo com a prévia redonda (preset 1, camisa com o número 10), a galeria de 12 em carrossel e os grupos Pele, Cabelo, Cor do cabelo, Barba, Camisa, Detalhe da camisa e Número;
- cada toque muda a prévia na hora e marca a opção escolhida; "Aleatório" troca tudo menos o número; "Usar cores do meu time" pinta a camisa de `#123ABC` com detalhe dourado;
- apagar o número deixa a camisa lisa; 150 também deixa lisa;
- "Salvar avatar" fecha o diálogo e mostra a imagem quadrada de 512 px com o número em Oswald, e `#info` mostra `image/webp` com menos de 2 MB (em Safari antigo, `image/jpeg`);
- Esc e "Cancelar" fecham sem salvar; sem rolagem horizontal a 375 px.

Apague `scratch-avatar.html` depois.

- [ ] **Step 6: Commit e entrega**

```bash
git add assets/js/lib/image.js assets/js/core/errors.js assets/js/components/avatar-maker.js assets/css/components.css tests/errors.test.js
git commit -m "feat: add avatar maker dialog with presets and canvas export

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md` (se a Tarefa 7 já passou do ponto de parada). O editor ainda não aparece em nenhuma tela; isso vem na Tarefa 9.

---

### Task 9: Avatar e número no onboarding, no perfil e na carta

**Files:**
- Modify: `assets/js/components/avatar-upload.js` (arquivo inteiro reescrito abaixo)
- Modify: `assets/js/components/profile-fields.js` (campo e leitura do número)
- Modify: `assets/js/components/player-card.js` (mostra o número)
- Modify: `assets/css/card.css` (estilo do número)
- Modify: `assets/js/pages/onboarding.js` (`stepPhoto`)
- Modify: `assets/js/pages/perfil.js` (criação do upload)

**Interfaces:**
- Consumes: `openAvatarMaker` (Tarefa 8); `updateMyProfile`, `uploadMyAvatar`, `getMyMembership` de `core/api.js`; `validateBasics` com `shirt_number` (Tarefa 7).
- Produces: `createAvatarUpload(options): { el, reset }`, com estas opções:
  - `currentUrl`
  - `onProcessed(blob): Promise<string>`, que envia a imagem e devolve a URL nova;
  - `onPhotoSaved?(): Promise<void>`;
  - `getAvatarState?(): { config, shirtNumber, teamColors }`. Sem ela, o botão "Criar avatar" não aparece;
  - `onAvatarSaved?(config): Promise<void>`.

- [ ] **Step 1: Reescrever `avatar-upload.js`**

`assets/js/components/avatar-upload.js` inteiro:

```js
import { h } from './dom.js';
import { openAvatarMaker } from './avatar-maker.js';
import { checkRawFile, processAvatar } from '../lib/image.js';
import { translateError } from '../core/errors.js';

const PLACEHOLDER = '/assets/img/avatar-placeholder.svg';

// Foto enviada ou avatar gerado: os dois sobem pelo mesmo onProcessed. A página decide o que gravar depois
// (onPhotoSaved zera o avatar_config; onAvatarSaved grava o config e o número).
export function createAvatarUpload({ currentUrl, onProcessed, onPhotoSaved, getAvatarState, onAvatarSaved }) {
  let savedUrl = currentUrl || PLACEHOLDER;
  let objectUrl = null;

  const img = h('img', { class: 'avatar-upload__img', src: savedUrl, alt: 'Sua foto de perfil' });
  const input = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1' });
  const button = h('button', { class: 'btn btn--secondary', type: 'button' }, currentUrl ? 'Trocar foto' : 'Escolher foto');
  const makerButton = getAvatarState ? h('button', { class: 'btn btn--secondary', type: 'button' }, 'Criar avatar') : null;
  const status = h('small', { class: 'field-hint', 'aria-live': 'polite' });

  const setPreview = (url) => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = url.startsWith('blob:') ? url : null;
    img.src = url;
  };
  const reset = () => setPreview(savedUrl);

  button.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = checkRawFile(file);
    if (problem) {
      status.textContent = problem;
      return;
    }
    button.disabled = true;
    status.textContent = 'Preparando a foto...';
    try {
      const blob = await processAvatar(file);
      setPreview(URL.createObjectURL(blob));
      status.textContent = 'Enviando...';
      savedUrl = await onProcessed(blob);
      await onPhotoSaved?.();
      status.textContent = 'Foto salva.';
      button.textContent = 'Trocar foto';
    } catch (err) {
      console.error('[VarzeaPro:avatar]', err);
      status.textContent = translateError(err);
      reset();
    } finally {
      button.disabled = false;
    }
  });

  makerButton?.addEventListener('click', () => {
    openAvatarMaker({
      ...getAvatarState(),
      onSave: async (blob, config) => {
        setPreview(URL.createObjectURL(blob));
        try {
          savedUrl = await onProcessed(blob);
          await onAvatarSaved?.(config);
        } catch (err) {
          reset();
          throw err;
        }
        status.textContent = 'Avatar salvo.';
        button.textContent = 'Trocar foto';
      },
    });
  });

  const el = h('div', { class: 'avatar-upload' },
    img,
    h('div', { class: 'stack' }, h('div', { class: 'avatar-upload__actions' }, button, makerButton), status),
    input);
  return { el, reset };
}
```

No fim de `assets/css/components.css`:

```css
.avatar-upload__actions { display: flex; flex-wrap: wrap; gap: var(--s-2); }
```

- [ ] **Step 2: Campo "Número da camisa"**

Em `assets/js/components/profile-fields.js`, dentro de `basicsFieldset`, logo depois do `field({ name: 'nickname', ... })`:

```js
    field({
      name: 'shirt_number', text: 'Número da camisa', type: 'number', value: profile.shirt_number,
      min: '1', max: '99', inputmode: 'numeric',
      hint: 'De 1 a 99, opcional. Para mudar o número no avatar, abra o editor de avatar.',
    }),
```

e, em `readBasics`, logo depois de `nickname: str('nickname'),`:

```js
    shirt_number: str('shirt_number') ? Number(str('shirt_number')) : null,
```

- [ ] **Step 3: Número na carta**

Em `assets/js/components/player-card.js`, dentro de `pcard__rating`, logo depois do `h('span', { class: 'pcard__pos' }, ...)`:

```js
        profile.shirt_number ? h('span', { class: 'pcard__number' }, `#${profile.shirt_number}`) : null,
```

Em `assets/css/card.css`, logo depois da regra `.pcard__pos`:

```css
.pcard__number { font: 600 calc(var(--card-w) * .06) var(--font-display); opacity: .85; margin-top: calc(var(--card-w) * .01); }
```

- [ ] **Step 4: Onboarding**

Em `assets/js/pages/onboarding.js`, troque o `createAvatarUpload({...})` e o texto de `stepPhoto` por:

```js
  const upload = createAvatarUpload({
    currentUrl: profile.avatar_url,
    onProcessed: async (blob) => {
      profile = await uploadMyAvatar(blob);
      next.disabled = false;
      return profile.avatar_url;
    },
    onPhotoSaved: async () => {
      if (profile.avatar_config) profile = await updateMyProfile({ avatar_config: null });
      showToast('Foto salva!', 'success');
    },
    getAvatarState: () => ({ config: profile.avatar_config, shirtNumber: profile.shirt_number, teamColors: null }),
    onAvatarSaved: async (config) => {
      profile = await updateMyProfile({ avatar_config: config, shirt_number: config.number });
      showToast('Avatar salvo!', 'success');
    },
  });
  return h('div', { class: 'stack' },
    h('h2', {}, 'Sua foto'),
    h('p', { class: 'muted' }, 'Envie uma foto de rosto bem iluminada ou crie um avatar. Ele aparece na sua carta e no seu perfil.'),
    upload.el,
    next,
    backButton(0));
```

(`updateMyProfile` e `showToast` já estão importados no arquivo.)

- [ ] **Step 5: Perfil**

Em `assets/js/pages/perfil.js`, troque o `const upload = createAvatarUpload({...});` por:

```js
const teamColors = membership?.team
  ? { primary: membership.team.color_primary, secondary: membership.team.color_secondary }
  : null;

const upload = createAvatarUpload({
  currentUrl: profile.avatar_url,
  onProcessed: async (blob) => {
    profile = await uploadMyAvatar(blob);
    return profile.avatar_url;
  },
  onPhotoSaved: async () => {
    if (profile.avatar_config) profile = await updateMyProfile({ avatar_config: null });
    refresh();
    showToast('Foto atualizada!', 'success');
  },
  getAvatarState: () => ({ config: profile.avatar_config, shirtNumber: profile.shirt_number, teamColors }),
  onAvatarSaved: async (config) => {
    profile = await updateMyProfile({ avatar_config: config, shirt_number: config.number });
    form.elements.namedItem('shirt_number').value = profile.shirt_number ?? '';
    refresh();
    showToast('Avatar atualizado!', 'success');
  },
});
```

O `submit` do formulário de perfil já grava `shirt_number`, porque `readBasics` passou a ler o campo e `validateBasics` a validá-lo.

- [ ] **Step 6: Testes e conferência**

Run: `npm test`
Expected: PASS em tudo.

Run: `git grep -n "avatar_config\|shirt_number" -- assets/js`
Expected: só os pontos desta tarefa, mais `core/api.js` e `lib/validate.js` da Tarefa 7.

Conferência local (`npm run dev`, logado com uma conta de teste em `http://localhost:3000`; o Supabase de produção aceita `localhost` se estiver nas Redirect URLs; se não estiver, faça a conferência direto na Vercel depois do push):
- Perfil: "Criar avatar" ao lado de "Trocar foto". Salvar troca a foto, mostra "Avatar atualizado!", e a carta de prévia mostra o avatar e `#número` abaixo da posição.
- Reabrir o editor mostra os mesmos ajustes. Depois de enviar uma foto de verdade, reabrir começa no preset 1.
- O campo "Número da camisa" aceita 1 a 99. Com 100, o formulário mostra "O número da camisa vai de 1 a 99." e não salva.
- Com o jogador num time, "Usar cores do meu time" aparece no editor.

- [ ] **Step 7: Commit e entrega**

```bash
git add assets/js/components/avatar-upload.js assets/js/components/profile-fields.js assets/js/components/player-card.js assets/css/card.css assets/css/components.css assets/js/pages/onboarding.js assets/js/pages/perfil.js
git commit -m "feat: let players create an avatar and show shirt number on the card

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md` (se a Tarefa 7 já passou do ponto de parada). Em produção, repita a conferência do Step 6 e crie o avatar também numa conta nova, no passo "Sua foto" do onboarding: o botão "Continuar" deve liberar depois de salvar o avatar.
