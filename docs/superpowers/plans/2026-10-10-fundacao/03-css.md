# Parte 3: Design system (Tarefa 8)

### Task 8: Tokens, base, componentes, carta e imagens

**Files:**
- Create: `assets/css/tokens.css`, `assets/css/base.css`, `assets/css/components.css`, `assets/css/card.css`
- Create: `assets/img/favicon.svg`, `assets/img/avatar-placeholder.svg`
- Create: `dev/card-preview.html` (verificação visual da carta sem Supabase)

**Interfaces:**
- Produces (classes usadas pelas tarefas seguintes):
  - Layout: `.container`, `.container--narrow`, `.container--text`, `.page`, `.stack`, `.panel`, `.grid-2`, `.muted`, `.visually-hidden`, `.divider`
  - Botões: `.btn`, `.btn--primary`, `.btn--secondary`, `.btn--ghost`, `.btn--danger`, `.btn--google`, `.btn--block`, `.btn--sm`
  - Formulário: `.field`, `.field--check`, `.field-hint`, `.field-error`, `.req`, `.fieldset`, `.input-prefix`, `.attr-row`, `.attr-row__value`, `.attr-summary`, `.attr-summary.is-over`
  - Componentes: `.navbar`, `.navbar__brand`, `.brand-mark`, `.navbar__links`, `.toast-host`, `.toast`, `.toast--info|success|error`, `.toast--out`, `.dialog`, `.dialog__title`, `.dialog__actions`, `.offline-banner`, `.steps`, `.steps__dot`, `.onboarding-shell`, `.steps__dot.is-active`, `.editor`, `.editor__preview`, `.avatar-upload`, `.avatar-upload__img`, `.badge`, `.badge--neon|gold|danger`, `.xp-bar`, `.xp-bar__fill`, `.shortcuts`, `.shortcut`, `.shortcut.is-soon`, `.user-list`, `.user-row`, `.user-row__actions`, `.audit-list`, `.detail-list`, `.auth-card`, `.hero`, `.hero__cta`, `.section`, `.how`, `.plans`, `.plan`, `.plan--featured`, `.site-footer`, `.legal`
  - Carta: `.pcard`, `.pcard--{bronze|prata|ouro|elite|lenda|icone}`, `.pcard--sm|md|lg`, `.pcard--flippable`, `.pcard.is-flipped`, `.pcard__inner`, `.pcard__face`, `.pcard__front`, `.pcard__back`, `.pcard__top`, `.pcard__rating`, `.pcard__overall`, `.pcard__pos`, `.pcard__photo`, `.pcard__name`, `.pcard__attrs`, `.pcard__foot`, `.pcard__back-title`, `.pcard__back-list`

- [ ] **Step 1: `assets/css/tokens.css`**

```css
/* VarzeaPro: tokens de design. Tema escuro único, estilo FC. */
:root {
  color-scheme: dark;

  --bg: #0B0F1A;
  --bg-2: #111727;
  --surface: #161E33;
  --surface-2: #1E2843;
  --border: #2A3553;
  --text: #E8ECF5;
  --text-2: #9AA4BF;
  --neon: #00FF87;
  --neon-dim: #00C46A;
  --gold: #F5C542;
  --danger: #FF4D6D;
  --info: #4DA3FF;
  --on-neon: #04110A;

  --font-display: 'Oswald', system-ui, sans-serif;
  --font-body: 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif;

  --s-1: 4px;
  --s-2: 8px;
  --s-3: 12px;
  --s-4: 16px;
  --s-5: 24px;
  --s-6: 32px;
  --s-7: 48px;
  --s-8: 72px;

  --r-sm: 8px;
  --r-md: 12px;
  --r-lg: 20px;

  --shadow-card: 0 12px 32px rgba(0, 0, 0, .45);
  --shadow-glow: 0 0 24px rgba(0, 255, 135, .35);

  /* Divisões da carta: gradiente e cor do texto. */
  --div-bronze: linear-gradient(160deg, #6E4520 0%, #C98B4F 45%, #8C5A2B 100%);
  --div-bronze-ink: #FFF3E6;
  --div-prata: linear-gradient(160deg, #8E9AAF 0%, #E9EEF5 45%, #A7B1C2 100%);
  --div-prata-ink: #1B2233;
  --div-ouro: linear-gradient(160deg, #A87B05 0%, #F5C542 45%, #C9971B 100%);
  --div-ouro-ink: #2B1F00;
  --div-elite: linear-gradient(160deg, #2E0F63 0%, #9B5DE5 50%, #4B1D8F 100%);
  --div-elite-ink: #F5ECFF;
  --div-lenda: linear-gradient(160deg, #1D4ED8 0%, #BDE0FE 50%, #3A86FF 100%);
  --div-lenda-ink: #071A3A;
  --div-icone: linear-gradient(160deg, #F5F5F5 0%, #F5C542 50%, #FFFFFF 100%);
  --div-icone-ink: #2B1F00;
}
```

