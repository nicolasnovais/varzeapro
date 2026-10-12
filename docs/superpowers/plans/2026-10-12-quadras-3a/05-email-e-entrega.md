# Fase 3A · Parte 5: e-mail e entrega (Tarefa 12)

Leia antes `00-overview.md`.

---

### Task 12: E-mail da moderação, checklist "Locais" e verificação em produção

**Files:**
- Modify: `apps-script/avisos-email.gs` (dois tipos novos)
- Modify: `docs/setup.md` (seção 8: nota de atualização)
- Modify: `docs/checklist-manual.md` (seção "Locais" e linha do teste `007`)

**Interfaces:**
- Consumes: os avisos `venue_approved` e `venue_rejected`, que geram e-mail (Tarefa 3). O `payload` traz `venue_id`, `venue_name`, `venue_slug` e `note`.
- Produces: o e-mail com assunto `[VarzeaPro] Seu local {nome} foi aprovado` ou `[VarzeaPro] Seu local {nome} precisa de ajustes` e link para `/app/local.html?id={venue_id}`.

- [ ] **Step 1: Mensagens no Apps Script**

Em `apps-script/avisos-email.gs`, troque a segunda linha do comentário do topo por:

```js
 * VarzeaPro · E-mails dos avisos importantes: inclusão em time, pedido de entrada, capitania e moderação de locais.
```

e, em `mensagem_`, antes do `default:`:

```js
    case 'venue_approved':
      return {
        assunto: 'Seu local ' + p.venue_name + ' foi aprovado',
        texto: 'O ' + p.venue_name + ' passou pela moderação e já aparece na busca de quadras.',
        link: APP_URL + '/app/local.html?id=' + p.venue_id,
      };
    case 'venue_rejected':
      return {
        assunto: 'Seu local ' + p.venue_name + ' precisa de ajustes',
        texto: 'A moderação pediu ajustes no ' + p.venue_name + ': ' + p.note + '. Corrija e envie de novo.',
        link: APP_URL + '/app/local.html?id=' + p.venue_id,
      };
```

- [ ] **Step 2: Conferir a função de mensagem no Node**

```bash
node -e "
const vm = require('vm'); const fs = require('fs');
const ctx = { PropertiesService: {}, UrlFetchApp: {}, Utilities: { formatDate: () => '' }, MailApp: {}, ScriptApp: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('apps-script/avisos-email.gs', 'utf8'), ctx);
const p = { venue_id: 9, venue_name: 'Arena Centro', note: 'Foto escura' };
const a = vm.runInContext('mensagem_', ctx)({ type: 'venue_approved', payload: p });
const r = vm.runInContext('mensagem_', ctx)({ type: 'venue_rejected', payload: p });
console.log(a.assunto, '|', a.link); console.log(r.assunto, '|', r.texto);
"
```

Expected:

```
Seu local Arena Centro foi aprovado | https://varzeapro.vercel.app/app/local.html?id=9
Seu local Arena Centro precisa de ajustes | A moderação pediu ajustes no Arena Centro: Foto escura. Corrija e envie de novo.
```

- [ ] **Step 3: Documentação**

No fim da seção "## 8. Apps Script (e-mails de avisos)" de `docs/setup.md`, acrescente:

```markdown
**Atualização (Fase 3A):** o arquivo passou a mandar também os e-mails da moderação de locais (`venue_approved` e `venue_rejected`). Depois de cada mudança em `apps-script/avisos-email.gs`, abra o projeto `VarzeaPro Resumo` no Apps Script, substitua todo o conteúdo do arquivo `avisos-email.gs` pelo do repositório e salve. O gatilho de 15 minutos continua o mesmo.
```

Em `docs/checklist-manual.md`, acrescente antes de `## Produção`:

```markdown
## Locais
- [ ] "Cadastrar meu local" cria o rascunho e abre a gestão com o aviso de boas-vindas.
- [ ] CEP + "Buscar" preenche rua, bairro e cidade; CEP inexistente pede o endereço à mão.
- [ ] Pino no mapa por toque e por "Usar minha localização"; "Salvar dados" grava.
- [ ] Fotos: a fachada e até 8 no total; a nona não entra.
- [ ] Pix inválido para o tipo é recusado; o válido salva.
- [ ] Quadra com grade, pico e preços da lista; faixas sobrepostas são recusadas.
- [ ] Horário extra e bloqueio entram e saem.
- [ ] Operador por @username, até 3.
- [ ] O status lista o que falta; com tudo pronto, "Enviar para análise" mostra as duplicatas próximas antes de enviar.
- [ ] Mesmo CEP e número de um local em análise ou aprovado é recusado.
- [ ] Moderação: recusar exige motivo; o dono vê o aviso no sino e recebe e-mail em até 15 minutos.
- [ ] Aprovar: o local aparece na busca, no mapa e em /quadra/{slug} com os horários livres e o pico.
- [ ] Endereço e fachada ficam travados depois do envio.
- [ ] Suspender tira da busca; reativar devolve.
- [ ] Conta comum vê "Acesso negado" em /app/moderacao.html.
- [ ] Tudo a 375 px sem rolagem horizontal; console sem erro de CSP (mapa e ViaCEP carregam).
```

e troque a linha:

```markdown
- [ ] `npm test` passa; `supabase/tests/001` a `006` retornam OK.
```

por:

```markdown
- [ ] `npm test` passa; `supabase/tests/001` a `007` retornam OK.
```

- [ ] **Step 4: Commit e entrega**

```bash
git add apps-script/avisos-email.gs docs/setup.md docs/checklist-manual.md
git commit -m "feat: email venue moderation results and add venues checklist

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.

- [ ] **Step 5: Atualizar o Apps Script (usuário)**

Copie o arquivo para a área de transferência e peça ao usuário para substituir o conteúdo de `avisos-email.gs` no projeto `VarzeaPro Resumo` e salvar:

```powershell
Get-Content -Raw -Encoding UTF8 apps-script/avisos-email.gs | Set-Clipboard
```

- [ ] **Step 6: Verificação sem login em produção**

Com o Chrome headless (375 px; iframe de 375 px se o headless impuser largura mínima), em https://varzeapro.vercel.app:
- `/quadra/qualquer-coisa` e `/app/quadras.html` sem sessão levam ao login com `?next=` correto;
- `/app/local-novo.html` e `/app/moderacao.html` sem sessão levam ao login;
- `/`, `/login.html` e `/cadastro.html` continuam 200 e sem erro de CSP (o header mudou na Tarefa 5).

- [ ] **Step 7: Verificação com login (usuário)**

Peça ao usuário para rodar a seção "Locais" inteira do checklist em produção, com a conta master como moderador e uma segunda conta como dono, se tiver. Guie bloco a bloco:
1. cadastro e dados;
2. fotos, Pix e quadra;
3. envio e duplicidade;
4. moderação e e-mail;
5. busca e página pública;
6. suspensão.

Corrija o que falhar antes de seguir, com commit e entrega próprios.

- [ ] **Step 8: Fechar a branch e a memória**

Use `superpowers:finishing-a-development-branch`. A `main` já é igual à branch, então use a opção 1 e apague a branch local:

```bash
git checkout main && git pull --ff-only && git branch -d fase-3a-locais
```

Atualize a memória `varzeapro-phase3.md`: a 3A foi entregue, com a data, o commit final, a `0007` aplicada, o teste `007` OK e o checklist "Locais" aprovado. Escreva também que o próximo passo é escrever o plano da 3B (Reservas) pela spec `2026-10-12-quadras-design.md`.
