# Parte 5: Páginas públicas (Tarefas 11 e 12)

Todas as páginas usam o mesmo `<head>`; só mudam o `<title>` e o script da página. Modelo (troque `TITULO` e `PAGINA`):

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>TITULO · VarzeaPro</title>
  <meta name="description" content="VarzeaPro: sua carta de jogador, seu time e a várzea de Guarulhos num só lugar.">
  <meta name="theme-color" content="#0B0F1A">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <link rel="stylesheet" href="/assets/css/card.css">
  <script type="module" src="/assets/js/pages/PAGINA.js"></script>
</head>
```

Páginas sem script (termos, privacidade) omitem a linha `<script>`. Nas listagens abaixo, `[HEAD: TITULO / PAGINA]` indica esse bloco preenchido.

---

### Task 11: Landing, termos e privacidade

**Files:**
- Create: `index.html`, `termos.html`, `privacidade.html`, `assets/js/pages/landing.js`

**Interfaces:**
- Consumes: `boot`, `renderPlayerCard`, `getSession`

- [ ] **Step 1: `index.html`**

```html
<!-- [HEAD: Futebol de várzea com cara de FC / landing] -->
<body>
  <header class="navbar">
    <a class="navbar__brand" href="/"><span class="brand-mark">VP</span>VarzeaPro</a>
    <nav class="navbar__links" aria-label="Principal">
      <a href="/login.html" data-cta-login>Entrar</a>
      <a class="btn btn--primary btn--sm" href="/cadastro.html" data-cta>Criar minha carta</a>
    </nav>
  </header>

  <main class="container">
    <section class="hero">
      <div>
        <h1>A várzea de <span>Guarulhos</span> agora tem carta, ranking e temporada.</h1>
        <p>Crie sua carta de jogador, monte seu time, marque jogos em quadras do bairro e suba de nível a cada partida.</p>
        <div class="hero__cta">
          <a class="btn btn--primary" href="/cadastro.html" data-cta>Criar minha carta grátis</a>
          <a class="btn btn--secondary" href="#como-funciona">Como funciona</a>
        </div>
      </div>
      <div id="demo-card" class="editor__preview" aria-label="Exemplo de carta"></div>
    </section>

    <section class="section" id="como-funciona">
      <h2>Como funciona</h2>
      <ol class="how">
        <li class="panel"><h3>Crie sua carta</h3><p class="muted">Foto, posição e atributos. Sua carta nasce Bronze e evolui com os jogos.</p></li>
        <li class="panel"><h3>Entre num time</h3><p class="muted">Capitães montam elencos, marcam amistosos e reservam quadras por hora.</p></li>
        <li class="panel"><h3>Suba de nível</h3><p class="muted">Ganhe XP jogando, desbloqueie divisões e troque metas por brindes de parceiros.</p></li>
      </ol>
    </section>

    <section class="section" id="planos">
      <h2>Planos</h2>
      <p class="muted">Jogar é grátis. Os planos pagos chegam em breve.</p>
      <div class="plans">
        <article class="panel plan"><h3>Várzea</h3><strong>Grátis</strong><ul><li>Carta e perfil</li><li>1 time</li><li>Ranking</li></ul></article>
        <article class="panel plan plan--featured"><h3>Craque</h3><strong>R$ 4,90/mês</strong><ul><li>Carta especial</li><li>Estatísticas detalhadas</li><li>Palpites ilimitados</li></ul></article>
        <article class="panel plan"><h3>Capitão</h3><strong>R$ 9,90/mês</strong><ul><li>Gestão do elenco</li><li>Amistosos ilimitados</li><li>Reserva de quadra</li></ul></article>
        <article class="panel plan"><h3>Quadra</h3><strong>R$ 14,90/mês</strong><ul><li>Agenda por horário</li><li>Reservas online</li><li>Destaque na busca</li></ul></article>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="container">
      <p>VarzeaPro · Guarulhos/SP</p>
      <nav aria-label="Rodapé"><a href="/termos.html">Termos de Uso</a><a href="/privacidade.html">Privacidade</a></nav>
    </div>
  </footer>
</body>
</html>
```

- [ ] **Step 2: `assets/js/pages/landing.js`**

```js
import { boot } from '../components/boot.js';
import { renderPlayerCard } from '../components/player-card.js';

boot();

document.querySelector('#demo-card').append(renderPlayerCard({
  username: 'craque_gru', nickname: 'Craque', full_name: 'Jogador Exemplo', position: 'ATA', foot: 'D',
  height_cm: 178, neighborhood: 'Vila Galvão', bio: 'Camisa 9 do bairro.',
  attr_pac: 72, attr_sho: 70, attr_pas: 55, attr_dri: 66, attr_def: 30, attr_phy: 60, level: 42, avatar_url: null,
}, { size: 'lg' }));

