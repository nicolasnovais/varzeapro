# Parte 5: E-mail de avisos e publicação (Tarefas 12 e 13)

---

### Task 12: Apps Script de avisos por e-mail

**Files:**
- Create: `apps-script/avisos-email.gs`
- Modify: `docs/setup.md` (seção 8 nova no fim)

**Interfaces:**
- Consumes: `pending_email_notifications(p_limit)` e `mark_notifications_emailed(p_ids, p_status)` da Tarefa 5, chamadas com a chave `service_role` guardada nas propriedades do script.
- Produces: funções `enviarAvisos()` e `instalarGatilhoAvisos()` no mesmo projeto do resumo diário. Os nomes não colidem com `resumo-diario.gs`, porque os dois arquivos dividem o escopo global do projeto.

- [ ] **Step 1: Criar `apps-script/avisos-email.gs`**

```js
/**
 * VarzeaPro · E-mails dos avisos importantes: inclusão em time, pedido de entrada e capitania.
 * Fica no mesmo projeto do resumo diário e usa as mesmas propriedades do script.
 * Instalação: docs/setup.md, seção 8.
 */

const APP_URL = 'https://varzeapro.vercel.app';

function chamarSupabase_(funcao, corpo) {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('SUPABASE_URL');
  const chave = props.getProperty('SUPABASE_SERVICE_KEY');
  if (!url || !chave) {
    throw new Error('Configure SUPABASE_URL e SUPABASE_SERVICE_KEY em Configurações do projeto > Propriedades do script.');
  }
  // Chaves novas (sb_secret_...) não são JWT e vão só no cabeçalho apikey.
  const headers = { apikey: chave };
  if (!chave.startsWith('sb_')) headers.Authorization = 'Bearer ' + chave;

  const resposta = UrlFetchApp.fetch(url + '/rest/v1/rpc/' + funcao, {
    method: 'post',
    contentType: 'application/json',
    headers: headers,
    payload: JSON.stringify(corpo),
    muteHttpExceptions: true,
  });
  const codigo = resposta.getResponseCode();
  if (codigo < 200 || codigo >= 300) {
    throw new Error('Supabase respondeu ' + codigo + ' em ' + funcao + ': ' + resposta.getContentText());
  }
  const texto = resposta.getContentText();
  return texto ? JSON.parse(texto) : null;
}

function prazo_(iso) {
  return Utilities.formatDate(new Date(iso), 'America/Sao_Paulo', "dd/MM 'às' HH'h'mm");
}

function mensagem_(aviso) {
  const p = aviso.payload || {};
  const time = p.team_name || 'seu time';
  const link = p.team_slug ? APP_URL + '/time/' + p.team_slug : APP_URL + '/app/notificacoes.html';
  switch (aviso.type) {
    case 'team_inclusion':
      return {
        assunto: 'Você foi incluído no ' + time,
        texto: '@' + p.actor + ' incluiu você no ' + time + '. Se não quiser ficar, recuse até ' + prazo_(p.refuse_until) + '.',
        link: link,
      };
    case 'team_join_request':
      return {
        assunto: 'Pedido para entrar no ' + time,
        texto: '@' + p.actor + ' pediu para entrar no ' + time + '. Aprove ou recuse na aba Gestão do time.',
        link: link + '#gestao',
      };
    case 'team_captaincy_received':
      return {
        assunto: 'Você é o novo capitão do ' + time,
        texto: 'A capitania do ' + time + ' foi transferida para você.',
        link: link,
      };
    default:
      return null;
  }
}

function enviarAvisos() {
  const avisos = chamarSupabase_('pending_email_notifications', { p_limit: 50 }) || [];
  const enviados = [];
  const pulados = [];
  try {
    for (const aviso of avisos) {
      if (MailApp.getRemainingDailyQuota() < 1) break; // o resto sai no próximo ciclo
      const msg = mensagem_(aviso);
      if (!msg || !aviso.email) {
        pulados.push(aviso.id);
        continue;
      }
      MailApp.sendEmail({
        to: aviso.email,
        subject: '[VarzeaPro] ' + msg.assunto,
        name: 'VarzeaPro',
        body: [
          'Fala, ' + (aviso.nickname || 'craque') + '!',
          '',
          msg.texto,
          '',
          'Abra no app: ' + msg.link,
          '',
          'Para não receber estes e-mails, desligue em Perfil > Notificações.',
        ].join('\n'),
      });
      enviados.push(aviso.id);
    }
  } finally {
    // Marca o que já saiu mesmo se um envio falhar no meio, para não repetir e-mail.
    if (enviados.length) chamarSupabase_('mark_notifications_emailed', { p_ids: enviados, p_status: 'sent' });
    if (pulados.length) chamarSupabase_('mark_notifications_emailed', { p_ids: pulados, p_status: 'skipped' });
  }
}

/** Rode uma vez para agendar o envio a cada 15 minutos. */
function instalarGatilhoAvisos() {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'enviarAvisos'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('enviarAvisos').timeBased().everyMinutes(15).create();
}
```

