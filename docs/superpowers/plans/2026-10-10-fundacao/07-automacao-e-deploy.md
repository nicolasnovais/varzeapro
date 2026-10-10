# Parte 7: Automação, checklist e deploy (Tarefas 17 e 18)

---

### Task 17: Resumo diário no Gmail master (Apps Script)

**Files:**
- Create: `apps-script/resumo-diario.gs`, `apps-script/appsscript.json`

**Interfaces:**
- Consumes: RPC `daily_summary(p_since timestamptz) returns jsonb` (Tarefa 7), com chaves `since`, `new_users`, `completed_profiles`, `banned`, `total_users`.
- Propriedades do Script: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.

- [ ] **Step 1: `apps-script/appsscript.json`**

```json
{
  "timeZone": "America/Sao_Paulo",
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "oauthScopes": [
    "https://www.googleapis.com/auth/script.external_request",
    "https://www.googleapis.com/auth/script.send_mail",
    "https://www.googleapis.com/auth/script.scriptapp"
  ]
}
```

- [ ] **Step 2: `apps-script/resumo-diario.gs`**

```js
/**
 * VarzeaPro · Resumo diário para o Gmail master.
 * Instalação: docs/setup.md, seção 7.
 */

const DESTINATARIO = 'varzeapro.master@gmail.com';

function enviarResumoDiario() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('SUPABASE_URL');
  const chave = props.getProperty('SUPABASE_SERVICE_KEY');
  if (!url || !chave) {
    throw new Error('Configure SUPABASE_URL e SUPABASE_SERVICE_KEY em Configurações do projeto > Propriedades do script.');
  }

  const desde = new Date(Date.now() - 24 * 60 * 60 * 1000);
  // Chaves novas (sb_secret_...) não são JWT e vão só no cabeçalho apikey.
  const headers = { apikey: chave };
  if (!chave.startsWith('sb_')) headers.Authorization = 'Bearer ' + chave;

  const resposta = UrlFetchApp.fetch(url + '/rest/v1/rpc/daily_summary', {
    method: 'post',
    contentType: 'application/json',
    headers: headers,
    payload: JSON.stringify({ p_since: desde.toISOString() }),
    muteHttpExceptions: true,
  });

  if (resposta.getResponseCode() !== 200) {
    MailApp.sendEmail(DESTINATARIO, '[VarzeaPro] Falha no resumo diário',
      'O Supabase respondeu ' + resposta.getResponseCode() + ':\n\n' + resposta.getContentText());
    return;
  }

  const resumo = JSON.parse(resposta.getContentText());
  const data = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy');
  const corpo = [
    'Resumo das últimas 24 horas',
    '',
    'Novos cadastros: ' + resumo.new_users,
    'Perfis completos: ' + resumo.completed_profiles,
    'Banimentos: ' + resumo.banned,
    '',
    'Total de usuários: ' + resumo.total_users,
  ].join('\n');

  MailApp.sendEmail(DESTINATARIO, '[VarzeaPro] Resumo de ' + data, corpo);
}

/** Rode uma vez para agendar o envio diário às 8h. */
function instalarGatilho() {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'enviarResumoDiario'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('enviarResumoDiario').timeBased().everyDays(1).atHour(8).create();
}
```

- [ ] **Step 3: Checkpoint humano**

Peça ao usuário que siga `docs/setup.md` seção 7 e rode `enviarResumoDiario` manualmente uma vez.
Expected: e-mail "[VarzeaPro] Resumo de dd/MM/aaaa" no Gmail master com os quatro números.

- [ ] **Step 4: Commit**

```bash
git add apps-script
git commit -m "feat: add daily summary email via Apps Script" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 18: Checklist manual, GitHub e Vercel

**Files:**
- Create: `docs/checklist-manual.md`

- [ ] **Step 1: `docs/checklist-manual.md`**

```markdown
# Checklist manual (antes de cada deploy)

Rode no celular (ou DevTools a 375 px) e no desktop. Marque cada item.

## Público
- [ ] Landing abre sem rolagem horizontal; carta de exemplo vira ao tocar.
- [ ] Termos e privacidade abrem pelo rodapé.

## Cadastro e login
- [ ] Cadastro vazio mostra erro em cada campo.
- [ ] Cadastro válido mostra "Confira seu e-mail" e o e-mail chega.
- [ ] Login antes de confirmar avisa para confirmar o e-mail.
- [ ] Link de confirmação entra no app e leva ao onboarding.
- [ ] Entrar com Google funciona e pede aceite dos termos no onboarding.
- [ ] Senha errada mostra "E-mail ou senha incorretos."
- [ ] Recuperar senha envia e-mail; o link permite criar senha nova.

## Onboarding e perfil
- [ ] Username reservado ou repetido é recusado.
- [ ] Foto vertical grande vira quadrado e aparece na carta.
- [ ] Atributos acima do teto ficam vermelhos e não salvam.
- [ ] Concluir leva ao painel com toast de boas-vindas.
- [ ] Editar perfil atualiza a carta ao vivo e persiste após recarregar.
- [ ] Sem internet aparece a faixa vermelha e o formulário não perde dados.