// O Supabase é carregado depois da carta, para a landing funcionar mesmo sem configuração.
try {
  const { getSession } = await import('../core/auth.js');
  if (await getSession()) {
    document.querySelectorAll('[data-cta]').forEach((a) => {
      a.textContent = 'Ir para o painel';
      a.href = '/app/painel.html';
    });
    document.querySelector('[data-cta-login]')?.remove();
  }
} catch (err) {
  console.warn('[VarzeaPro:landing] sessão indisponível', err);
}
```

- [ ] **Step 3: `termos.html`**

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Termos de Uso · VarzeaPro</title>
  <meta name="theme-color" content="#0B0F1A">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
</head>
<body>
  <main class="container container--text page legal">
    <p><a href="/">← VarzeaPro</a></p>
    <h1>Termos de Uso</h1>
    <p>Versão de 10 de outubro de 2026.</p>

    <h2>1. O serviço</h2>
    <p>A VarzeaPro é uma plataforma para organizar o futebol amador: perfis de jogador, times, quadras, jogos e eventos. Ao criar uma conta, você aceita estes termos.</p>

    <h2>2. Sua conta</h2>
    <p>Você é responsável pelas informações do seu perfil e pela segurança da sua senha. Use seu nome real e uma foto sua. Contas falsas ou que se passem por outra pessoa podem ser removidas.</p>

    <h2>3. Conduta</h2>
    <ul>
      <li>Respeite os outros usuários. Ofensas, discriminação, ameaças e assédio levam à suspensão.</li>
      <li>Não publique conteúdo ilegal, violento ou sexual.</li>
      <li>Não manipule resultados, pontos ou rankings.</li>
    </ul>

    <h2>4. Moedas, XP e brindes</h2>
    <p>XP, níveis e moedas da VarzeaPro são pontos de jogo, sem valor em dinheiro, e não podem ser vendidos, trocados por dinheiro ou transferidos para fora da plataforma. Não existe aposta com dinheiro real. Brindes de parceiros são entregues por metas atingidas, conforme regras publicadas em cada campanha.</p>

    <h2>5. Planos pagos</h2>
    <p>Quando disponíveis, os planos são cobrados mensalmente ou por evento, com preço informado antes da contratação. Ao vencer, a conta volta ao plano grátis sem perda de dados.</p>

    <h2>6. Moderação</h2>
    <p>A equipe pode remover conteúdo e suspender contas que violem estes termos. Se discordar de uma decisão, escreva para varzeapro.master@gmail.com.</p>

    <h2>7. Responsabilidade</h2>
    <p>A VarzeaPro organiza informações. Partidas, quadras e eventos são de responsabilidade de quem os organiza e de quem participa.</p>

    <h2>8. Mudanças</h2>
    <p>Podemos atualizar estes termos. Mudanças relevantes serão avisadas no app antes de valer.</p>

    <h2>9. Contato</h2>
    <p>varzeapro.master@gmail.com</p>
  </main>
</body>
</html>
```

- [ ] **Step 4: `privacidade.html`**

Mesmo `<head>` de `termos.html`, com `<title>Política de Privacidade · VarzeaPro</title>`. Corpo:

```html
<body>
  <main class="container container--text page legal">
    <p><a href="/">← VarzeaPro</a></p>
    <h1>Política de Privacidade</h1>
    <p>Versão de 10 de outubro de 2026. Esta política segue a Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>

    <h2>1. Dados que coletamos</h2>
    <ul>
      <li><strong>Conta:</strong> e-mail e senha (guardada de forma criptografada) ou login pelo Google.</li>
      <li><strong>Perfil:</strong> nome, apelido, nome de usuário, data de nascimento, cidade, bairro, posição, pé dominante, altura, bio, foto e atributos.</li>
      <li><strong>Uso:</strong> datas de cadastro e de alterações, ações de moderação.</li>
    </ul>

    <h2>2. Para que usamos</h2>
    <p>Para criar sua conta e sua carta, mostrar seu perfil a outros jogadores, organizar times e jogos, moderar a comunidade e enviar avisos sobre a sua conta.</p>

    <h2>3. Quem vê seus dados</h2>
    <p>Usuários logados veem seu perfil público: nome, apelido, nome de usuário, cidade, bairro, posição, pé, altura, bio, foto, atributos e nível. Seu e-mail e sua data de nascimento não aparecem para outros usuários. A equipe de moderação acessa o necessário para moderar.</p>

    <h2>4. Onde ficam</h2>
    <p>Os dados ficam no Supabase, com servidores em São Paulo, e o site é hospedado na Vercel. Não vendemos seus dados.</p>

    <h2>5. Seus direitos</h2>
    <p>Você pode ver e corrigir seus dados na tela de perfil e pedir cópia ou exclusão da conta pelo e-mail varzeapro.master@gmail.com. Respondemos em até 15 dias.</p>

    <h2>6. Menores de idade</h2>
    <p>Menores de 18 anos devem usar a plataforma com autorização dos pais ou responsáveis.</p>

    <h2>7. Contato do controlador</h2>
    <p>VarzeaPro · varzeapro.master@gmail.com</p>
  </main>
</body>
</html>
```

