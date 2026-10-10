# VarzeaPro — Fase 2: Times (Design)

- **Data:** 2026-10-10
- **Status:** aprovado em sessão de brainstorming, aguardando revisão da spec escrita
- **Depende de:** Fase 1 (`2026-10-10-fundacao-design.md`)

## 1. Objetivo

Jogadores criam times, montam o elenco e trocam de time sob regras claras. A fase entrega cadastro de time com escudo, elenco com capitão e vices, três formas de entrada (pedido, inclusão pelo capitão e link de convite), troca de time com vaga guardada e uma central de notificações com e-mail para os avisos que exigem ação.

As regras de time já fixadas na spec da Fase 1 (seção 2.3) continuam valendo. Esta spec detalha a parte delas que não depende de campeonato.

## 2. Decisões

| Tema | Decisão |
|---|---|
| Quem cria time | Qualquer jogador com onboarding completo. A Fase 7 passará a exigir o plano Capitão; quem já tiver time o mantém. |
| Modalidade | Fixa por time: `campo`, `society` ou `futsal`. Não muda depois de criado. |
| Elenco máximo | Campo 30, society 20, futsal 15. O mínimo (11, 7 e 5) só vale para marcar jogo, na Fase 4. |
| Papéis | Exatamente 1 capitão e até 2 vices por time. |
| Escudo | Upload de imagem com corte quadrado. Sem upload, o app gera um escudo com a sigla e as duas cores do time. |
| Entrada no time | Pedido do jogador (o capitão ou um vice aprova), inclusão por @username (vale na hora) e link de convite (vale na hora). |
| Link de convite | `/convite/{codigo}`, expira em 7 dias, pode ser revogado, sem limite de usos. |
| Pedidos pendentes | Expiram em 14 dias. Um jogador tem no máximo 1 pedido pendente por time. |
| Troca por inclusão | Vale na hora. O time antigo guarda a vaga por 48 horas. Se o jogador recusar nesse prazo, volta ao time antigo com o mesmo papel. |
| Troca por iniciativa própria | Pedido aprovado ou entrada por link trocam o time na hora, sem vaga guardada e sem prazo de recusa. |
| Notificações | Central no app para todos os avisos. E-mail só para três avisos que exigem ação (seção 7). |
| Onde fica a lógica | Funções RPC no Postgres (`security definer`) e `pg_cron` para prazos. O frontend só lê pelas políticas de RLS e escreve chamando as funções. |

## 3. Modelo de dados

Migração `supabase/migrations/0003_teams.sql`. Os nomes seguem o padrão da Fase 1: inglês e snake_case.

### 3.1 `teams`

```
teams
  id bigint identity pk
  slug text unique                 -- usado em /time/{slug}
  name text                        -- 3 a 40 caracteres; único sem diferenciar maiúsculas
  tag char(3)                      -- ^[A-Z]{3}$
  modality text                    -- campo | society | futsal; imutável
  region_id bigint -> regions
  neighborhood text null           -- até 60 caracteres
  founded_year smallint null       -- 1900 até o ano atual
  crest_url text null
  color_primary text               -- ^#[0-9A-F]{6}$
  color_secondary text             -- ^#[0-9A-F]{6}$
  created_by uuid -> profiles
  created_at, updated_at timestamptz
  dissolved_at timestamptz null    -- exclusão lógica
```

Um time dissolvido some das listas e da busca, mas a linha fica no banco porque a Fase 4 liga jogos a ele. O nome e o slug de um time dissolvido ficam livres para reuso: o índice único vale só para `dissolved_at is null`.

### 3.2 `team_members`

```
team_members
  id bigint identity pk
  team_id bigint -> teams
  profile_id uuid -> profiles
  role text                        -- captain | vice | player
  status text                      -- active | reserved
  joined_via text                  -- founder | request | inclusion | invite_link
  joined_at timestamptz
  refuse_until timestamptz null    -- prazo de recusa de uma inclusão
  reserved_until timestamptz null  -- prazo da vaga guardada
```

Restrições:

