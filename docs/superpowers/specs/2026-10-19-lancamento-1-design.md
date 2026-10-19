# Lançamento 1: design

Data: 2026-10-19. Aprovado em conversa com o usuário, seção a seção.

## 1. Objetivo

Deixar o VP pronto para ser mostrado à comunidade como está hoje (carta, times, quadras e reservas):

- uma tela que explica o que é o VP, por que existe e quem o criou;
- um canal para os usuários falarem com o criador;
- um aviso de novidades a cada versão;
- e-mails de autenticação (recuperação de senha, confirmação) que realmente chegam.

### 1.1 Fora deste pacote

- Configurações completas do master e configurações por plano de assinatura. Dependem de definir o que cada plano libera (Fase 7).
- A apresentação para vender a ideia. Vem depois do Lançamento 1 em produção, com prints reais.
- Domínio próprio, e-mail profissional e hospedagem paga. Entram na migração que acontece só depois de o VP dar certo comercialmente.

## 2. Decisões

| Tema | Decisão |
|---|---|
| Quem fala com o criador | Só usuário logado, com onboarding concluído (carta criada) e não banido. |
| Limite de contato | 3 mensagens por dia por pessoa. |
| Para onde vai o contato | Aviso `contact_message` para a conta master: sino e e-mail pelo Apps Script, com Reply-To para o e-mail de quem mandou. O e-mail do remetente nunca aparece no app. |
| Novidades | Pop-up a cada versão nova. Só o botão "Ciente" fecha. Ao clicar, a versão fica marcada na conta (vale em todos os aparelhos) e só então o sino recebe "Novidades da versão X". |
| Histórico | Página "Novidades" no menu, com todas as versões. |
| Quem escreve as novidades | O Claude, a cada entrega, junto com o README. O usuário aprova. |
| SMTP | Gmail da conta master com senha de app. Brevo ou Resend só com domínio próprio, na migração futura. |
| Textos | O Claude redige; o usuário ajusta. A seção do criador usa as palavras do próprio usuário. |

## 3. Banco: migração `0011_lancamento.sql`

A numeração `0009` fica reservada para a 3C.

### 3.1 Novidades

- Tabela `app_releases`:
  - `version text primary key` (formato `AAAA.MM.DD`, com sufixo `.N` se houver mais de uma no dia);
  - `title text not null` (até 80 caracteres);
  - `items jsonb not null` (lista de textos, cada um com até 200 caracteres);
  - `published_at timestamptz not null default now()`.
- RLS: leitura para `authenticated`. Nenhuma escrita pelo app; novas versões entram por migração.
- Coluna `profiles.last_seen_release text`, alterada só pelo RPC abaixo.
- RPC `ack_release(p_version text) returns void`:
  1. exige jogador (`vp_require_player`);
  2. a versão precisa existir em `app_releases`;
  3. se `last_seen_release` já é essa versão, não faz nada;
  4. senão grava `last_seen_release` e cria o aviso `release_news` com `payload = { version, title }` para o próprio usuário (só no sino, sem e-mail).
- RPC `latest_release() returns app_releases`: a versão de `published_at` mais recente.
- A migração insere a primeira versão, "Bem-vindo ao VP", com o resumo do que existe hoje.

### 3.2 Contato

- Tabela `contact_messages`:
  - `id bigint` (identity), `profile_id uuid` (quem mandou), `subject text` (1 a 80 caracteres), `body text` (1 a 1000), `created_at timestamptz default now()`.
- RLS: leitura só para o master (`is_master()`). Nenhuma escrita direta.
- RPC `send_contact_message(p_subject text, p_body text) returns bigint`:
  1. exige jogador com onboarding concluído e não banido (`vp_require_player`);
  2. valida os tamanhos depois de `btrim`;
  3. recusa a 4ª mensagem nas últimas 24 h com `VP_CONTACT_LIMIT`;
  4. grava a mensagem;
  5. para cada perfil com papel `master`, chama `vp_notify(master, 'contact_message', payload)`, com `payload = { message_id, subject, body, username, nickname, reply_to }`, onde `reply_to` é o e-mail de `auth.users` de quem mandou;
  6. grava `audit_log` (`contact_message`, sem o texto).
- `vp_notify` é redefinida a partir do corpo atual (0008) e ganha `contact_message` na lista de tipos com e-mail.
- Códigos novos: `VP_CONTACT_LIMIT`, `VP_INVALID_CONTACT`.

### 3.3 Teste `011_lancamento_test.sql`

No estilo de `008`, `008b` e `010`, com prefixo de ids próprio:
- `ack_release` grava a versão e cria exatamente um aviso `release_news`; a segunda chamada não duplica; versão inexistente é recusada;
- conta sem onboarding não envia contato; conta banida não envia;
- a 4ª mensagem em 24 h dá `VP_CONTACT_LIMIT`;
- o master recebe o aviso `contact_message` com `email_status = 'pending'` e `reply_to` no payload;
- um usuário comum não lê `contact_messages`; o master lê.

## 4. Telas

### 4.1 "Sobre o VP" (`/app/sobre.html`)