- [ ] **Step 2: Acrescentar a seção 8 ao fim de `docs/setup.md`**

```markdown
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
```

- [ ] **Step 3: Checkpoint humano: instalar no Apps Script**

Peça ao usuário para seguir a seção 8 do `docs/setup.md`. Para testar, uma conta de teste pede para entrar num time cujo capitão tenha e-mail real; em até 15 minutos o capitão recebe "[VarzeaPro] Pedido para entrar no …". No SQL Editor, `select email_status, count(*) from public.notifications group by 1;` deve mostrar o aviso como `sent`.

- [ ] **Step 4: Commit**

```bash
git add apps-script/avisos-email.gs docs/setup.md
git commit -m "feat: add Apps Script sender for team notification emails" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Checklist de times, publicação e critérios de pronto

**Files:**
- Modify: `docs/checklist-manual.md`

**Interfaces:**
- Consumes: tudo das Tarefas 1 a 12.
- Produces: seção "Times" no checklist e a Fase 2 em produção.

- [ ] **Step 1: Acrescentar a seção "Times" ao checklist**

Em `docs/checklist-manual.md`, antes da seção `## Produção`, acrescente:
```markdown
## Times
- [ ] Criar time com escudo enviado; o time aparece na lista e os filtros de cidade, modalidade e busca funcionam.
- [ ] Sigla com número ou nome repetido mostram erro e não criam o time.
- [ ] Sem escudo enviado, o escudo gerado mostra a sigla legível nas cores do time.
- [ ] Pedido de entrada: o capitão vê o aviso no sino sem recarregar e recebe e-mail em até 15 minutos.
- [ ] Aprovar o pedido coloca o jogador no elenco; recusar avisa o jogador.
- [ ] Link de convite em /convite/{codigo} na Vercel: sem sessão vai ao login e volta; "Entrar no time" funciona.
- [ ] Convite revogado mostra "Este convite foi cancelado pelo time."
- [ ] Incluir por @username um jogador que tem time: ele entra na hora e o time antigo mostra a vaga guardada.
- [ ] O jogador incluído recebe e-mail; ao recusar, volta ao time antigo com o mesmo papel.
- [ ] Com a vaga liberada pelo capitão antigo, recusar deixa o jogador sem time (o aviso explica isso).
- [ ] Capitão não consegue sair sem passar a capitania; o novo capitão recebe e-mail.
- [ ] Terceiro vice é recusado; vice não vê "Passar capitania" nem "Dissolver time".
- [ ] Dissolver exige digitar o nome; o elenco recebe aviso e o time some da lista.
- [ ] Perfil → Notificações desligado: novos avisos importantes não geram e-mail.
- [ ] Painel mostra "Meu time"; a carta mostra o escudo do time.
- [ ] Master → "Últimas ações" mostra as ações de time com o nome do time.
```

E, na seção `## Produção`, troque:
```markdown
- [ ] `npm test` passa; `supabase/tests/001` e `002` retornam OK.
```
por:
```markdown
- [ ] /time/{slug} e /convite/{codigo} abrem na URL da Vercel.
- [ ] `npm test` passa; `supabase/tests/001` a `005` retornam OK.
```

- [ ] **Step 2: Rodar a verificação local**

Run: `npm test`
Expected: PASS em todos.

Run: `node -e "JSON.parse(require('fs').readFileSync('vercel.json','utf8'))"`
Expected: sem saída.

- [ ] **Step 3: Commit**

```bash
git add docs/checklist-manual.md
git commit -m "docs: add teams section to manual release checklist" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 4: Checkpoint humano: publicar**

Pergunte ao usuário antes de executar. Com aprovação explícita:
```bash
git push origin main
```
A Vercel publica sozinha. Confira com `curl -s -o /dev/null -w "%{http_code}" https://varzeapro.vercel.app/app/times.html` (esperado `200`).

- [ ] **Step 5: Checkpoint humano: critérios de pronto (spec seção 9)**

O usuário roda o checklist manual inteiro na URL de produção, com contas de teste, incluindo:
1. A cria um time com escudo enviado.
2. B pede para entrar e A aprova.
3. A gera um link de convite e C entra por ele.
4. A inclui D, que estava no time de E. D recusa e volta ao time de E com o papel anterior.
5. A transfere a capitania para B.
6. Os avisos chegam no sino em tempo real, e os três tipos com e-mail chegam ao Gmail.
7. `npm test` e os testes SQL `001` a `005` passam.

Expected: todos os itens marcados. Se algum falhar, use superpowers:systematic-debugging antes de corrigir.