- [ ] **Step 2: `assets/css/base.css`**

```css
*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }

body {
  margin: 0;
  min-height: 100dvh;
  background-color: var(--bg);
  background-image:
    radial-gradient(circle at 15% -10%, rgba(0, 255, 135, .12), transparent 40%),
    radial-gradient(circle at 100% 0%, rgba(245, 197, 66, .08), transparent 35%);
  background-attachment: fixed;
  color: var(--text);
  font: 400 16px/1.5 var(--font-body);
}

img { max-width: 100%; display: block; }
a { color: var(--neon); text-underline-offset: 3px; }
a:hover { color: var(--text); }

h1, h2, h3 {
  font-family: var(--font-display);
  font-weight: 600;
  letter-spacing: .02em;
  text-transform: uppercase;
  line-height: 1.1;
  margin: 0 0 var(--s-3);
}
h1 { font-size: clamp(2rem, 7vw, 3.5rem); }
h2 { font-size: clamp(1.4rem, 4.5vw, 2rem); }
h3 { font-size: 1.15rem; }
p { margin: 0 0 var(--s-3); }

:focus-visible { outline: 2px solid var(--neon); outline-offset: 2px; }

.container { width: 100%; max-width: 1080px; margin-inline: auto; padding-inline: var(--s-4); }
.container--narrow { max-width: 460px; }
.container--text { max-width: 760px; }
.page { padding-block: var(--s-6) var(--s-8); }
.stack > * + * { margin-top: var(--s-4); }
.muted { color: var(--text-2); }
.grid-2 { display: grid; gap: var(--s-5); }
@media (min-width: 860px) { .grid-2 { grid-template-columns: 1fr 1fr; align-items: start; } }

.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  padding: var(--s-5);
}

.visually-hidden {
  position: absolute !important;
  width: 1px; height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.divider { display: flex; align-items: center; gap: var(--s-3); color: var(--text-2); font-size: .85rem; }
.divider::before, .divider::after { content: ''; flex: 1; border-top: 1px solid var(--border); }

/* Botões */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--s-2);
  min-height: 44px;
  padding: 0 var(--s-5);
  border-radius: var(--r-md);
  border: 1px solid transparent;
  font: 600 .95rem/1 var(--font-body);
  text-decoration: none;
  cursor: pointer;
  transition: transform .15s, box-shadow .15s, background-color .15s;
}
.btn--primary { background: var(--neon); color: var(--on-neon); }
.btn--primary:hover { color: var(--on-neon); box-shadow: var(--shadow-glow); transform: translateY(-1px); }
.btn--secondary { background: var(--surface-2); color: var(--text); border-color: var(--border); }
.btn--secondary:hover { color: var(--text); border-color: var(--neon); }
.btn--ghost { background: transparent; color: var(--text-2); border-color: var(--border); }
.btn--ghost:hover { color: var(--text); }
.btn--danger { background: var(--danger); color: #fff; }
.btn--google { background: #fff; color: #1F1F1F; }
.btn--google:hover { color: #1F1F1F; }
.btn--block { width: 100%; }
.btn--sm { min-height: 36px; padding: 0 var(--s-3); font-size: .85rem; }
.btn:disabled { opacity: .5; cursor: not-allowed; transform: none; box-shadow: none; }

/* Formulários */
.field label { display: block; font-weight: 600; font-size: .9rem; margin-bottom: var(--s-1); }
.req { color: var(--neon); }
input, select, textarea {
  width: 100%;
  min-height: 44px;
  padding: var(--s-2) var(--s-3);
  background: var(--bg-2);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  font: inherit;
}
textarea { min-height: 88px; resize: vertical; }
input:focus, select:focus, textarea:focus {
  border-color: var(--neon);
  outline: none;
  box-shadow: 0 0 0 3px rgba(0, 255, 135, .2);
}
[aria-invalid='true'] { border-color: var(--danger); }
.field-error { display: block; color: var(--danger); font-size: .85rem; }
.field-error:empty { display: none; }
.field-hint { display: block; color: var(--text-2); font-size: .8rem; margin-top: var(--s-1); }
.field--check label { display: flex; gap: var(--s-2); align-items: flex-start; font-weight: 400; }
.field--check input { width: auto; min-height: auto; margin-top: 4px; accent-color: var(--neon); }
.input-prefix { display: flex; align-items: stretch; }
.input-prefix span {
  display: grid; place-items: center;
  padding: 0 var(--s-3);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-right: 0;
  border-radius: var(--r-sm) 0 0 var(--r-sm);
  color: var(--text-2);
}
.input-prefix input { border-radius: 0 var(--r-sm) var(--r-sm) 0; }
input[type='range'] { padding: 0; min-height: 32px; background: transparent; border: 0; box-shadow: none; accent-color: var(--neon); }

.fieldset { border: 1px solid var(--border); border-radius: var(--r-md); padding: var(--s-4); margin: 0; }
.fieldset > * + * { margin-top: var(--s-4); }
.fieldset legend { font-family: var(--font-display); text-transform: uppercase; letter-spacing: .04em; padding: 0 var(--s-2); }

.attr-row { display: grid; grid-template-columns: 1fr 2fr 2.5rem; align-items: center; gap: var(--s-3); }
.attr-row label { margin: 0; font-weight: 400; font-size: .85rem; }
.attr-row label strong { font-family: var(--font-display); color: var(--neon); }
.attr-row__value { font: 600 1.1rem var(--font-display); text-align: right; }
.attr-summary { font-weight: 600; color: var(--neon); }
.attr-summary.is-over { color: var(--danger); }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
```

