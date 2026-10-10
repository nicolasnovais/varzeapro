# VarzeaPro Fase 1 (Fundação): Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar login, hierarquia de usuários, perfil com foto, carta estilo FC e painel master do VarzeaPro, publicados na Vercel com Supabase.

**Architecture:** Site estático em HTML, CSS e JavaScript puro (ES modules, sem build), uma página por tela. O Supabase fornece Auth, Postgres, Storage e RLS; regras sensíveis vivem em triggers e funções SQL. Funções puras ficam em `assets/js/lib/` e rodam tanto no navegador quanto no `node --test`.

**Tech Stack:** HTML5, CSS3, JavaScript ES2022, `@supabase/supabase-js@2.45.4` via jsDelivr ESM, Supabase (Postgres 15+), Vercel (hosting estático), Google Apps Script, Node 24 (`node --test`) só para testes.

**Spec:** `docs/superpowers/specs/2026-10-10-fundacao-design.md`

O plano está dividido em arquivos para facilitar a leitura. Execute as tarefas na ordem numérica.

| Arquivo | Tarefas |
|---|---|
| `01-scaffold-e-libs.md` | 1 a 5: estrutura do projeto, `lib/url`, `lib/overall`, `lib/validate`, `lib/image`, `core/errors` |
| `02-banco.md` | 6 e 7: migrações SQL, RLS, storage e testes SQL |
| `03-css.md` | 8: design system (tokens, base, componentes, carta) |
| `04-core-e-componentes.md` | 9 e 10: módulos `core/` e componentes de UI |
| `05-paginas-publicas.md` | 11 e 12: landing, termos, privacidade, login, cadastro, senha |
| `06-paginas-app.md` | 13 a 16: onboarding, perfil, painel, jogador, master |
| `07-automacao-e-deploy.md` | 17 e 18: Apps Script, checklist manual, GitHub e Vercel |

## Global Constraints

- Idioma de toda UI, mensagens de erro e documentação: português do Brasil. Commits em inglês (Conventional Commits) com o trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Sem etapa de build e sem dependências npm de runtime. O `package.json` existe apenas para scripts (`test`, `dev`).
- Supabase JS fixado em `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm`.
- Fontes: Google Fonts Oswald (500, 600, 700) e Inter (400, 500, 600, 700).
- Cores: fundo `#0B0F1A`, neon `#00FF87`, dourado `#F5C542`. Todas em `assets/css/tokens.css`.
- Mobile first. Contraste AA, foco visível e `prefers-reduced-motion` respeitado.
- Caminhos de assets sempre absolutos (`/assets/...`).
- Nenhum `innerHTML` com dados do usuário. Use o helper `h()` de `components/dom.js`.
- A chave `service_role` nunca entra no frontend nem no repositório.
- Master: `varzeapro.master@gmail.com`. Região inicial: Guarulhos/SP, slug `guarulhos-sp`.
- Atributos: inteiros de 1 a 99, padrão 50. Teto de autoavaliação: soma ≤ 360 e overall ≤ 65.
- Pesos do overall (pontos percentuais na ordem RIT, FIN, PAS, DRI, DEF, FIS): GOL 5/0/15/5/45/30, ZAG 10/0/10/5/45/30, LAT 25/5/20/15/25/10, VOL 10/5/25/15/30/15, MEI 10/20/30/25/5/10, ATA 25/35/10/20/0/10. Posição nula usa MEI. Overall = `round(soma(attr × peso) / 100)`.
- Divisões por nível: Bronze 1–19, Prata 20–39, Ouro 40–59, Elite 60–79, Lenda 80–99, Ícone da Várzea 100.
- Erros de negócio do banco usam mensagens com prefixo `VP_` (ex.: `VP_ATTR_CAP`), traduzidas por `core/errors.js`.
- Username: `^[a-z0-9_]{3,20}$`, reservados `admin, master, varzeapro, suporte, moderador, root`.
- Foto: recorte quadrado, até 512 px, WebP (fallback JPEG), no máximo 2 MB após processamento, caminho `avatars/{user_id}/avatar.webp`.

## Mapa de arquivos

```
varzeapro/
├── package.json  .gitignore  .vercelignore  vercel.json  README.md
├── index.html  login.html  cadastro.html  recuperar-senha.html  nova-senha.html
├── termos.html  privacidade.html
├── app/  painel.html  onboarding.html  perfil.html  jogador.html  master.html
├── assets/
│   ├── css/  tokens.css  base.css  components.css  card.css
│   ├── img/  favicon.svg  avatar-placeholder.svg
│   └── js/
│       ├── lib/         url.js  overall.js  validate.js  image.js
│       ├── core/        config.js  supabase.js  errors.js  auth.js  api.js  guard.js
│       ├── components/  dom.js  toast.js  boot.js  modal.js  form-utils.js
│       │                navbar.js  player-card.js  avatar-upload.js  profile-fields.js
│       └── pages/       landing.js  login.js  cadastro.js  recuperar-senha.js  nova-senha.js
│                        onboarding.js  perfil.js  painel.js  jogador.js  master.js
├── dev/card-preview.html            # prévia da carta sem Supabase (não publicada)
├── supabase/
│   ├── migrations/  0001_foundation_schema.sql  0002_rls_and_functions.sql
│   └── tests/       001_schema_test.sql  002_rls_test.sql  cleanup.sql
├── tests/  url.test.js  overall.test.js  validate.test.js  image.test.js  errors.test.js
├── apps-script/  resumo-diario.gs  appsscript.json
└── docs/  setup.md  checklist-manual.md
```

## Pontos de verificação humana

Algumas etapas dependem de contas que só o dono pode criar. O executor para e pede ao usuário quando chegar nelas:

- **Tarefa 1, passo final:** usuário segue `docs/setup.md` seções 1 a 3 (GitHub, Supabase) e informa a URL do projeto e a chave anon.
- **Tarefas 6 e 7:** usuário roda as migrações e os testes SQL no SQL Editor do Supabase e cola o resultado.
- **Tarefa 18:** criação do repositório remoto, push e conexão com a Vercel só com aprovação explícita.