- Índice único parcial em `profile_id` onde `status = 'active'`: um time ativo por jogador.
- Índice único parcial em `team_id` onde `role = 'captain'` e `status = 'active'`: um capitão por time.
- As funções recusam um terceiro vice.
- Uma linha `reserved` guarda o papel que o jogador tinha no time antigo. Ela conta no limite do elenco, o que garante a volta.

### 3.3 `team_invites`

```
team_invites
  id bigint identity pk
  code text unique                 -- 10 caracteres aleatórios, alfabeto sem ambíguos
  team_id bigint -> teams
  created_by uuid -> profiles
  created_at timestamptz
  expires_at timestamptz           -- created_at + 7 dias
  revoked_at timestamptz null
  uses integer default 0
```

### 3.4 `requests`

Tabela genérica, prevista na spec da Fase 1. Nesta fase existe só o tipo `team_join`.

```
requests
  id bigint identity pk
  type text                        -- team_join
  requester_id uuid -> profiles
  team_id bigint -> teams
  status text                      -- pending | approved | rejected | canceled | expired
  decided_by uuid null -> profiles
  created_at timestamptz
  decided_at timestamptz null
```

Índice único parcial em `(requester_id, team_id)` onde `status = 'pending'`.

### 3.5 `notifications`

```
notifications
  id bigint identity pk
  profile_id uuid -> profiles      -- destinatário
  type text                        -- ver seção 7.1
  payload jsonb                    -- time, ator, prazo e o que a tela precisar
  read_at timestamptz null
  email_status text null           -- null (sem e-mail) | pending | sent | skipped
  created_at timestamptz
```

A tabela entra na publicação do Supabase Realtime.

### 3.6 Mudanças no que existe

- `profiles` ganha `email_notifications boolean not null default true`.
- Novo bucket `crests` no Storage: leitura pública, escrita pelo capitão e pelos vices na pasta `{team_id}/`, imagens até 1 MB (`image/webp`, `image/jpeg`, `image/png`).

## 4. Regras e funções RPC

Todas as funções são `security definer`, com `search_path` fixo. Antes de agir, cada uma:

1. recusa conta banida (`current_user_banned()`) e conta sem onboarding;
2. trava as linhas envolvidas com `select ... for update`;
3. valida a regra e lança erro com código próprio (seção 6);
4. grava a mudança, registra em `audit_log` e cria as notificações.

### 4.1 Time

| Função | Quem | O que faz |
|---|---|---|
| `create_team(name, tag, modality, region_id, neighborhood, founded_year, color_primary, color_secondary)` | Jogador que não é capitão de outro time | Cria o time e faz do autor o capitão. Se ele era jogador ou vice de outro time, sai dele sem vaga guardada. Gera o slug a partir do nome, com sufixo numérico em caso de colisão. Devolve `id` e `slug`. |
| `update_team(team_id, ...)` | Capitão ou vice | Edita nome, sigla, região, bairro, ano, cores e `crest_url`. Não muda a modalidade. |
| `dissolve_team(team_id)` | Capitão | Marca `dissolved_at`, remove todos os membros, apaga as vagas guardadas que apontam para o time, cancela pedidos e revoga convites. Avisa o elenco. |

### 4.2 Elenco

| Função | Quem | O que faz |
|---|---|---|
| `include_player(team_id, username)` | Capitão ou vice | Inclui o jogador como `player` com `refuse_until = now() + 48h`. Recusa capitão de outro time e elenco cheio. Se o alvo tinha time, a linha antiga vira `reserved` com `reserved_until = now() + 48h`. Avisa o alvo com e-mail e avisa o capitão do time antigo. |
| `respond_inclusion(team_id, accept)` | O jogador incluído, dentro do prazo | Aceitar limpa `refuse_until` e apaga a vaga guardada. Recusar apaga a linha no time novo e, se a vaga guardada ainda existir, a reativa com o papel antigo. Se não existir, o jogador fica sem time. |
| `release_reservation(team_id, profile_id)` | Capitão do time antigo | Apaga a vaga guardada. O jogador é avisado de que, se recusar, ficará sem time. |
| `remove_player(team_id, profile_id)` | Capitão remove qualquer membro; vice remove só `player` | Remove o membro e o avisa. |
| `leave_team(team_id)` | Qualquer membro, exceto o capitão | Sai do time. |
| `set_vice(team_id, profile_id, is_vice)` | Capitão | Promove a vice ou rebaixa a jogador. |
| `transfer_captaincy(team_id, profile_id)` | Capitão | O alvo, membro ativo, vira capitão; o capitão antigo vira `player`. Avisa o novo capitão com e-mail. |