- [ ] **Step 3: `assets/css/components.css`**

```css
/* Navbar */
.navbar {
  position: sticky; top: 0; z-index: 10;
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: var(--s-2) var(--s-4);
  padding: var(--s-3) var(--s-4);
  background: rgba(11, 15, 26, .9);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--border);
}
.navbar__brand {
  display: inline-flex; align-items: center; gap: var(--s-2);
  font: 700 1.25rem var(--font-display); text-transform: uppercase; letter-spacing: .04em;
  color: var(--text); text-decoration: none;
}
.brand-mark {
  display: grid; place-items: center;
  width: 32px; height: 32px;
  border-radius: var(--r-sm);
  background: var(--neon); color: var(--on-neon);
  font-size: .9rem;
}
.navbar__links { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-1) var(--s-3); }
.navbar__links a:not(.btn) { color: var(--text-2); text-decoration: none; font-weight: 600; font-size: .9rem; padding: var(--s-2) var(--s-1); }
.navbar__links a:not(.btn):hover, .navbar__links a[aria-current='page'] { color: var(--neon); }

/* Toast */
.toast-host {
  position: fixed; left: 50%; bottom: var(--s-5); z-index: 50;
  display: grid; gap: var(--s-2);
  width: min(92vw, 420px);
  transform: translateX(-50%);
}
.toast {
  padding: var(--s-3) var(--s-4);
  border-radius: var(--r-md);
  background: var(--surface-2);
  border-left: 4px solid var(--info);
  box-shadow: var(--shadow-card);
  animation: toast-in .25s ease-out;
  transition: opacity .3s, transform .3s;
}
.toast--success { border-left-color: var(--neon); }
.toast--error { border-left-color: var(--danger); }
.toast--out { opacity: 0; transform: translateY(8px); }
@keyframes toast-in { from { opacity: 0; transform: translateY(8px); } }

/* Diálogo */
.dialog {
  width: min(92vw, 420px);
  padding: var(--s-5);
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  background: var(--surface);
  color: var(--text);
}
.dialog::backdrop { background: rgba(0, 0, 0, .6); }
.dialog__title { font-size: 1.3rem; }
.dialog__actions { display: flex; justify-content: flex-end; gap: var(--s-2); }

/* Sem conexão */
.offline-banner {
  position: fixed; inset: 0 0 auto 0; z-index: 60;
  padding: var(--s-2) var(--s-4);
  background: var(--danger); color: #fff;
  text-align: center; font-weight: 600; font-size: .9rem;
}

/* Onboarding */
.steps { display: flex; gap: var(--s-2); }
.steps__dot { flex: 1; height: 6px; border-radius: 3px; background: var(--border); transition: background-color .3s; }
.steps__dot.is-active { background: var(--neon); }

/* Onboarding */
.onboarding-shell { max-width: 860px; margin-inline: auto; }

/* Editor de perfil: prévia da carta + formulário */
.editor { display: grid; gap: var(--s-5); }
.editor__preview { display: grid; place-items: center; }
@media (min-width: 860px) {
  .editor { grid-template-columns: 320px 1fr; align-items: start; }
  .editor__preview { position: sticky; top: 96px; }
}

/* Upload de avatar */
.avatar-upload { display: flex; align-items: center; gap: var(--s-4); flex-wrap: wrap; }
.avatar-upload__img {
  width: 112px; height: 112px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid var(--neon);
  background: var(--bg-2);
}

/* Selos */
.badge {
  display: inline-block;
  padding: 2px var(--s-2);
  border-radius: 999px;
  border: 1px solid var(--border);
  font-size: .75rem; font-weight: 600; text-transform: uppercase; letter-spacing: .04em;
}
.badge--neon { border-color: var(--neon); color: var(--neon); }
.badge--gold { border-color: var(--gold); color: var(--gold); }
.badge--danger { border-color: var(--danger); color: var(--danger); }

/* Barra de XP */
.xp-bar { height: 10px; border-radius: 5px; background: var(--bg-2); border: 1px solid var(--border); overflow: hidden; }
.xp-bar__fill {
  height: 100%; width: 0;
  background: linear-gradient(90deg, var(--neon-dim), var(--neon));
  box-shadow: var(--shadow-glow);
  transition: width 1.2s cubic-bezier(.2, .8, .2, 1);
}

/* Atalhos do painel */
.shortcuts { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--s-3); }
@media (min-width: 600px) { .shortcuts { grid-template-columns: repeat(3, 1fr); } }
.shortcut {
  display: grid; gap: var(--s-1);
  padding: var(--s-4);
  border-radius: var(--r-md);
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: var(--text); text-decoration: none;
  transition: border-color .15s, transform .15s;
}
.shortcut strong { font-family: var(--font-display); text-transform: uppercase; letter-spacing: .03em; }
.shortcut span { font-size: .8rem; color: var(--text-2); }
.shortcut:hover { border-color: var(--neon); color: var(--text); transform: translateY(-2px); }
.shortcut.is-soon { opacity: .55; pointer-events: none; }

/* Painel master */
.user-list, .audit-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-3); }
.user-row {
  display: grid; gap: var(--s-2);
  padding: var(--s-4);
  border-radius: var(--r-md);
  background: var(--surface-2);
  border: 1px solid var(--border);
}
.user-row__actions { display: flex; flex-wrap: wrap; gap: var(--s-2); }
.audit-list li { font-size: .9rem; color: var(--text-2); }
.audit-list time { color: var(--text); font-weight: 600; margin-right: var(--s-2); }

/* Lista de detalhes (perfil público) */
.detail-list { display: grid; grid-template-columns: auto 1fr; gap: var(--s-2) var(--s-4); margin: 0; }
.detail-list dt { color: var(--text-2); }
.detail-list dd { margin: 0; font-weight: 600; }

/* Páginas de autenticação */
.auth-card { margin-top: var(--s-6); }
.auth-card h1 { font-size: 2rem; }

/* Landing */
.hero { display: grid; gap: var(--s-6); align-items: center; padding-block: var(--s-7); }
@media (min-width: 860px) { .hero { grid-template-columns: 1.2fr 1fr; } }
.hero p { font-size: 1.1rem; color: var(--text-2); }
.hero h1 span { color: var(--neon); }
.hero__cta { display: flex; flex-wrap: wrap; gap: var(--s-3); }
.section { padding-block: var(--s-7); border-top: 1px solid var(--border); }
.how { display: grid; gap: var(--s-4); counter-reset: how; padding: 0; list-style: none; }
@media (min-width: 700px) { .how { grid-template-columns: repeat(3, 1fr); } }
.how li { counter-increment: how; }
.how li::before {
  content: counter(how);
  display: grid; place-items: center;
  width: 40px; height: 40px; margin-bottom: var(--s-3);
  border-radius: 50%;
  background: var(--neon); color: var(--on-neon);
  font: 700 1.1rem var(--font-display);
}
.plans { display: grid; gap: var(--s-4); }
@media (min-width: 700px) { .plans { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); } }
.plan { display: grid; gap: var(--s-2); align-content: start; }
.plan strong { font: 700 1.6rem var(--font-display); color: var(--neon); }
.plan ul { margin: 0; padding-left: 1.1em; color: var(--text-2); font-size: .9rem; }
.plan--featured { border-color: var(--gold); box-shadow: 0 0 0 1px var(--gold); }
.site-footer { padding-block: var(--s-6); border-top: 1px solid var(--border); color: var(--text-2); font-size: .85rem; }
.site-footer nav { display: flex; gap: var(--s-4); margin-top: var(--s-2); }

/* Textos legais */
.legal h2 { font-size: 1.2rem; margin-top: var(--s-6); }
.legal p, .legal li { color: var(--text-2); }
```