## Acesso
- [ ] Página logada sem sessão vai para o login e volta depois.
- [ ] Conta sem onboarding é levada ao onboarding.
- [ ] Conta comum vê "Acesso negado" em /app/master.html.
- [ ] Perfil público não mostra e-mail nem data de nascimento.

## Master
- [ ] Master nomeia e remove moderador; ação aparece em "Últimas ações".
- [ ] Banir: conta banida vê "Conta suspensa"; reativar devolve o acesso.

## Produção
- [ ] /jogador/{username} abre o perfil na URL da Vercel.
- [ ] Console do navegador sem erros de CSP.
- [ ] `npm test` passa; `supabase/tests/001` e `002` retornam OK.
```

- [ ] **Step 2: Commit**

```bash
git add docs/checklist-manual.md
git commit -m "docs: add manual release checklist" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 3: Checkpoint humano: publicar no GitHub**

Pergunte ao usuário antes de executar. Com aprovação explícita:

```bash
gh repo create nicolasnovais/varzeapro --private --source=. --remote=origin --push
```

Se o `gh` não estiver autenticado, peça ao usuário para rodar `! gh auth login`.
Expected: repositório privado `github.com/nicolasnovais/varzeapro` com todos os commits.

- [ ] **Step 4: Checkpoint humano: Vercel**

O usuário segue `docs/setup.md` seção 6. Depois:
1. Adicione a URL de produção (ex.: `https://varzeapro.vercel.app`) em Supabase → Authentication → URL Configuration (seção 3.4 do setup).
2. Rode o checklist manual inteiro na URL de produção.

Expected: todos os itens marcados, incluindo os critérios de pronto da spec (seção 13).

---

## Apêndice A: conteúdo de `docs/setup.md`

````markdown
# Configuração do VarzeaPro

Guia para criar as contas e colocar o app no ar. Tudo é gratuito. Use o Gmail master
(varzeapro.master@gmail.com) no Supabase, na Vercel e no Google Cloud.

## 1. GitHub

O código fica em `github.com/nicolasnovais/varzeapro`, privado. O repositório é criado
na Tarefa 18 do plano; nada a fazer agora.

## 2. Supabase: criar o projeto

1. Acesse https://supabase.com e entre com o Gmail master ("Continue with Google").
2. **New project**: nome `varzeapro`, região **South America (São Paulo)**.
3. Gere uma senha forte para o banco e guarde num gerenciador de senhas.
4. Plano **Free**. Aguarde o projeto ficar pronto (cerca de 2 minutos).

Atenção: no plano grátis o projeto pausa depois de 7 dias sem uso. Basta abrir o painel
e clicar em "Restore".

## 3. Supabase: configurar

### 3.1 Chaves para o app
Em **Project Settings → API** (ou **API Keys**), copie:
- **Project URL** (ex.: `https://abcd1234.supabase.co`)
- **anon public** key (ou **publishable key**, se o painel mostrar só as chaves novas)

Envie as duas para quem está desenvolvendo. Elas são públicas e vão em
`assets/js/core/config.js`.

A **service_role** (ou **secret key**) é secreta: nunca envie por chat, nunca coloque no
código. Ela só vai nas Propriedades do Apps Script (seção 7).

### 3.2 Login por e-mail
**Authentication → Sign In / Providers → Email**:
- Enable Email provider: ligado
- Confirm email: ligado
- Minimum password length: 8

### 3.3 E-mails em português
**Authentication → Emails → Templates**. Em "Confirm signup":
- Assunto: `Confirme seu cadastro no VarzeaPro`
- Corpo:
  ```html
  <h2>Bem-vindo ao VarzeaPro!</h2>
  <p>Clique para confirmar seu e-mail e criar sua carta:</p>
  <p><a href="{{ .ConfirmationURL }}">Confirmar meu e-mail</a></p>
  ```
Em "Reset password":
- Assunto: `Crie uma nova senha no VarzeaPro`
- Corpo:
  ```html
  <h2>Nova senha</h2>
  <p>Recebemos um pedido para trocar sua senha. Se foi você, clique:</p>
  <p><a href="{{ .ConfirmationURL }}">Criar nova senha</a></p>
  <p>Se não foi você, ignore este e-mail.</p>
  ```

### 3.4 URLs permitidas
**Authentication → URL Configuration**:
- Site URL: `http://localhost:3000` (troque pela URL da Vercel depois do deploy)
- Redirect URLs (uma por linha):
  ```
  http://localhost:3000/**
  https://varzeapro.vercel.app/**
  https://varzeapro-*-turbo-charge.vercel.app/**
  ```

