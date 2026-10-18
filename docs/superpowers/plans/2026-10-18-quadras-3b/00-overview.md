# VarzeaPro Fase 3B (Reservas): Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reserva de ponta a ponta, sem check-in. O capitão ou um vice pede um horário livre. O dono aceita ou recusa. O time monta a lista (elenco e até 10 convidados). Os dois lados podem cancelar dentro das regras. Pedidos sem resposta expiram, e reservas passadas se encerram sozinhas. Tudo gera aviso no sino e por e-mail.

**Architecture:**
- Regras puras de tela (rótulos, prazo de cancelamento, formato do horário em São Paulo) ficam em `assets/js/lib/reservation.js`, testadas com `node --test`.
- No banco, a migração `0008_reservations.sql` traz:
  - as tabelas `reservations` e `reservation_guests`, com restrição de exclusão (`btree_gist`) contra sobreposição;
  - RLS só de leitura;
  - funções RPC `security definer` para toda escrita;
  - `court_busy` passando a incluir as reservas;
  - a tarefa `pg_cron` `close_reservations`.
- A checagem de horário no banco (`vp_check_slot`) segue a mesma regra de `freeStarts` em `lib/schedule.js`, e os dois lados têm casos de teste equivalentes.
- As telas usam o visual Neon da Fundação Neon: shell, `hud-panel`, folha (`openSheet`) e estados padrão.

**Tech Stack:** HTML5, CSS3, JavaScript ES2022 sem build, `@supabase/supabase-js@2.45.4` via jsDelivr ESM, Supabase (Postgres 15+, `btree_gist`, `pg_cron`), Vercel, Google Apps Script, Node 24 (`node --test`).

**Spec:** `docs/superpowers/specs/2026-10-12-quadras-design.md`. Este plano cobre só a entrega 3B:
- seções 2 e 3.2;
- 4.2 e 4.4, nas partes de reserva;
- 5, nas linhas marcadas 3B;
- 6 a 9, nas partes de reserva;
- 10 e 11.

O visual segue `docs/superpowers/specs/2026-10-18-fundacao-neon-design.md`.

O plano está dividido em arquivos. Execute as tarefas na ordem numérica.

| Arquivo | Tarefas |
|---|---|
| `01-libs.md` | 1: `lib/reservation.js`, `reservationHref`, seção da nav, ação "Reservar quadra" e casos de paridade em `schedule.test.js` |
| `02-banco.md` | 2: migração `0008` e teste SQL `008` (**ponto de parada**). 3: `core/api.js`, `core/errors.js` e textos do sino |
| `03-paginas.md` | 4: pedido na página da quadra. 5: página da reserva. 6: reservas do dia na gestão do local. 7: "Minhas reservas" no Painel |
| `04-email-e-entrega.md` | 8: e-mails de reserva, checklist "Reservas" e verificação em produção |

## Global Constraints

- **Idioma:** UI, mensagens, comentários e documentação em português do Brasil. Commits em inglês (Conventional Commits), terminando com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Build e dependências:** sem etapa de build e sem dependências npm de runtime. Nenhuma biblioteca nova.
- **DOM:**
  - Nenhum `innerHTML`. Elementos HTML com `h()` de `components/dom.js`; ícones com `icon()` de `components/icons.js`.
  - Estilo dinâmico só via `el.style.setProperty`.
  - Nada de atributo `style` em HTML publicado (a CSP é `style-src 'self'`).
- **Banco:** páginas nunca chamam o Supabase direto; só `core/api.js`.
- **Caminhos:** sempre absolutos (`/assets/...`).
- **Erros:** erros de negócio do banco usam o prefixo `VP_` e são traduzidos em `core/errors.js`.
- **Fuso:** `America/Sao_Paulo`, UTC−3 fixo, sem horário de verão desde 2019. Instantes em `timestamptz`; horas da grade em `time` local.
- **Horários:**
  - Inícios a cada 30 minutos.
  - Durações de 60, 90 e 120 minutos, só as que a quadra oferece (com linha em `court_prices`).
  - Antecedência de no mínimo 1 h e no máximo 60 dias, contados do instante atual.
  - O intervalo cabe inteiro numa faixa da grade do dia da semana ou num horário extra da data, e não sobrepõe bloqueio nem reserva `pending` ou `confirmed`.
- **Preço:** preço por jogador em centavos, congelado no pedido. É o preço de pico quando o início cai numa faixa de pico do dia da semana (`starts <= início < ends`).
- **Quem faz o quê:**
  - Quem pede: capitão ou vice ativo de um time não dissolvido, em nome do próprio time.
  - Quem responde: só o dono do local (operadores não).
- **Cancelamento:**
  - O time (capitão ou vice) cancela uma reserva confirmada só até 24 h antes do início. Um pedido pendente pode ser retirado até o início.
  - O dono cancela a qualquer momento antes do fim, com motivo obrigatório.
