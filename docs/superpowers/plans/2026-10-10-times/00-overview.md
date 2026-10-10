# VarzeaPro Fase 2 (Times): Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar times com escudo, elenco com capitão e vices, pedido de entrada, inclusão com vaga guardada de 48 horas, link de convite e central de notificações com e-mail para três avisos.

**Architecture:** Toda escrita passa por funções RPC `security definer` no Postgres, que validam a regra, gravam `audit_log` e criam notificações numa única transação. O frontend lê pelas políticas de RLS e chama as funções via `core/api.js`. Um job do `pg_cron` encerra prazos a cada 15 minutos; um gatilho do Apps Script envia os e-mails pendentes no mesmo intervalo.

**Tech Stack:** HTML5, CSS3, JavaScript ES2022 sem build, `@supabase/supabase-js@2.45.4` via jsDelivr ESM (inclui Realtime), Supabase (Postgres 15+, `pg_cron`, `pgcrypto`, Storage, Realtime), Vercel, Google Apps Script, Node 24 (`node --test`).

**Spec:** `docs/superpowers/specs/2026-10-10-times-design.md`. A spec da Fase 1 (`2026-10-10-fundacao-design.md`) continua valendo.

O plano está dividido em arquivos. Execute as tarefas na ordem numérica.

| Arquivo | Tarefas |
|---|---|
| `01-libs.md` | 1 e 2: `lib/team`, `validateTeam`, `lib/crest`, `lib/url`, `lib/format`, `lib/notifications` |
| `02-banco.md` | 3 a 5: tabelas, RLS e storage; funções de time e elenco; pedidos, convites, notificações e `pg_cron` |
| `03-core-e-componentes.md` | 6 e 7: `errors.js`, `api.js`, escudo, card de time, sino e navbar |
| `04-paginas.md` | 8 a 11: lista e criação de time, página do time, convite e notificações, painel, carta e perfil |
| `05-email-e-deploy.md` | 12 e 13: Apps Script de avisos, setup, checklist e verificação em produção |

## Global Constraints

- Idioma de toda UI, mensagens e documentação: português do Brasil. Commits em inglês (Conventional Commits) com o trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Sem etapa de build e sem dependências npm de runtime.
- Supabase JS fixado em `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm`.
- Nenhum `innerHTML` com dados do usuário. Use `h()` de `components/dom.js`; SVG usa `document.createElementNS`.
- Páginas nunca chamam o Supabase direto; só `core/api.js`.
- Caminhos de assets sempre absolutos (`/assets/...`).
- A chave `service_role` nunca entra no frontend nem no repositório.
- Erros de negócio do banco usam o prefixo `VP_` (padrão da Fase 1), traduzidos em `core/errors.js`. A spec cita os códigos em minúsculas (`team_full`); aqui eles viram `VP_TEAM_FULL` e assim por diante.
- Modalidades e elenco máximo: `campo` 30, `society` 20, `futsal` 15. Mínimo para jogo (só exibido): 11, 7 e 5.
- Papéis no time: `captain` (exatamente 1), `vice` (até 2), `player`.
- Prazo de recusa de inclusão e vaga guardada: 48 horas. Link de convite: 7 dias. Pedido pendente: 14 dias.
- Nome do time: 3 a 40 caracteres, único (sem diferenciar maiúsculas) entre times não dissolvidos. Sigla: `^[A-Z]{3}$`. Cores: `^#[0-9A-F]{6}$`. Ano de fundação: 1900 até o ano atual. Bairro: até 60 caracteres.
- Slug: `slugify(nome)`, até 40 caracteres, sufixo `-2`, `-3`… em colisão. O slug não muda quando o time é renomeado, para não quebrar links compartilhados.
- Código de convite: 10 caracteres do alfabeto `ABCDEFGHJKMNPQRSTUVWXYZ23456789`.
- Escudo: mesmo processamento do avatar (`processAvatar`: quadrado, até 512 px, WebP, até 2 MB), caminho `crests/{team_id}/crest.webp`.
- Tipos de notificação com e-mail: `team_inclusion`, `team_join_request`, `team_captaincy_received`.

