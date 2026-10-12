# Fase 2.5 · Parte 5: entrega (Tarefa 10)

Leia antes `00-overview.md`.

---

### Task 10: Checklist manual e verificação em produção

**Files:**
- Modify: `docs/checklist-manual.md` (nova seção "Polimento" e linha do teste SQL `006`)

**Interfaces:**
- Consumes: tudo das Tarefas 1 a 9 já em produção.
- Produces: o checklist que fecha a Fase 2.5.

- [ ] **Step 1: Atualizar o checklist**

Em `docs/checklist-manual.md`, acrescente esta seção antes de `## Produção`:

```markdown
## Polimento
- [ ] Cadastro: o medidor muda enquanto digita (Fraca, Média, Forte, Muito forte) e o checklist marca cada item.
- [ ] "Gerar senha forte" preenche os dois campos, mostra a senha e "Copiar" funciona; o cadastro aceita a senha gerada.
- [ ] O auxílio de senha aparece também em "Nova senha" (link de recuperação) e em Perfil → Segurança.
- [ ] Onboarding, passo "Sua foto": "Criar avatar" abre o editor; salvar libera "Continuar" e a carta mostra o avatar.
- [ ] Editor: a galeria tem 12 prontos; pele, cabelo, barba, camisa e detalhe mudam a prévia na hora; "Aleatório" não apaga o número.
- [ ] Perfil: reabrir o editor traz os ajustes salvos; depois de enviar uma foto, o editor começa na galeria.
- [ ] Com time, "Usar cores do meu time" pinta a camisa nas cores do time.
- [ ] O número da camisa aparece na carta, no perfil público e no elenco; 0 e 100 são recusados.
- [ ] Criar time: bolinhas de cor e combinações prontas trocam as cores e a prévia acompanha; "Outra cor" abre o seletor do sistema.
- [ ] O escudo gerado (M3) mostra a sigla legível em cores claras e escuras, com a faixa diagonal e as três estrelas.
- [ ] Editor de avatar, seletor de cores e auxílio de senha a 375 px sem rolagem horizontal.
```

E troque a linha final de `## Produção`:

```markdown
- [ ] `npm test` passa; `supabase/tests/001` a `005` retornam OK.
```

por:

```markdown
- [ ] `npm test` passa; `supabase/tests/001` a `006` retornam OK.
```

- [ ] **Step 2: Verificação sem login em produção**

Com o Chrome headless (largura 375 px, ou um iframe de 375 px, porque o headless tem largura mínima de cerca de 500 px), confira em https://varzeapro.vercel.app:
- `/cadastro.html`: o auxílio de senha aparece; gerar uma senha acende os 4 segmentos; sem rolagem horizontal; console sem erro de CSP.
- `/nova-senha.html`: carrega sem erro no console (o formulário só aparece com o link do e-mail).
- `/`, `/login.html`: continuam respondendo 200, sem erro de CSP.

- [ ] **Step 3: Verificação com login (usuário)**

Peça ao usuário para rodar, no celular ou a 375 px, a seção "Polimento" inteira do checklist em produção, mais a linha de `## Produção` dos testes SQL. Guie bloco a bloco (senha; avatar no onboarding com uma conta nova; avatar e número no perfil; cores e escudo do time) e corrija o que falhar antes de seguir, cada correção com seu próprio commit e entrega.

- [ ] **Step 4: Commit e entrega**

```bash
git add docs/checklist-manual.md
git commit -m "docs: add polish section to manual release checklist

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, a "Rotina de entrega" de `00-overview.md`.

- [ ] **Step 5: Fechar a branch**

Use `superpowers:finishing-a-development-branch`. Com a `main` já igual à branch, a opção natural é a 1 (merge local, que vira um no-op) seguida de apagar `fase-2-5-polimento` local e remota:

```bash
git branch -d fase-2-5-polimento
git push origin --delete fase-2-5-polimento
```

- [ ] **Step 6: Atualizar a memória**

Em `memory/varzeapro-status.md`, registre que a Fase 2.5 fechou (data, commit final da `main`, migração `0006` aplicada, teste `006` OK, checklist "Polimento" aprovado pelo usuário). Em `memory/varzeapro-polish-backlog.md`, marque o backlog como entregue ou apague o arquivo e a linha dele no `MEMORY.md`. Próximo passo: Fase 3, conforme a seção 1.1 da spec da Fundação.