- [ ] **Step 5: Verificação**

Run: `npm run dev` e abra `http://localhost:3000/`.
Expected: navbar com "Entrar" e "Criar minha carta", hero com carta Ouro (nível 42) de overall 67, seções "Como funciona" e "Planos", rodapé com links que abrem termos e privacidade. A 375 px de largura não há rolagem horizontal. Se `config.js` ainda tiver os marcadores, o console mostra um aviso, mas a página funciona.

- [ ] **Step 6: Commit**

```bash
git add index.html termos.html privacidade.html assets/js/pages/landing.js
git commit -m "feat: add landing page, terms of use and privacy policy" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Login, cadastro e recuperação de senha

**Files:**
- Create: `login.html`, `cadastro.html`, `recuperar-senha.html`, `nova-senha.html`
- Create: `assets/js/pages/login.js`, `assets/js/pages/cadastro.js`, `assets/js/pages/recuperar-senha.js`, `assets/js/pages/nova-senha.js`

**Interfaces:**
- Consumes: `boot`, `signIn`, `signUp`, `signInWithGoogle`, `sendPasswordReset`, `updatePassword`, `getSession`, `waitForSession`, `safeNextPath`, `validateEmail`, `validatePassword`, `showToast`, `notifyError`, `clearFieldErrors`, `showFieldErrors`, `withBusy`, `isEmpty`, `h`

- [ ] **Step 1: `login.html`**

```html
<!-- [HEAD: Entrar / login] -->
<body>
  <main class="container container--narrow page">
    <p><a href="/">← VarzeaPro</a></p>
    <div class="panel stack auth-card">
      <h1>Entrar</h1>
      <button id="google-btn" class="btn btn--google btn--block" type="button">Entrar com Google</button>
      <p class="divider">ou</p>
      <form id="login-form" class="stack" novalidate>
        <div class="field">
          <label for="f-email">E-mail</label>
          <input id="f-email" name="email" type="email" autocomplete="email" required>
          <small class="field-error" data-error-for="email"></small>
        </div>
        <div class="field">
          <label for="f-password">Senha</label>
          <input id="f-password" name="password" type="password" autocomplete="current-password" required>
          <small class="field-error" data-error-for="password"></small>
        </div>
        <button class="btn btn--primary btn--block" type="submit">Entrar</button>
      </form>
      <p><a href="/recuperar-senha.html">Esqueci minha senha</a></p>
      <p class="muted">Ainda não tem conta? <a href="/cadastro.html">Criar minha carta</a></p>
    </div>
  </main>
</body>
</html>
```

- [ ] **Step 2: `assets/js/pages/login.js`**

```js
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
```

- [ ] **Step 3: `cadastro.html`**

```html
<!-- [HEAD: Criar conta / cadastro] -->
<body>
  <main class="container container--narrow page">
    <p><a href="/">← VarzeaPro</a></p>
    <div id="signup-panel" class="panel stack auth-card">
      <h1>Criar minha carta</h1>
      <button id="google-btn" class="btn btn--google btn--block" type="button">Cadastrar com Google</button>
      <p class="divider">ou</p>
      <form id="signup-form" class="stack" novalidate>
        <div class="field">
          <label for="f-full_name">Nome completo</label>
          <input id="f-full_name" name="full_name" autocomplete="name" maxlength="80" required>
          <small class="field-error" data-error-for="full_name"></small>
        </div>
        <div class="field">
          <label for="f-email">E-mail</label>
          <input id="f-email" name="email" type="email" autocomplete="email" required>
          <small class="field-error" data-error-for="email"></small>
        </div>
        <div class="field">
          <label for="f-password">Senha</label>
          <input id="f-password" name="password" type="password" autocomplete="new-password" minlength="8" required>
          <small class="field-hint">Pelo menos 8 caracteres, com letra e número.</small>
          <small class="field-error" data-error-for="password"></small>
        </div>
        <div class="field">
          <label for="f-password2">Repita a senha</label>
          <input id="f-password2" name="password2" type="password" autocomplete="new-password" required>
          <small class="field-error" data-error-for="password2"></small>
        </div>
        <div class="field field--check">
          <label>
            <input type="checkbox" name="terms">
            <span>Li e aceito os <a href="/termos.html" target="_blank" rel="noopener">Termos de Uso</a> e a <a href="/privacidade.html" target="_blank" rel="noopener">Política de Privacidade</a>.</span>
          </label>
          <small class="field-error" data-error-for="terms"></small>
        </div>
        <button class="btn btn--primary btn--block" type="submit">Criar conta</button>
      </form>
      <p class="muted">Já tem conta? <a href="/login.html">Entrar</a></p>
    </div>
  </main>