- [ ] **Step 4: `assets/css/card.css`**

```css
/* Carta do jogador estilo FC. Frente com overall e atributos, verso com detalhes. */
.pcard {
  --card-w: 260px;
  --card-bg: var(--div-bronze);
  --card-ink: var(--div-bronze-ink);
  width: var(--card-w);
  aspect-ratio: 5 / 7;
  perspective: 1200px;
  filter: drop-shadow(var(--shadow-card));
}
.pcard--sm { --card-w: 180px; }
.pcard--lg { --card-w: 300px; }
.pcard--prata { --card-bg: var(--div-prata); --card-ink: var(--div-prata-ink); }
.pcard--ouro { --card-bg: var(--div-ouro); --card-ink: var(--div-ouro-ink); }
.pcard--elite { --card-bg: var(--div-elite); --card-ink: var(--div-elite-ink); }
.pcard--lenda { --card-bg: var(--div-lenda); --card-ink: var(--div-lenda-ink); }
.pcard--icone { --card-bg: var(--div-icone); --card-ink: var(--div-icone-ink); }

.pcard__inner {
  position: relative;
  width: 100%; height: 100%;
  transform-style: preserve-3d;
  transition: transform .6s cubic-bezier(.2, .8, .2, 1);
}
.pcard--flippable { cursor: pointer; }
.pcard.is-flipped .pcard__inner { transform: rotateY(180deg); }
@media (hover: hover) {
  .pcard--flippable:hover .pcard__inner { transform: rotateY(180deg); }
}

.pcard__face {
  position: absolute; inset: 0;
  display: flex; flex-direction: column;
  padding: calc(var(--card-w) * .08) calc(var(--card-w) * .09) calc(var(--card-w) * .12);
  background: var(--card-bg);
  color: var(--card-ink);
  clip-path: polygon(50% 0, 100% 5%, 100% 86%, 50% 100%, 0 86%, 0 5%);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  overflow: hidden;
}
/* Brilho que passa pela carta */
.pcard__face::after {
  content: '';
  position: absolute; inset: -50%;
  background: linear-gradient(115deg, transparent 40%, rgba(255, 255, 255, .35) 50%, transparent 60%);
  transform: translateX(-60%);
  animation: pcard-shine 4s ease-in-out infinite;
  pointer-events: none;
}
@keyframes pcard-shine { 0%, 60% { transform: translateX(-60%); } 100% { transform: translateX(60%); } }
.pcard__back { transform: rotateY(180deg); justify-content: center; gap: calc(var(--card-w) * .03); }

.pcard__top { display: flex; align-items: flex-start; gap: calc(var(--card-w) * .03); }
.pcard__rating { display: grid; justify-items: center; line-height: 1; padding-top: calc(var(--card-w) * .04); }
.pcard__overall { font: 700 calc(var(--card-w) * .2) var(--font-display); }
.pcard__pos { font: 600 calc(var(--card-w) * .07) var(--font-display); letter-spacing: .05em; }
.pcard__photo {
  flex: 1;
  aspect-ratio: 1;
  min-width: 0;
  object-fit: cover;
  border-radius: 50% 50% 12% 12%;
  background: rgba(0, 0, 0, .15);
}
.pcard__name {
  margin-top: calc(var(--card-w) * .03);
  padding-bottom: calc(var(--card-w) * .02);
  border-bottom: 1px solid currentColor;
  text-align: center;
  font: 700 calc(var(--card-w) * .095) var(--font-display);
  text-transform: uppercase;
  letter-spacing: .04em;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.pcard__attrs {
  display: grid; grid-template-columns: 1fr 1fr;
  gap: calc(var(--card-w) * .01) calc(var(--card-w) * .06);
  margin: calc(var(--card-w) * .03) 0 0; padding: 0;
  list-style: none;
  font: 500 calc(var(--card-w) * .065) var(--font-display);
}
.pcard__attrs b { font-weight: 700; }
.pcard__foot {
  margin-top: auto;
  text-align: center;
  font: 600 calc(var(--card-w) * .05) var(--font-display);
  text-transform: uppercase; letter-spacing: .08em;
}
.pcard__back-title { font: 700 calc(var(--card-w) * .08) var(--font-display); text-transform: uppercase; text-align: center; margin: 0; }
.pcard__back-list { margin: 0; padding: 0; list-style: none; font-size: calc(var(--card-w) * .05); display: grid; gap: calc(var(--card-w) * .015); }
.pcard__back-list b { font-family: var(--font-display); text-transform: uppercase; }
```