## Esclarecimentos da spec

Decisões de detalhe tomadas ao escrever o plano. Nenhuma muda o comportamento aprovado.

1. **Migrações:** a spec cita um arquivo `0003_teams.sql`. O plano usa três: `0003_teams_schema.sql` (tabelas, RLS, storage, helpers), `0004_team_functions.sql` (time e elenco) e `0005_requests_invites_notifications.sql` (pedidos, convites, notificações e `pg_cron`). Cada uma tem seu teste SQL.
2. **Escudo:** o upload usa a função `set_team_crest(team_id, url)`, separada de `update_team`, porque o arquivo sobe depois de o time existir. O bucket aceita até 2 MB, igual ao de avatares, para reaproveitar `processAvatar`.
3. **Saída involuntária durante o prazo de recusa:** se um jogador incluído é removido do time novo, ou o time novo é dissolvido, antes de o prazo de 48h vencer, ele volta à vaga guardada, como se tivesse recusado. Saída por iniciativa própria (`leave_team`) apaga a vaga, como a spec manda.
4. **Transferência de capitania** para quem ainda está no prazo de recusa é bloqueada com `VP_INCLUSION_PENDING`.
5. **Lista de times** usa a função `list_teams(...)`, que devolve a contagem do elenco e se o usuário tem pedido pendente para cada time.
6. **Convite antes do onboarding:** o onboarding passa a aceitar `?next=`, para que quem abre um link de convite sem carta volte a ele depois de criá-la. Login por e-mail e por Google preservam o `next`; quem cria conta nova por e-mail confirma o e-mail e abre o link de novo.
7. **Painel master:** ganha só os rótulos das ações novas em "Últimas ações".

## Mapa de arquivos

```
varzeapro/
├── vercel.json                                   # + rewrites /time/:slug e /convite/:code
├── app/  times.html  time-novo.html  time.html  convite.html  notificacoes.html   (novos)
│         painel.html  perfil.html  (alterados)
├── assets/
│   ├── css/components.css                        # + estilos de time, sino e notificações
│   └── js/
│       ├── lib/         team.js  crest.js  format.js  notifications.js   (novos)
│       │                validate.js  url.js                               (alterados)
│       ├── core/        api.js  errors.js                                 (alterados)
│       ├── components/  team-crest.js  team-card.js  notification-bell.js (novos)
│       │                team-form.js  crest-upload.js                      (novos)
│       │                navbar.js  player-card.js                         (alterados)
│       └── pages/       times.js  time-novo.js  time.js  convite.js  notificacoes.js (novos)
│                        painel.js  jogador.js  perfil.js  onboarding.js  master.js   (alterados)
├── supabase/
│   ├── migrations/  0003_teams_schema.sql  0004_team_functions.sql
│   │                0005_requests_invites_notifications.sql
│   └── tests/       003_teams_schema_test.sql  004_team_functions_test.sql
│                    005_requests_invites_test.sql  cleanup.sql (alterado)
├── tests/  team.test.js  crest.test.js  format.test.js  notifications.test.js  (novos)
│           validate.test.js  url.test.js  errors.test.js                      (alterados)
├── apps-script/  avisos-email.gs  (novo)
└── docs/  setup.md  checklist-manual.md  (alterados)
```

## Pontos de verificação humana

- **Tarefas 3 a 5:** o executor escreve a migração e o teste; o usuário roda os dois no SQL Editor do Supabase e cola a saída. Não avance sem `OK`.
- **Tarefa 5:** se `create extension pg_cron` falhar, o usuário ativa `pg_cron` em Database → Extensions e roda a migração de novo.
- **Tarefa 12:** o usuário cola o novo script no projeto do Apps Script e instala o gatilho.
- **Tarefa 13:** push na `main` só com aprovação explícita; depois, o usuário roda o checklist em produção.