</body>
</html>
```

- [ ] **Step 4: `assets/js/pages/cadastro.js`**

```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { signUp, signInWithGoogle, getSession } from '../core/auth.js';
import { validateEmail, validatePassword, isEmpty } from '../lib/validate.js';
import { notifyError } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';

boot();

if (await getSession()) window.location.replace('/app/painel.html');

const form = document.querySelector('#signup-form');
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
```

- [ ] **Step 5: `recuperar-senha.html` e `assets/js/pages/recuperar-senha.js`**

`recuperar-senha.html`:
```html
<!-- [HEAD: Recuperar senha / recuperar-senha] -->
<body>
  <main class="container container--narrow page">
    <p><a href="/login.html">← Voltar ao login</a></p>
    <div id="reset-panel" class="panel stack auth-card">
      <h1>Recuperar senha</h1>
      <p class="muted">Informe o e-mail da sua conta. Enviaremos um link para criar uma senha nova.</p>
      <form id="reset-form" class="stack" novalidate>
        <div class="field">
          <label for="f-email">E-mail</label>
          <input id="f-email" name="email" type="email" autocomplete="email" required>
          <small class="field-error" data-error-for="email"></small>
        </div>
        <button class="btn btn--primary btn--block" type="submit">Enviar link</button>
      </form>
    </div>
  </main>
</body>
</html>
```

`assets/js/pages/recuperar-senha.js`:
```js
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
```

- [ ] **Step 6: `nova-senha.html` e `assets/js/pages/nova-senha.js`**

`nova-senha.html`:
```html
<!-- [HEAD: Nova senha / nova-senha] -->
<body>
  <main class="container container--narrow page">
    <div id="new-password-panel" class="panel stack auth-card">
      <h1>Nova senha</h1>
      <p id="status" class="muted">Validando o link...</p>
      <form id="new-password-form" class="stack" novalidate hidden>
        <div class="field">
          <label for="f-password">Nova senha</label>
          <input id="f-password" name="password" type="password" autocomplete="new-password" minlength="8" required>
          <small class="field-hint">Pelo menos 8 caracteres, com letra e número.</small>
          <small class="field-error" data-error-for="password"></small>
        </div>
        <div class="field">
          <label for="f-password2">Repita a nova senha</label>
          <input id="f-password2" name="password2" type="password" autocomplete="new-password" required>
          <small class="field-error" data-error-for="password2"></small>
        </div>
        <button class="btn btn--primary btn--block" type="submit">Salvar nova senha</button>
      </form>
    </div>
  </main>
</body>
</html>
```

`assets/js/pages/nova-senha.js`:
```js
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { waitForSession, updatePassword } from '../core/auth.js';
import { validatePassword, isEmpty } from '../lib/validate.js';
import { showToast } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';

boot();

const status = document.querySelector('#status');
const form = document.querySelector('#new-password-form');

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
```

- [ ] **Step 7: Verificação**

Pré-requisito: `config.js` preenchido e migrações aplicadas (Tarefas 6 e 7). Se ainda não estiverem, faça só os itens de validação de formulário e volte aos demais depois.

Run: `node --check assets/js/pages/login.js && node --check assets/js/pages/cadastro.js && node --check assets/js/pages/recuperar-senha.js && node --check assets/js/pages/nova-senha.js`
Expected: sem saída (sintaxe válida).

Com `npm run dev`:
1. `/cadastro.html` enviado vazio: erro em cada campo, sem chamada de rede.
2. Cadastro com e-mail real: painel "Confira seu e-mail"; o e-mail chega.
3. Mesmo e-mail de novo: toast "Já existe uma conta com esse e-mail...".
4. `/login.html` antes de confirmar: toast "Confirme seu e-mail...".
5. Link do e-mail: abre `/login.html?confirmado=1`, a sessão é detectada e a página segue para `/app/painel.html` (que ainda não existe: 404 é esperado nesta tarefa).
6. `/recuperar-senha.html`: mensagem genérica; o link recebido abre `/nova-senha.html` com o formulário; senha nova salva com toast.
7. `/nova-senha.html` aberto direto, sem link: "Esse link expirou ou já foi usado."

- [ ] **Step 8: Commit**

```bash
git add login.html cadastro.html recuperar-senha.html nova-senha.html assets/js/pages/login.js assets/js/pages/cadastro.js assets/js/pages/recuperar-senha.js assets/js/pages/nova-senha.js
git commit -m "feat: add login, signup and password recovery pages" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
