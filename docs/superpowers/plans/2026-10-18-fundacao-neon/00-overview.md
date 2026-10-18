# VarzeaPro Fundação Neon (Visual e qualidade, entrega 1): Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a identidade visual pelo "Neon Cage HUD" e transformar o site num app instalável. A entrega inclui:

- Design system novo.
- Shell de app com bottom nav, rail e folha de ações.
- PWA com service worker.
- View Transitions.
- Estados padrão.
- Carta holográfica.
- Painel novo com missões de onboarding.

**Architecture:** O app continua MPA, com HTML, CSS e JS puros, sem build.

- **Regras puras** (missões, ações rápidas, seção ativa da nav, rotas do service worker, detecção de instalação) moram em `assets/js/lib/` e são testadas com `node --test`.
- **Visual:** sai de sete folhas CSS carregadas por todas as páginas. Os tokens antigos viram apelidos dos novos, então as telas que ainda não foram redesenhadas herdam o visual sem quebrar.
- **Shell:** é montado por JS no início de cada página logada, em dois passos. `mountAppShell()` roda logo, sem dados. `shell.setUser()` roda depois do login.
- **Espaço reservado:** a classe `has-shell` no `<body>` estático reserva o espaço, então nada pula na tela.

**Tech Stack:** HTML5, CSS3 (`clip-path`, `backdrop-filter`, `@view-transition`), JavaScript ES2022 sem build, Service Worker em módulo, Web App Manifest, `@supabase/supabase-js@2.45.4` via jsDelivr ESM, Supabase, Vercel, Node 24 (`node --test`). Ferramentas só de desenvolvimento: Chrome headless e Python com Pillow, para gerar os ícones PNG.

**Spec:** `docs/superpowers/specs/2026-10-18-fundacao-neon-design.md`, mais o mockup `docs/superpowers/specs/2026-10-18-fundacao-neon-mockup.html`. Leia os dois antes de qualquer tarefa.

O plano está dividido em arquivos. Execute as tarefas na ordem numérica.

| Arquivo | Tarefas |
|---|---|
| `01-libs.md` | 1 a 4: `lib/missions`, `lib/quick-actions` e `lib/nav`, `lib/sw-routes`, tokens novos e teste de contraste |
| `02-visual.md` | 5 a 7: fontes self-hosted, `base.css` e cabeçalhos das páginas; componentes, HUD e estados; carta holográfica |
| `03-shell.md` | 8: shell de app (topo, bottom nav, rail, folha de ações, menu do avatar) nas 14 páginas logadas |
| `04-pwa.md` | 9: ícones, manifest, service worker, página offline, instalar app, toast de atualização, `vercel.json` |
| `05-painel-e-entrega.md` | 10: Painel novo com missões. 11: checklist, verificação em produção e memória |

## Global Constraints

- **Idioma:**
  - UI, mensagens, comentários e documentação em português do Brasil.
  - Commits em inglês (Conventional Commits), terminando com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Sem etapa de build e sem dependências npm de runtime.** Nenhuma biblioteca nova no app.
- **Nenhum `innerHTML`.**
  - Elementos HTML: com `h()` de `components/dom.js`.
  - Ícones SVG: com `icon()` de `components/icons.js` (Tarefa 8), que usa `createElementNS`.
- **CSP:**
  - Sem `<script>` inline e sem atributo `style` em HTML.
  - Depois da Tarefa 5 a CSP fica `style-src 'self'` e `font-src 'self'`. Estilo dinâmico só via `el.style.setProperty(...)`, que a CSP permite.
- **Supabase:** páginas nunca chamam o Supabase direto, só `core/api.js`.
- **Caminhos:** caminhos de assets sempre absolutos (`/assets/...`).
- **Cores** (valores exatos da spec): `--bg #05060C`, `--surface-solid #0E1022`, `--text #E9F2FF`, `--text-2 #8EA3C4`, `--cyan #00E5FF`, `--magenta #FF2BD6`, `--success #00FF87`, `--gold #FFD600`, `--danger #FF4D6D`, `--grad-primary linear-gradient(135deg, #00E5FF, #FF2BD6)`.
- **Contraste:** todo par texto/fundo declarado no teste de contraste atinge no mínimo 4.5:1.
- **Fontes:**
  - Chakra Petch (500/600/700) para títulos e rótulos.
  - JetBrains Mono para leituras de dados, nunca abaixo de 11px.
  - Permanent Marker só como tag decorativa, com `aria-hidden="true"` e no máximo uma por tela.
  - Inter no corpo.
  - Todas em woff2 em `/assets/fonts/`.
- **Toque e foco:** alvos de toque com no mínimo 44×44px. Foco visível em ciano em todo elemento interativo.
- **Movimento:** com `prefers-reduced-motion: reduce`, nenhuma animação nem transição. A regra global que já existe em `base.css` continua valendo.
- **Breakpoint do shell:** 860px. Abaixo dele, topo e bottom nav. A partir dele, rail lateral de 88px.
- **Gamificação:** missões não dão XP nem moedas. A UI fala em "conquista", nunca em "+XP". `profiles.coins` não aparece em tela.
- **Banco:** nenhuma migração nesta entrega.
- **Service worker:**
  - Nunca põe em cache requisições de outra origem (Supabase, ViaCEP, tiles, jsDelivr) nem métodos diferentes de GET.
  - Só é registrado fora de `localhost`.