Acessível no menu do avatar e no rodapé da landing. Visual Neon com `hud-panel`. Blocos:
1. **Topo:** logo VP e a frase "A várzea merece um app à altura dela."
2. **Por que o VP existe:** "A várzea é uma das maiores comunidades do futebol brasileiro, mas em qualquer canto do país ela ainda se organiza do jeito antigo: grupo de WhatsApp, caderninho e boca a boca. O VP junta tudo num lugar só (jogador, time, quadra e reserva) e dá uma cara nova para a galera interagir."
3. **Para quem:** três cards:
   - Jogador: "Sua carta de craque, com overall, atributos e divisão. Um perfil pra mostrar quem você é em campo e um jeito fácil de achar time."
   - Capitão: "Elenco organizado, convite por link, vices pra dividir a gestão e reserva de quadra sem ligação nem fila no WhatsApp."
   - Dono de quadra: "Agenda online, pedidos de reserva chegando organizados e Pix direto pra você, sem intermediário."
4. **O que já funciona:** carta de jogador, times, quadras, reservas, avisos e app instalável.
5. **O criador:** avatar da conta master (RPC público `founder_card()` que devolve só `avatar_url`, `nickname` e `username` do master), "Nicolas F. Máximo, fundador" e a bio: "21 anos, analista de dados e desenvolvedor full-stack, estudante de Análise e Desenvolvimento de Sistemas. Sonhador e empreendedor, apaixonado por futebol, do profissional à várzea." Botão "Falar com o criador".

A página é pública: o visitante sem login vê tudo, e o botão de contato leva ao login.

### 4.2 Contato (`/app/contato.html`)

- Campos assunto e mensagem, com contador de caracteres e botão "Enviar" (com trava contra duplo envio).
- Sem onboarding: "Termine sua carta para falar com o criador" e link para o onboarding.
- Sucesso: toast "Mensagem enviada! O Nicolas recebe no e-mail." e formulário limpo.
- Limite: mensagem de `VP_CONTACT_LIMIT`: "Você já mandou 3 mensagens hoje. Tente amanhã."

### 4.3 Pop-up de novidades

- Montado pelo app shell em toda página logada, depois de carregar o perfil.
- Abre quando `latest_release().version` é diferente de `profile.last_seen_release`.
- Mostra título, data, lista de itens e o botão "Ciente". Esc e clique fora não fecham.
- "Ciente" chama `ack_release`, fecha o pop-up e atualiza o sino.
- Se `ack_release` falhar, o pop-up continua aberto com a mensagem de erro.

### 4.4 Página "Novidades" (`/app/novidades.html`)

Histórico de todas as versões, da mais nova para a mais antiga. O aviso `release_news` do sino abre esta página.

### 4.5 Painel master

Seção "Mensagens de contato": as 20 mais recentes, com quem mandou (link para o perfil), assunto, data e o texto expansível.

### 4.6 Regras comuns

Sem `innerHTML`, estilo dinâmico só por classe ou `setProperty`, estados de carregando e erro, 375 px sem rolagem horizontal, alvos de toque de 44 px, foco ciano e `prefers-reduced-motion`. As novas páginas seguem o padrão do shell (`shell-early.js`, view transitions) e entram nas rotas do service worker como as outras páginas do app.

## 5. E-mail

### 5.1 Apps Script

`apps-script/avisos-email.gs` ganha o caso `contact_message`:
- assunto "Contato no VP: <assunto>";
- corpo com @username, apelido e a mensagem;
- `replyTo` igual a `payload.reply_to`;
- link para o painel master.

### 5.2 SMTP do Supabase (configuração feita pelo usuário)

Passo a passo em `docs/setup.md`, nova seção "SMTP (Gmail)":
1. Ativar a verificação em duas etapas na conta Google master.
2. Gerar uma senha de app "VarzeaPro Supabase".
3. Supabase → Authentication → Emails → SMTP Settings: host `smtp.gmail.com`, porta `465`, usuário e remetente com o Gmail master, nome do remetente "VarzeaPro".
4. Authentication → Rate Limits: aumentar o limite de e-mails por hora.
5. Authentication → Email Templates: colar os modelos em português de `docs/email-templates/` (confirmação de cadastro e recuperação de senha), com a identidade visual do VP.

## 6. Entrega

1. Plano em `docs/superpowers/plans/2026-10-19-lancamento-1.md`, execução por subagentes com revisão por tarefa e revisão final, na branch `lancamento-1`.
2. Ponto de parada: o usuário aplica `0011` e roda `011`.
3. O usuário cola o Apps Script novo, configura o SMTP e cola os modelos de e-mail.
4. Push pelo usuário com `! git -C ... push origin <sha>:main`.
5. README atualizado (seção "Atualizações") e a primeira versão de novidades coerente com ele.
6. Checklist "Lançamento 1" em `docs/checklist-manual.md`.

## 7. Critérios de pronto

- `npm test` passa.
- Teste SQL `011` passa em produção.
- Recuperação de senha chega num e-mail iCloud de teste.
- Checklist "Lançamento 1" completo em produção.