- [ ] **Step 5: Imagens**

`assets/img/favicon.svg`:
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <path d="M32 2 60 8v34L32 62 4 42V8z" fill="#00FF87"/>
  <text x="32" y="41" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="22" fill="#04110A">VP</text>
</svg>
```

`assets/img/avatar-placeholder.svg`:
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" fill="#1E2843"/>
  <circle cx="64" cy="48" r="24" fill="#2A3553"/>
  <path d="M20 128c0-26 20-44 44-44s44 18 44 44z" fill="#2A3553"/>
</svg>
```

- [ ] **Step 6: Página de prévia da carta**

`dev/card-preview.html` (não é publicada; serve para revisar as seis divisões):
```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Prévia das cartas · VarzeaPro</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <link rel="stylesheet" href="/assets/css/card.css">
  <script type="module">
    import { renderPlayerCard } from '/assets/js/components/player-card.js';
    const base = {
      username: 'craque_gru', nickname: 'Craque', full_name: 'Jogador Exemplo', position: 'ATA', foot: 'D',
      height_cm: 178, neighborhood: 'Vila Galvão', bio: 'Camisa 9 do bairro.',
      attr_pac: 72, attr_sho: 70, attr_pas: 55, attr_dri: 66, attr_def: 30, attr_phy: 60, avatar_url: null,
    };
    const grid = document.querySelector('#grid');
    for (const level of [1, 20, 40, 60, 80, 100]) grid.append(renderPlayerCard({ ...base, level }));
  </script>
</head>
<body>
  <main class="container page">
    <h1>Divisões</h1>
    <div id="grid" style="display:flex;flex-wrap:wrap;gap:24px"></div>
  </main>
</body>
</html>
```

A prévia depende de `components/player-card.js` (Tarefa 10). Verifique-a no fim da Tarefa 10.

- [ ] **Step 7: Commit**

```bash
git add assets/css assets/img dev/card-preview.html
git commit -m "feat(ui): add FC-style design system and player card styles" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