Se o papel antigo de quem volta for `vice` e o time já tiver 2 vices, o jogador volta como `player`.

`include_player` recusa um jogador que ainda está dentro do prazo de recusa de outra inclusão (`inclusion_pending`). Isso evita cadeias de vagas guardadas.

Sempre que o jogador muda de time por iniciativa própria (`create_team`, pedido aprovado, `join_by_invite` ou `leave_team`), as vagas guardadas em nome dele são apagadas e o prazo de recusa em aberto se encerra.

### 4.3 Pedidos e convites

| Função | Quem | O que faz |
|---|---|---|
| `request_join(team_id)` | Jogador que não é capitão e não está no time | Cria o pedido. Recusa time cheio e pedido pendente repetido. Avisa capitão e vices com e-mail. |
| `answer_request(request_id, approve)` | Capitão ou vice | Aprovar move o jogador para o time na hora, sem vaga guardada, e cancela os outros pedidos pendentes dele. Recusar fecha o pedido. Avisa o jogador. |
| `cancel_request(request_id)` | Autor do pedido | Cancela o pedido. |
| `create_invite(team_id)` | Capitão ou vice | Cria um link de 7 dias e devolve o código. |
| `revoke_invite(code)` | Capitão ou vice | Marca `revoked_at`. |
| `invite_preview(code)` | Qualquer pessoa logada | Devolve nome, escudo, modalidade e tamanho do elenco do time, ou o erro do convite. |
| `join_by_invite(code)` | Jogador que não é capitão | Move o jogador para o time na hora, sem vaga guardada e sem prazo de recusa. Incrementa `uses`. Avisa capitão e vices. |

### 4.4 Notificações

| Função | Quem | O que faz |
|---|---|---|
| `mark_notifications_read(ids)` | Destinatário | Marca como lidas. Sem `ids`, marca todas. |
| `pending_email_notifications(limit)` | Só `service_role` | Devolve avisos com `email_status = 'pending'` junto com o e-mail do destinatário, lido de `auth.users`. |
| `mark_notifications_emailed(ids, status)` | Só `service_role` | Grava `sent` ou `skipped`. |

Ao criar um aviso de um dos tipos com e-mail, a função grava `pending` se o destinatário tem `email_notifications = true`, e `skipped` se não tem.

### 4.5 Tarefa periódica

Um job do `pg_cron` roda a função `process_team_deadlines()` a cada 15 minutos. Ela:

- consolida inclusões com `refuse_until` vencido (limpa o campo e apaga a vaga guardada correspondente);
- apaga vagas guardadas com `reserved_until` vencido;
- marca como `expired` os pedidos pendentes com mais de 14 dias.

### 4.6 Leitura (RLS)

- `teams` e `team_members` com `status = 'active'`: leitura para qualquer usuário logado, exceto times dissolvidos.
- Vagas guardadas: o próprio jogador, o capitão e os vices do time que guarda a vaga.
- `requests`: o autor, o capitão e os vices do time.
- `team_invites`: o capitão e os vices do time. Quem tem o link usa `invite_preview`.
- `notifications`: só o destinatário.
- Nenhuma dessas tabelas aceita `insert`, `update` ou `delete` direto. Toda escrita passa pelas funções.

## 5. Telas e componentes

O frontend segue o padrão da Fase 1: HTML estático em `app/`, um script por página em `assets/js/pages/` e componentes em `assets/js/components/`.

### 5.1 Páginas novas

