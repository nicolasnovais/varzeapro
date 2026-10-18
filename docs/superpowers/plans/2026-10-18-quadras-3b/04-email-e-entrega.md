# Fase 3B · Parte 4: e-mail e entrega (Tarefa 8)

Leia antes `00-overview.md`. As Tarefas 1 a 7 já estão na `main`.

---

### Task 8: E-mails de reserva, checklist "Reservas" e verificação em produção

**Files:**
- Modify:
  - `apps-script/avisos-email.gs`
  - `docs/setup.md` (seção 8)
  - `docs/checklist-manual.md`
- Modify, fora do repositório: `C:\Users\Nicolas\.claude\projects\C--Users-Nicolas-Desktop-Codigos\memory\varzeapro-phase3.md` e `MEMORY.md`.

**Interfaces:**
- Consumes:
  - Tipos com e-mail definidos em `vp_notify` (Tarefa 2): `reservation_requested`, `reservation_accepted`, `reservation_rejected` e `reservation_cancelled`.
  - Campos do payload: `reservation_id`, `starts_at`, `minutes`, `court_name`, `venue_name`, `team_name`, `actor`, `reason` e `by`.
- Produces: o checklist que fecha a entrega 3B.

- [ ] **Step 1: Textos de e-mail (`apps-script/avisos-email.gs`)**

1. **Comentário do topo:** troque a primeira linha do comentário do topo por:

   ```js
    * VarzeaPro · E-mails dos avisos importantes: time, moderação de locais e reservas.
   ```

2. **Função auxiliar:** logo depois da função `prazo_`, acrescente:

   ```js
   function horario_(p) {
     return prazo_(p.starts_at) + ' (' + (p.minutes === 60 ? '1 h' : p.minutes === 90 ? '1 h 30' : '2 h') + ')';
   }
   ```

3. **Casos novos:** dentro do `switch` de `mensagem_`, antes de `default:`, acrescente:

   ```js
       case 'reservation_requested':
         return {
           assunto: 'Novo pedido de reserva: ' + p.court_name + ', ' + prazo_(p.starts_at),
           texto: '@' + p.actor + ' (' + time + ') pediu o ' + p.court_name + ' do ' + p.venue_name + ' em ' + horario_(p)
             + '. Aceite ou recuse no app. Sem resposta até o início, o pedido expira.',
           link: APP_URL + '/app/reserva.html?id=' + p.reservation_id,
         };
       case 'reservation_accepted':
         return {
           assunto: 'Reserva aceita: ' + p.venue_name + ', ' + prazo_(p.starts_at),
           texto: 'O ' + p.venue_name + ' confirmou a reserva do ' + time + ' no ' + p.court_name + ' em ' + horario_(p)
             + '. Monte a lista e chame os convidados pelo app.',
           link: APP_URL + '/app/reserva.html?id=' + p.reservation_id,
         };
       case 'reservation_rejected':
         return {
           assunto: 'Reserva recusada: ' + p.venue_name + ', ' + prazo_(p.starts_at),
           texto: 'O ' + p.venue_name + ' recusou a reserva do ' + time + ' em ' + horario_(p)
             + (p.reason ? ': ' + p.reason + '.' : '.') + ' Escolha outro horário no app.',
           link: APP_URL + '/app/reserva.html?id=' + p.reservation_id,
         };
       case 'reservation_cancelled':
         return {
           assunto: 'Reserva cancelada: ' + p.court_name + ', ' + prazo_(p.starts_at),
           texto: p.by === 'owner'
             ? 'O ' + p.venue_name + ' cancelou a reserva do ' + time + ' em ' + horario_(p) + ': ' + p.reason + '.'
             : 'O ' + time + ' cancelou a reserva do ' + p.court_name + ' em ' + horario_(p) + '. O horário voltou a ficar livre.',
           link: APP_URL + '/app/reserva.html?id=' + p.reservation_id,
         };
   ```

Confira a sintaxe com `node --check apps-script/avisos-email.gs`. O arquivo é JavaScript puro; as APIs do Google só existem em tempo de execução.

- [ ] **Step 2: Setup e checklist**

No fim da seção 8 de `docs/setup.md`, acrescente:

```markdown
**Atualização (Fase 3B):** o arquivo passou a mandar também os e-mails de reserva (`reservation_requested`, `reservation_accepted`, `reservation_rejected` e `reservation_cancelled`). Substitua o conteúdo de `avisos-email.gs` no Apps Script pelo do repositório e salve. A migração `0008` agenda o job `vp-close-reservations` no `pg_cron`, que expira pedidos sem resposta e encerra reservas passadas a cada 15 minutos; ele aparece em `select jobname, schedule, active from cron.job;`.
```

Em `docs/checklist-manual.md`, acrescente esta seção antes de `## Fundação Neon`:

```markdown
## Reservas
- [ ] Página da quadra, como capitão ou vice: aparece "Toque num horário para pedir a reserva"; como jogador comum, "Só o capitão ou um vice do time pede reserva"; sem time, "Entre num time para pedir reserva".
- [ ] Tocar num horário abre a folha "Pedir reserva" com local, horário, duração, valor (com "pico" quando for o caso) e "Quem paga"; "Pedir reserva" leva à página da reserva com o toast de pedido enviado.
- [ ] O horário pedido some da agenda livre para todos; pedir o mesmo horário com outro time mostra "Esse horário acabou de ser reservado".
- [ ] O dono e os operadores recebem o aviso no sino; o dono recebe o e-mail "Novo pedido de reserva" em até 15 minutos.
- [ ] Gestão do local → "Reservas": o pedido aparece no dia certo com "Aceitar" e "Recusar"; operador não tem esses botões (só vê pela página da reserva).
- [ ] Aceitar: o capitão e os vices recebem o aviso e o e-mail "Reserva aceita"; o status vira "Confirmada".
- [ ] Recusar com motivo: o time vê o motivo na página da reserva e no aviso.
- [ ] Lista: elenco aparece com Capitão, Vice e Elenco; adicionar convidado por @username funciona; jogador do elenco é recusado; o 11º convidado é recusado; o convidado recebe o aviso e vê a reserva em "Minhas reservas".
- [ ] Time cancela uma reserva confirmada com mais de 24 h: o dono é avisado. Com menos de 24 h, aparece "Faltam menos de 24 horas…" e não há botão.
- [ ] Pedido pendente pode ser retirado pelo time ("Retirar pedido").
- [ ] Dono cancela uma confirmada só com motivo; o time recebe o aviso e o e-mail.
- [ ] Um pedido sem resposta até o horário vira "Recusada" com motivo "sem resposta" e aviso ao time (em até 15 minutos depois do início).
- [ ] Painel: "Minhas reservas" mostra as próximas do time e as em que sou convidado; sem nenhuma, mostra o estado vazio.
- [ ] Hexágono, como capitão ou vice: a primeira ação é "Reservar quadra".
- [ ] Reativar um local suspenso avisa no sino ("foi reativado") e não manda o e-mail de aprovação.
- [ ] Tudo a 375 px sem rolagem horizontal; console sem erro de CSP.
```

E troque a última linha de `## Produção`, `` - [ ] `npm test` passa; `supabase/tests/001` a `007` retornam OK. ``, por:

```markdown
- [ ] `npm test` passa; `supabase/tests/001` a `008` retornam OK.
```

- [ ] **Step 3: Commit e entrega**

```bash
node --check apps-script/avisos-email.gs
npm test
git add apps-script/avisos-email.gs docs/setup.md docs/checklist-manual.md
git commit -m "feat: email reservation updates and add reservations checklist

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Faça a rotina de entrega.

- [ ] **Step 4: Apps Script (usuário)**

Copie o arquivo para a área de transferência:

```powershell
Get-Content -Raw -Encoding UTF8 apps-script/avisos-email.gs | Set-Clipboard
```

Peça ao usuário para substituir o conteúdo de `avisos-email.gs` no projeto `VarzeaPro Resumo` e salvar. Não é preciso reinstalar o gatilho.

- [ ] **Step 5: Verificação sem login em produção**

Em https://varzeapro.vercel.app:
- `curl -sI https://varzeapro.vercel.app/app/reserva.html | grep -i "^HTTP"` responde 200.
- `/app/reserva.html?id=1` sem sessão leva ao login, sem erro de CSP. Confira com o Chrome headless: o print mostra a tela de login.
- `/quadra/{slug}` de um local aprovado continua abrindo depois do login (fica para o usuário).

- [ ] **Step 6: Verificação com login (usuário)**

Guie o usuário bloco a bloco pela seção "Reservas" do checklist, em produção. Ele vai precisar de três contas:
- **Master:** capitão de time e dono da Arena Teste.
- **Janaina:** moderadora.
- **Uma terceira conta:** capitão ou vice de outro time, para o teste de sobreposição. Se ela não existir, crie-a.

Blocos sugeridos:
1. Pedido.
2. Resposta do dono.
3. Lista e convidados.
4. Cancelamentos.
5. Expiração. Peça um horário cerca de 1 h 30 à frente e não responda; confira depois do início.
6. Painel e hexágono.
7. Reativação.

Corrija o que falhar com um commit e uma entrega por correção.

Atenção a um conflito: o dono da Arena Teste também é capitão. Se ele pedir reserva no próprio local, o banco trata o cancelamento dele como "do time" (Esclarecimento 3). Para os testes do dono, o pedido deve vir de **outra** conta.

- [ ] **Step 7: Fechar a branch e a memória**

Com o checklist aprovado:

```bash
git checkout main && git pull --ff-only
git branch -d fase-3b-reservas
```

Atualize `varzeapro-phase3.md` na memória:
- A 3B foi concluída, com a data, o commit final e a migração `0008` aplicada.
- As pendências menores.
- O próximo passo é o plano da 3C (check-in e pagamento) a partir da spec.

Atualize também a linha correspondente em `MEMORY.md`.