- **Convidados:** até 10 por reserva, com conta no app (onboarding completo, não banido) e fora do elenco ativo do time.
- **Pedido sem resposta:** vira `rejected` com o motivo "sem resposta" no horário de início. Antes da 3C, toda reserva confirmada que já terminou vira `completed`.
- **Toque e movimento:** alvos de toque com no mínimo 44×44 px, foco visível em ciano e `prefers-reduced-motion` respeitado.
- **Entrega contínua:**
  - Depois de cada tarefa, `main` recebe fast-forward da branch `fase-3b-reservas` e push.
  - Exceção: das Tarefas 3 a 8, nada vai para a `main` antes de o usuário confirmar que a migração `0008` e o teste `008` rodaram (Tarefa 2, ponto de parada).

## Esclarecimentos da spec

1. **O time do pedido sai da filiação.** `request_reservation(court, starts_at, minutes, payment_mode)` não recebe o time. Ele usa o time em que quem pede é capitão ou vice ativo. Cada jogador tem no máximo uma filiação ativa.
2. **Erros extras:**

   | Código | Quando |
   |---|---|
   | `VP_DURATION_UNAVAILABLE` | Duração sem preço na quadra |
   | `VP_INVALID_RESERVATION` | Modo de pagamento ou parâmetro inválido, ou motivo com mais de 300 caracteres |
   | `VP_RESERVATION_NOT_FOUND` | Reserva inexistente ou invisível |
   | `VP_GUEST_ALREADY` | Convidado repetido |
   | `VP_GUEST_NOT_FOUND` | Remover quem não está na lista |

   A violação da restrição de exclusão (`23P01`) também vira `VP_SLOT_UNAVAILABLE`.
3. **Pedido pendente pode ser retirado pelo time até o início,** sem o limite de 24 h, que vale só para reserva confirmada. Um pedido pendente cujo início já passou fica fechado para todos até o `close_reservations` encerrá-lo.
4. **A recusa pelo dono tem motivo opcional;** o cancelamento pelo dono exige motivo (`VP_NOTE_REQUIRED`).
5. **Histórico do time para o dono:** `team_reservation_stats(team)` devolve concluídas e faltas dos últimos 180 dias. A página da reserva mostra os números ao dono quando o pedido está pendente. Antes da 3C, as faltas são sempre 0.
6. **"Minhas reservas" no Painel** mostra as próximas reservas `pending` ou `confirmed` do meu time e as em que sou convidado, via `my_upcoming_reservations()`, até 10.
7. **"Reservar quadra" na folha de ações:** para capitão e vice, substitui "Buscar quadra" (mesmo destino, `/app/quadras.html`). Os demais continuam vendo "Buscar quadra".
8. **Avisos:**
   - Ficam também no sino: `reservation_expired` (pedido sem resposta, para capitão e vices) e `reservation_guest_added` (para o convidado).
   - Vão por e-mail: `reservation_requested`, `reservation_accepted`, `reservation_rejected` e `reservation_cancelled`. A spec chama os dois do meio de `reservation_answered`; no banco eles ficam como tipos separados.
9. **Correção de um minor da 3A:** reativar um local suspenso passa a avisar com o tipo `venue_reactivated`, só no sino. Antes saía `venue_approved`, que manda o e-mail de "aprovado".
10. **A chave Pix continua fora da 3B.** Quem está na lista só passa a vê-la na 3C, junto com o BR Code. A página da reserva diz "Pagamento na chegada: Pix ou dinheiro".
11. **Modalidade do time × quadra não é checada.** Um time de society pode pedir uma quadra de campo (YAGNI).
12. **Operadores leem as reservas do local**, por RLS e pelo sino, mas não respondem nem cancelam.

## Mapa de arquivos

```
varzeapro/
├── app/reserva.html                                   (novo)
├── app/painel.html                                    # + slot "Minhas reservas"
├── assets/
│   ├── css/components.css                             # + horário clicável, folha de pedido, reserva, agenda do local
│   └── js/
│       ├── lib/  reservation.js (novo); url.js  nav.js  quick-actions.js  notifications.js  (alterados)
│       ├── components/  booking-sheet.js  venue-reservations.js  (novos); painel-view.js (alterado)
│       ├── core/  api.js  errors.js  (alterados)
│       └── pages/  reserva.js (novo); quadra.js  local.js  painel.js  (alterados)
├── supabase/migrations/0008_reservations.sql         (novo)
├── supabase/tests/008_reservations_test.sql          (novo)
├── apps-script/avisos-email.gs                        # + 4 tipos de reserva
├── tests/  reservation.test.js (novo); schedule  url  nav  quick-actions  errors  notifications  (.test.js, alterados)
└── docs/  checklist-manual.md  setup.md               # + seção "Reservas"
```

## Preparação (antes da Tarefa 1)

```bash
cd C:/Users/Nicolas/Desktop/Codigos/varzeapro
git checkout main && git pull --ff-only
git checkout -b fase-3b-reservas
npm test   # esperado: 140 testes passando
```

## Rotina de entrega de cada tarefa

Respeitando a exceção da migração:

```bash
npm test
git checkout main && git merge --ff-only fase-3b-reservas && git push origin main
git checkout fase-3b-reservas
```

Confira que a Vercel publicou (a página alterada responde 200 em https://varzeapro.vercel.app).