### 3.5 Envio de e-mails em produção
O servidor de e-mail embutido do Supabase envia poucos e-mails por hora e serve só para
testes. Antes de divulgar o app, configure um SMTP gratuito:
1. Crie conta no Brevo (https://www.brevo.com, 300 e-mails/dia grátis) com o Gmail master.
2. Em Brevo → SMTP & API, gere uma chave SMTP.
3. No Supabase → **Authentication → Emails → SMTP Settings**: host `smtp-relay.brevo.com`,
   porta `587`, usuário e senha do Brevo, remetente `varzeapro.master@gmail.com`,
   nome `VarzeaPro`.

### 3.6 Banco de dados
No **SQL Editor**, rode em ordem, cada arquivo numa consulta nova:
1. `supabase/migrations/0001_foundation_schema.sql`
2. `supabase/migrations/0002_rls_and_functions.sql`
3. `supabase/tests/001_schema_test.sql`: deve terminar com `OK`
4. `supabase/tests/002_rls_test.sql`: deve terminar com `OK`

Se um teste falhar, copie a mensagem `FAIL ...` e rode `supabase/tests/cleanup.sql`.

### 3.7 Conta master
Cadastre-se no app com varzeapro.master@gmail.com e confirme o e-mail. O papel master é
concedido automaticamente na confirmação.

## 4. Google Login (Google Cloud Console)

1. Acesse https://console.cloud.google.com com o Gmail master e crie o projeto `VarzeaPro`.
2. **APIs e serviços → Tela de consentimento OAuth**: tipo **Externo**; nome `VarzeaPro`;
   e-mail de suporte e de contato: o Gmail master. Escopos: `email`, `profile`, `openid`.
   Publique o app (status "Em produção").
3. **Credenciais → Criar credenciais → ID do cliente OAuth**: tipo **Aplicativo da Web**.
   - Origens JavaScript autorizadas: `http://localhost:3000` e `https://varzeapro.vercel.app`
   - URIs de redirecionamento autorizados: `https://SEU-PROJETO.supabase.co/auth/v1/callback`
     (a Project URL da seção 3.1 + `/auth/v1/callback`)
4. Copie o **Client ID** e o **Client Secret**.
5. No Supabase → **Authentication → Sign In / Providers → Google**: ative e cole os dois.

## 5. Rodar localmente

Requer Node 20 ou mais novo.

    npm run dev     # abre em http://localhost:3000
    npm test        # testes das funções JS

## 6. Vercel

1. Acesse https://vercel.com e entre com o GitHub (`nicolasnovais`).
2. **Add New → Project** e importe `varzeapro`.
3. Framework Preset: **Other**. Build Command: vazio. Output Directory: `.` (raiz).
4. **Deploy**. A URL fica parecida com `https://varzeapro.vercel.app`.
5. Volte à seção 3.4 e troque o Site URL pela URL da Vercel.

Cada `git push` na branch `main` publica sozinho. Outras branches ganham URL de prévia.

## 7. Apps Script (resumo diário)

1. Acesse https://script.google.com com o Gmail master → **Novo projeto** → nome `VarzeaPro Resumo`.
2. Apague o conteúdo de `Código.gs` e cole `apps-script/resumo-diario.gs`.
3. **Configurações do projeto**: marque "Mostrar arquivo appsscript.json"; abra o arquivo e
   cole `apps-script/appsscript.json`.
4. **Configurações do projeto → Propriedades do script**:
   - `SUPABASE_URL`: a Project URL
   - `SUPABASE_SERVICE_KEY`: a service_role (ou secret) key
5. Selecione a função `enviarResumoDiario` e clique em **Executar**. Autorize o acesso.
   O e-mail chega em instantes.
6. Selecione `instalarGatilho` e clique em **Executar** uma vez. A partir daí o resumo
   chega todo dia às 8h.
````

---

## Autorrevisão do plano

**Cobertura da spec (seção 4.1 e critérios de pronto):**

| Requisito | Tarefa |
|---|---|
| 1 Landing | 11 |
| 2 Cadastro e-mail/Google, confirmação, LGPD | 6 (aceite), 11 (textos), 12 |
| 3 Login, recuperação, logout | 9 (`signOut`), 12 |
| 4 Onboarding em 3 passos, app bloqueado até completar | 13, 9 (`requireOnboarding`), 6 (trigger) |
| 5 Criar e editar perfil com foto | 13, 14, 4, 7 (storage) |
| 6 Carta FC com teto 360/65 | 2, 3, 6, 8, 10 |
| 7 Perfil público `/jogador/{username}` | 1 (rewrite), 15 |
| 8 Painel master | 7, 16 |
| 9 Guardas de rota | 9 |
| 10 Painel do jogador | 14 |
| Seção 6 modelo de dados, RLS, storage | 6, 7 |
| Seção 8 visual | 8 |
| Seção 9 erros, offline, sessão expirada | 5, 9 (`boot`, `requireAuth`) |
| Seção 10 contas e segredos | 1, Apêndice A |
| Seção 11 Apps Script | 17 |
| Seção 12 testes | 1 a 7, 18 |
| Seção 13 critérios de pronto | 18 |

**Desvios conscientes da spec:**
- `profiles.onboarding_completed_at` foi acrescentada para o resumo diário contar perfis completos.
- `admin_set_banned` também aceita moderador da região do alvo (spec, seção 3); o painel master da Fase 1 continua exclusivo do master.
- Perfil público exige login, conforme a tabela de RLS (spec 6.2: "Logados veem perfis").