- **`app/times.html`:** lista de times com filtros de região e modalidade e busca por nome. Cada card mostra escudo, nome, sigla, modalidade e elenco (ex.: 14/20). O botão "Pedir para entrar" vira "Pedido enviado" e permite cancelar. No topo, o botão "Criar time".
- **`app/time-novo.html`:** formulário de criação com preview ao vivo do escudo. Depois de criar, sobe o escudo (se houver) e leva para a página do time.
- **`app/time.html`**, servida em `/time/{slug}`: escudo, dados e elenco em cartas mini, agrupado em capitão, vices e jogadores. Membros com prazo de recusa aberto aparecem com o selo "pendente". Para capitão e vices, a aba **Gestão** reúne:
  - incluir jogador por @username;
  - gerar, copiar e revogar links de convite, com botão de compartilhar no WhatsApp (`https://wa.me/?text=`);
  - pedidos pendentes com Aprovar e Recusar;
  - vagas guardadas com "Liberar vaga";
  - promover e rebaixar vice, transferir capitania e remover jogador;
  - editar o time e dissolvê-lo, com confirmação pelo nome digitado.
- **`app/convite.html`**, servida em `/convite/{codigo}`: mostra o time e o botão "Entrar no time". Sem sessão, leva ao login ou cadastro e volta depois pelo `safeNextPath`. Avisa antes de confirmar se o jogador vai deixar o time atual.
- **`app/notificacoes.html`:** lista completa de avisos, com "Marcar todas como lidas".

### 5.2 Componentes e bibliotecas novos

- **`components/team-crest.js`:** mostra a imagem do escudo ou o SVG gerado.
- **`components/team-card.js`:** card de time da lista.
- **`components/notification-bell.js`:** sino na navbar com contador e os 10 avisos mais recentes. Avisos de inclusão trazem "Aceitar" e "Recusar" com o prazo à vista. Atualiza por Realtime.
- **`lib/crest.js`:** gera o SVG do escudo a partir da sigla e das cores e escolhe a cor da sigla pelo contraste.
- **`lib/validate.js`:** ganha `validateTeam` (nome, sigla, cores, ano).
- **`lib/url.js`:** ganha a leitura do slug do time e do código do convite pelo caminho.

### 5.3 Mudanças no que existe

- **`painel.html`:** bloco "Meu time" com escudo, nome e papel, ou atalhos para criar e procurar time. Se houver inclusão com prazo aberto, faixa "Você tem até {data} para recusar".
- **`player-card.js` e `jogador.html`:** a carta mostra o escudo do time atual.
- **`perfil.html`:** seção "Notificações" com o opt-out de e-mail.
- **`navbar.js`:** link "Times" e o sino.
- **`vercel.json`:** rewrites de `/time/:slug` e `/convite/:code`.
- **`master.html`:** sem mudança. As ações novas aparecem em "Últimas ações" pelo `audit_log`.

## 6. Erros

Cada função lança uma exceção com código próprio no campo `message` (ex.: `team_full`). O `core/errors.js` traduz o código para português. Códigos mínimos:

| Código | Mensagem |
|---|---|
| `team_full` | O elenco está cheio (máx. {n} no {modalidade}). |
| `team_name_taken` | Já existe um time com esse nome. |
| `already_captain` | Você é capitão de outro time. Transfira a capitania ou dissolva o time antes. |
| `target_is_captain` | Esse jogador é capitão de outro time e não pode ser incluído. |
| `already_member` | Esse jogador já está no time. |
| `inclusion_pending` | Esse jogador tem uma inclusão em outro time ainda em aberto. Tente depois do prazo. |
| `player_not_found` | Nenhum jogador com esse @username. |
| `not_team_staff` | Só o capitão ou um vice pode fazer isso. |
| `not_captain` | Só o capitão pode fazer isso. |
| `captain_cannot_leave` | Transfira a capitania ou dissolva o time antes de sair. |
| `vice_limit` | O time já tem 2 vices. |
| `request_pending` | Você já tem um pedido pendente para esse time. |
| `refuse_window_closed` | O prazo para recusar já passou. |
| `invite_expired` | Este convite expirou. |
| `invite_revoked` | Este convite foi cancelado pelo time. |
| `invite_not_found` | Convite não encontrado. |
| `team_dissolved` | Este time não existe mais. |

