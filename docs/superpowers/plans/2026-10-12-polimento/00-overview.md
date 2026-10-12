# VarzeaPro Fase 2.5 (Polimento): Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o gerador de avatar com número da camisa, o auxílio de criação de senha e o seletor de cores de time com o escudo gerado M3.

**Architecture:** Toda a lógica de desenho e de senha mora em módulos puros de `assets/js/lib/` (testados com `node --test`): eles descrevem SVGs como árvores de nós `[tag, attrs, ...filhos]`, que um único renderizador de DOM (`components/svg.js`) transforma em elementos com `createElementNS`. O avatar gerado é desenhado num canvas e sobe pelo mesmo caminho da foto, então carta, perfil e elenco não mudam. O banco ganha só duas colunas em `profiles`, validadas por um gatilho.

**Tech Stack:** HTML5, CSS3, JavaScript ES2022 sem build, `@supabase/supabase-js@2.45.4` via jsDelivr ESM, Supabase (Postgres 15+, Storage), Vercel, Node 24 (`node --test`).

**Spec:** `docs/superpowers/specs/2026-10-12-polimento-design.md`. As specs das Fases 1 e 2 continuam valendo.

O plano está dividido em arquivos. Execute as tarefas na ordem numérica.

| Arquivo | Tarefas |
|---|---|
| `01-libs.md` | 1 a 4: `lib/shade`, paleta de time, `lib/avatar`, `lib/password`, escudo M3 com `components/svg` |
| `02-senha-e-cores.md` | 5 e 6: `password-helper` nas três telas de senha; `color-picker` no formulário de time |
| `03-banco.md` | 7: migração `0006`, teste SQL `006`, mensagens de erro, campos da API e validação do número |
| `04-avatar.md` | 8 e 9: editor de avatar; ligação com onboarding, perfil e carta |
| `05-entrega.md` | 10: checklist manual, verificação em produção e memória |

## Global Constraints

- Idioma de toda UI, mensagens e documentação: português do Brasil. Commits em inglês (Conventional Commits) terminando com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Sem etapa de build e sem dependências npm de runtime.
- Nenhum `innerHTML`. Elementos HTML com `h()` de `components/dom.js`; SVG com `renderSvg()` de `components/svg.js` (Tarefa 4), que usa `document.createElementNS`.
- SVGs gerados usam só atributos de apresentação (`fill`, `stroke`, `opacity`...). Nunca `style`, porque a CSP tem `style-src 'self'` sem `unsafe-inline`.
- Todo `id` dentro de um SVG gerado leva um prefixo único por instância, para dois desenhos na mesma página não dividirem gradientes.
- Páginas nunca chamam o Supabase direto; só `core/api.js`.
- Caminhos de assets sempre absolutos (`/assets/...`).
- Erros de negócio do banco usam o prefixo `VP_`, traduzidos em `core/errors.js`.
- Cores no formato `#RRGGBB` em maiúsculas.
- Número da camisa: inteiro de 1 a 99, opcional, não precisa ser único no time.
- `avatar_config`: objeto JSON de até 2048 bytes (`octet_length(avatar_config::text)`), opcional.
- Avatar exportado: 512×512, WebP qualidade 0.9, JPEG se o navegador não gerar WebP, até 2 MB (limite do bucket `avatars`).
- Senha mínima (bloqueia o envio): 8 caracteres, com letra e número, igual a `validatePassword`. Gerador: 16 caracteres por padrão, `crypto.getRandomValues`, sem `0 O o 1 l I`.
- Escudo gerado: só o modelo M3. Sem coluna nova em `teams`.
- Entrega contínua: depois de cada tarefa, `main` recebe fast-forward da branch `fase-2-5-polimento` e push, para chegar à Vercel. Exceção: o commit da API da Tarefa 7 (`PUBLIC_COLUMNS`/`EDITABLE_FIELDS`) e as Tarefas 8 e 9 gravam ou leem colunas novas e só vão para a `main` depois de o usuário confirmar que a migração `0006` rodou.

## Esclarecimentos da spec

Decisões de detalhe tomadas ao escrever o plano. Nenhuma muda o comportamento aprovado.