- **Entrega contínua:**
  - Depois de cada tarefa: `npm test`, depois fast-forward da `main` para a branch `fase-neon-1` e push.
  - Confira que a Vercel publicou (a página alterada responde 200 em https://varzeapro.vercel.app).

## Esclarecimentos da spec

Decisões de detalhe tomadas ao escrever o plano. Nenhuma muda o que foi aprovado.

1. **Páginas "públicas" exigem login hoje.** A spec (4.6) lista `/quadra`, `/jogador`, `/time` e `/convite` como públicas, mas as quatro chamam `requireAuth()`. Esta entrega não muda isso. Elas recebem o shell completo como as outras páginas logadas. O topo público (logo, "Entrar", "Criar minha carta") vai só para a landing. Entrar, cadastro e senha mantêm o layout atual até a entrega 2 e herdam só tokens e fontes.
2. **Shell em dois passos.**
   - Cada página chama `mountAppShell()` logo depois de `boot()`, antes de qualquer `await`. Assim a nav aparece no primeiro quadro.
   - Depois do login, a página chama `shell.setUser({ profile, roles, membership })`, que preenche avatar, sino e menu.
   - `membership` é opcional. Se a página não o tem, a folha de ações busca com `getMyMembership()` na primeira abertura.
3. **XP sem curva de nível.** A spec pede "XP atual / próximo nível", mas a curva só é definida na Fase 5 (jogos e XP). O Painel mostra `XP {total}` e `NV {nível+1} ▸`, com a barra segmentada vazia, e a dica "O XP chega com os jogos". Nenhuma curva é inventada.
4. **Estratégia de cache dos estáticos.** A spec pede *cache-first* com atualização em segundo plano para estáticos. Isso fica para fontes, imagens e `/assets/vendor/`. Para CSS e JS, o plano usa *network-first* com o cache de reserva, porque CSS ou JS antigo junto com HTML novo depois de um deploy quebraria a tela.
   - O toast "Atualização disponível" aparece quando `sw.js` ou `lib/sw-routes.js` mudam.
   - Regra: suba `SHELL_VERSION` sempre que a lista `PRECACHE` ou a lógica do SW mudar.
5. **Chanfro sem cortar o foco.** `clip-path` no próprio elemento cortaria o anel de foco e o brilho.
   - Botões e chips desenham o chanfro em `::before` e `::after`, e o elemento fica sem `clip-path`.
   - Inputs usam raio de 4px em vez de chanfro, para o anel de foco ficar inteiro.
6. **Service worker em módulo.** É registrado com `{ type: 'module' }` para importar `lib/sw-routes.js`, a mesma lógica que os testes usam. Navegador sem SW em módulo segue funcionando, só sem modo offline.
7. **Toast com ação.** `showToast` ganha um quinto parâmetro opcional, `action = { label, onClick }`, usado no toast de atualização, e um tipo novo, `'achievement'`. As chamadas atuais não mudam.
8. **"Convidar parça"** leva a `teamHref(slug) + '#gestao'`, que abre a aba Gestão, onde ficam os links de convite.
9. **Âncoras das missões.** A seção "Foto" de `app/perfil.html` ganha `id="foto"`. As missões de número e de "quem você é" apontam para `#profile-form`.
10. **Tag de rua.** Nesta entrega, só no Painel e na página offline.

## Mapa de arquivos

```
varzeapro/
├── index.html                      # topo público novo; cabeçalho padrão
├── *.html  app/*.html              # cabeçalho padrão (fontes locais, manifest, 7 CSS); 14 páginas com body.has-shell
├── app/painel.html                 # marcação nova do Painel
├── app/perfil.html                 # id="foto" na seção Foto
├── offline.html                    (novo)
├── manifest.webmanifest            (novo)
├── sw.js                           (novo)
├── vercel.json                     # CSP nova, cabeçalhos de sw.js e manifest
├── dev/icons/vp-mark.svg  dev/icons/icon-page.html  dev/icons/icon-maskable.html  (novos, só para gerar PNG)
├── dev/fetch-fonts.mjs             (novo, só para baixar as fontes)
├── assets/
│   ├── fonts/*.woff2               (novos)
│   ├── img/favicon.svg             # símbolo VP hexagonal
│   ├── img/icons/*.png             (novos) 192, 512, maskable-512, apple-touch-icon
│   ├── css/tokens.css              # reescrito, com apelidos dos tokens antigos
│   ├── css/base.css                # reescrito: fontes, fundo, tipografia, botões, formulários, transições
│   ├── css/components.css          # ajustado: sem navbar e atalhos; toast, diálogo, chips, selos
│   ├── css/hud.css  shell.css  states.css   (novos)
│   ├── css/card.css                # carta holográfica + palco da carta
│   └── js/
│       ├── lib/missions.js  quick-actions.js  nav.js  sw-routes.js  install.js   (novos)
│       ├── components/app-shell.js  icons.js  sheet.js  states.js  pwa.js        (novos)
│       ├── components/navbar.js    (removido)
│       ├── components/toast.js     # ação opcional e tipo achievement
│       ├── components/boot.js      # inicia o PWA
│       ├── components/player-card.js  # opção mine (view-transition-name)
│       └── pages/*.js              # 14 páginas: mountAppShell + setUser; painel.js reescrito; offline.js (novo)
├── tests/missions  quick-actions  nav  sw-routes  install  manifest  contrast  (.test.js, novos)
└── docs/checklist-manual.md        # + seção "Fundação Neon"
```

## Preparação (antes da Tarefa 1)

O checklist da 3A em produção parou no bloco 4. O usuário decide se fecha antes, e a recomendação é fechar. A execução começa depois disso:

```bash
cd C:/Users/Nicolas/Desktop/Codigos/varzeapro
git checkout main && git pull --ff-only
git checkout -b fase-neon-1
npm test   # esperado: 108 testes passando
```

## Rotina de entrega de cada tarefa

```bash
npm test
git checkout main && git merge --ff-only fase-neon-1 && git push origin main
git checkout fase-neon-1
```

O primeiro push leva junto o commit da spec (7ab3890), que ainda não subiu.