Quando duas ações disputam o mesmo jogador ou a última vaga, os índices únicos e o `for update` decidem a vencedora; a outra recebe o erro correspondente. Os botões ficam desativados durante a chamada, e a faixa vermelha de sem conexão da Fase 1 continua valendo.

## 7. E-mail de avisos

### 7.1 Tipos de aviso

| Tipo | Destinatário | E-mail |
|---|---|---|
| `team_inclusion` | Jogador incluído | Sim |
| `team_join_request` | Capitão e vices | Sim |
| `team_captaincy_received` | Novo capitão | Sim |
| `team_player_transferred_out` | Capitão do time antigo | Não |
| `team_reservation_released` | Jogador com vaga guardada | Não |
| `team_inclusion_refused` | Capitão e vices do time novo | Não |
| `team_request_answered` | Autor do pedido | Não |
| `team_joined_by_invite` | Capitão e vices | Não |
| `team_removed` | Jogador removido | Não |
| `team_vice_changed` | Jogador promovido ou rebaixado | Não |
| `team_dissolved` | Elenco | Não |

### 7.2 Envio

O arquivo `apps-script/avisos-email.gs` roda num gatilho de 15 minutos no mesmo projeto do resumo diário e reusa as propriedades `SUPABASE_URL` e `SUPABASE_SERVICE_KEY`. A cada execução:

1. chama `pending_email_notifications(50)`;
2. envia cada aviso com `MailApp.sendEmail`: assunto curto, uma frase e o link para `/app/notificacoes.html`;
3. chama `mark_notifications_emailed` com os enviados;
4. para quando `MailApp.getRemainingDailyQuota()` chegar a zero; os restantes saem no ciclo seguinte.

A cota da conta Gmail gratuita fica perto de 100 e-mails por dia. Se não bastar, a Fase 7 troca o envio por um provedor como o Resend. O `docs/setup.md` ganha a seção de instalação do gatilho.

## 8. Testes

- **JavaScript (`node --test`):** `validateTeam`, `lib/crest.js` (SVG válido e contraste da sigla) e as funções novas de `lib/url.js`.
- **SQL (`supabase/tests/003_teams_test.sql`):**
  - criar time e recusar nome repetido;
  - limite de elenco, contando vaga guardada;
  - inclusão de jogador com time: aceitar; recusar e voltar ao time antigo; recusar depois da vaga liberada e ficar sem time;
  - `process_team_deadlines()` consolidando inclusão, liberando vaga e expirando pedido;
  - pedido aprovado e recusado; pedido repetido recusado;
  - convite válido, expirado e revogado;
  - transferência de capitania; capitão impedido de sair; limite de vices;
  - dissolução;
  - RLS: um estranho não lê pedidos, convites, vagas guardadas nem notificações alheias, e ninguém escreve direto nas tabelas.
- `supabase/tests/cleanup.sql` passa a limpar as tabelas novas.
- `docs/checklist-manual.md` ganha a seção "Times".

## 9. Critérios de pronto

Em produção, com contas de teste:

1. A cria um time com escudo enviado.
2. B pede para entrar e A aprova.
3. A gera um link de convite e C entra por ele.
4. A inclui D, que estava no time de E. D recusa e volta ao time de E com o papel anterior.
5. A transfere a capitania para B.
6. Os avisos chegam no sino em tempo real, e os três tipos com e-mail chegam ao Gmail dos destinatários.
7. Todos os testes JavaScript e SQL passam, e o checklist manual passa por completo.

## 10. Fora do escopo

- Campeonatos e o bloqueio de transferência durante campeonato (Fase 6).
- Post de transferência no feed (Fase 7).
- Jogos e o mínimo de elenco para marcar jogo (Fase 4).
- Exigência do plano Capitão para criar time (Fase 7).
- Moderação de escudos impróprios além do banimento que já existe.
