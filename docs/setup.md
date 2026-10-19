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

### SMTP (Gmail)
Alternativa ao Brevo da seção 3.5, usando o Gmail master:
1. Na conta Google do Gmail master, ligue a **verificação em duas etapas**.
2. Em Segurança → **Senhas de app**, crie uma senha chamada `VarzeaPro Supabase` e copie as 16 letras.
3. No Supabase → **Authentication → Emails → SMTP Settings**: ative o SMTP próprio, host `smtp.gmail.com`, porta `465`, usuário e remetente com o Gmail master, senha = a senha de app, nome `VarzeaPro`.
4. Em **Rate Limits**, suba o limite de e-mails por hora para o que o Gmail aguenta (cerca de 100 por dia).
5. Em **Email Templates**, cole o HTML de `docs/email-templates/confirmacao.html` em "Confirm signup" (assunto `Confirme seu e-mail no VarzeaPro`) e o de `docs/email-templates/recuperacao.html` em "Reset password" (assunto `Sua nova senha no VarzeaPro`).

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

## 8. Apps Script (e-mails de avisos)

Os avisos de inclusão em time, pedido de entrada e capitania também vão por e-mail. O envio
usa o mesmo projeto do resumo diário (seção 7).

1. Abra o projeto `VarzeaPro Resumo` em https://script.google.com.
2. Clique em **+ → Script**, nomeie `avisos-email` e cole `apps-script/avisos-email.gs`.
3. Selecione a função `enviarAvisos` e clique em **Executar**. Sem avisos pendentes, nada
   acontece; com avisos, os e-mails saem do Gmail master.
4. Selecione `instalarGatilhoAvisos` e clique em **Executar** uma vez. A partir daí o envio
   roda a cada 15 minutos.

A conta Gmail gratuita envia cerca de 100 e-mails por dia. O que passar disso sai no ciclo
seguinte. Erros aparecem em **Execuções**, no menu lateral do Apps Script.

O `pg_cron` do Supabase encerra os prazos de 48 horas e expira pedidos antigos a cada 15
minutos (job `vp-team-deadlines`). Para conferir, rode no SQL Editor:

    select jobname, schedule, active from cron.job;

**Atualização (Fase 3A):** o arquivo passou a mandar também os e-mails da moderação de locais (`venue_approved` e `venue_rejected`). Depois de cada mudança em `apps-script/avisos-email.gs`, abra o projeto `VarzeaPro Resumo` no Apps Script, substitua todo o conteúdo do arquivo `avisos-email.gs` pelo do repositório e salve. O gatilho de 15 minutos continua o mesmo.

**Atualização (Fase 3B):** o arquivo passou a mandar também os e-mails de reserva (`reservation_requested`, `reservation_accepted`, `reservation_rejected` e `reservation_cancelled`). Substitua o conteúdo de `avisos-email.gs` no Apps Script pelo do repositório e salve. A migração `0008` agenda o job `vp-close-reservations` no `pg_cron`, que expira pedidos sem resposta e encerra reservas passadas a cada 15 minutos; ele aparece em `select jobname, schedule, active from cron.job;`.

**Atualização (Lançamento 1):** o arquivo passou a mandar também as mensagens de contato (`contact_message`), com Reply-To para o e-mail de quem escreveu. Substitua o conteúdo de `avisos-email.gs` no Apps Script pelo do repositório e salve.