1. **Árvore em vez de string:** a spec fala em `avatarSvg(cfg)` devolvendo uma string. Para respeitar a regra "nenhum `innerHTML`", `lib/avatar.js` expõe `avatarTree(cfg, opts)`, que devolve uma árvore de nós `[tag, attrs, ...filhos]`. `components/svg.js` vira essa árvore em DOM. O mesmo vale para o escudo: `crestTree(team, opts)` fica em `lib/crest.js`, e `team-crest.js` só renderiza.
2. **Avatar quadrado:** o mockup mostrava o avatar dentro de um círculo com anel neon. O arquivo exportado é um quadrado cheio (fundo de holofote até as bordas), porque a carta recorta a foto com outro formato (`border-radius: 50% 50% 12% 12%`) e o upload já desenha o anel neon via CSS. Assim não sobram cantos transparentes ou pretos (no fallback JPEG).
3. **Número no elenco:** o elenco em `pages/time.js` já mostra cada jogador como carta (`renderPlayerCard`). O número entra na carta, então aparece no elenco sem mexer em `time.js`.
4. **Aleatório e presets não mexem no número:** `randomAvatarConfig()` e `AVATAR_PRESETS` vêm com `number: null`; o editor sempre aplica por cima o número que está no campo.
5. **Salvar avatar grava o número:** salvar o avatar grava `shirt_number = config.number` (nulo se o campo do editor estiver vazio). Mudar o número no formulário do perfil não regenera a imagem.
6. **Gatilho separado:** a validação de `shirt_number` e `avatar_config` fica num gatilho próprio (`profiles_check_avatar`), para não reescrever a função grande `profiles_before_write` da Fase 1.
7. **Formulário de edição do time** (`pages/time.js`) não tem prévia ao vivo hoje e continua sem; ganha só o seletor de cores, que vem do `teamFieldset` compartilhado.
8. **Presets são ações:** as predefinições da galeria no editor de avatar aplicam um preset; não têm `aria-pressed`, porque depois de qualquer ajuste nenhum preset fica "selecionado".
9. **`createAvatarUpload` lê o estado salvo:** recebe `getAvatarState()` (devolve `{ config, shirtNumber, teamColors }`) e `onAvatarSaved(config)`, em vez das opções fixas `config`/`shirtNumber`/`teamColors` e de `onAvatarSaved(blob, config)`. Assim o editor sempre reabre com o último estado salvo; o blob segue por `onProcessed`.

## Mapa de arquivos

```
varzeapro/
├── cadastro.html  nova-senha.html  app/perfil.html     # tira a dica fixa de senha
├── assets/
│   ├── css/components.css                              # + medidor de senha, seletor de cores, editor de avatar
│   ├── css/card.css                                    # + número na carta
│   └── js/
│       ├── lib/
│       │   ├── shade.js            (novo) mix / lighten / darken
│       │   ├── avatar.js           (novo) opções, normalização, presets, avatarTree
│       │   ├── password.js         (novo) passwordStrength, generatePassword
│       │   ├── crest.js            (alterado) crestTree do M3, starInk
│       │   ├── team.js             (alterado) TEAM_PALETTE, TEAM_COLOR_PAIRS
│       │   ├── image.js            (alterado) canvasToUpload compartilhado
│       │   └── validate.js         (alterado) validateShirtNumber em validateBasics
│       ├── components/
│       │   ├── svg.js              (novo) renderSvg(árvore)
│       │   ├── password-helper.js  (novo)
│       │   ├── color-picker.js     (novo)
│       │   ├── avatar-maker.js     (novo) editor + renderAvatarBlob
│       │   ├── team-crest.js       (alterado) usa crestTree
│       │   ├── team-form.js        (alterado) usa color-picker
│       │   ├── avatar-upload.js    (alterado) botão "Criar avatar"
│       │   ├── profile-fields.js   (alterado) campo "Número da camisa"
│       │   └── player-card.js      (alterado) mostra o número
│       ├── core/api.js             (alterado) EDITABLE_FIELDS, PUBLIC_COLUMNS
│       ├── core/errors.js          (alterado) VP_SHIRT_NUMBER, VP_AVATAR_CONFIG
│       └── pages/  cadastro.js  nova-senha.js  perfil.js  onboarding.js   (alterados)
├── supabase/migrations/0006_profile_avatar.sql         (novo)
├── supabase/tests/006_profile_avatar_test.sql          (novo)
├── tests/  shade.test.js  avatar.test.js  password.test.js  (novos)
│           crest.test.js  team.test.js  validate.test.js  errors.test.js  (alterados)
└── docs/checklist-manual.md                            # + seção "Polimento"
```

## Preparação (antes da Tarefa 1)

```bash
cd C:/Users/Nicolas/Desktop/Codigos/varzeapro
git checkout main && git pull --ff-only
git checkout -b fase-2-5-polimento
npm test   # esperado: 50 testes passando
```

## Rotina de entrega de cada tarefa

Depois do commit de cada tarefa (respeitando a exceção da migração 0006):

```bash
npm test
git checkout main && git merge --ff-only fase-2-5-polimento && git push origin main
git checkout fase-2-5-polimento
```

Confira que a Vercel publicou (a página alterada responde 200 em https://varzeapro.vercel.app).
