# VarzeaPro — Visual e qualidade: Entrega 1 "Fundação Neon" (Design)

- **Data:** 2026-10-18
- **Status:** aprovado em sessão de brainstorming, aguardando revisão da spec escrita
- **Depende de:** Fases 1, 2, 2.5 e 3A
- **Referência visual:** `2026-10-18-fundacao-neon-mockup.html`, nesta mesma pasta. Abra no navegador.

## 1. Objetivo

O app funciona, mas o visual é simples: painéis com o mesmo peso, hierarquia fraca, nenhum estado de carregamento ou vazio e uma navbar com links demais no celular. Esta rodada troca a identidade visual e transforma o site num app instalável, antes das próximas fases (3B em diante).

A rodada tem duas entregas, cada uma com plano, branch e checklist em produção próprios:

1. **Fundação Neon** (esta spec): design system novo, shell de app, PWA, transições entre telas, estados padrão, carta holográfica, Painel refeito e missões de onboarding. As outras telas herdam tokens e shell sem layout novo.
2. **Reskin tela a tela** (spec própria, depois que a entrega 1 for aprovada em produção): landing, entrar/cadastro/senha, onboarding, times/time/time-novo, quadras/local/local-novo/quadra, perfil/jogador, notificações, moderação, master, convite e páginas legais. Cada tela ganha layout próprio, estados vazios e microinterações.

## 2. Decisões

| Tema | Decisão |
|---|---|
| Direção visual | "Neon Cage HUD": mistura da quadra de grade à noite (alambrado, neon magenta e ciano, pichação, carta holográfica) com uma interface de game (grade, scanlines, colchetes de mira, leituras em fonte mono, hexágono de nível, XP segmentado). |
| App próprio | PWA instalável nesta entrega. Play Store e App Store via Capacitor numa fase futura, empacotando o mesmo código. Reescrever em React Native ou Flutter está descartado. |
| Gamificação | Só o que tem dado real. Nível, XP, divisão e atributos ganham o visual HUD. Entram missões de onboarding calculadas a partir do perfil e do time, sem XP e sem moedas. |
| Desktop | Rail lateral à esquerda no lugar da bottom nav, com conteúdo em duas colunas quando cabe. |
| Botão central | Hexágono "+" que abre uma folha de ações rápidas, com itens conforme o contexto. |
| Troca de tela | Continua MPA (um HTML por tela), com View Transitions entre documentos e service worker. Não vira SPA. |
| Bibliotecas | Nenhuma nova. Continua HTML, CSS e JS puros. |

## 3. Design system

### 3.1 Cores (`assets/css/tokens.css`)

| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#05060C` | fundo |
| `--surface` | `rgba(14,16,34,.72)` | painéis de vidro |
| `--surface-solid` | `#0E1022` | painel quando não há `backdrop-filter` |
| `--line` | `rgba(0,229,255,.22)` | bordas HUD |
| `--text` | `#E9F2FF` | texto principal |
| `--text-2` | `#8EA3C4` | texto secundário |
| `--cyan` | `#00E5FF` | dados, HUD, foco, item ativo |
| `--magenta` | `#FF2BD6` | destaques de rua: tags, conquistas, horário de pico |
| `--grad-primary` | `linear-gradient(135deg, #00E5FF, #FF2BD6)` | botão primário, botão central, nível |
| `--success` | `#00FF87` | aberto, confirmado, salvo |
| `--gold` | `#FFD600` | reservado para conquistas e moedas futuras |
| `--danger` | `#FF4D6D` | erro, ação destrutiva |

- O texto sobre o gradiente primário usa `--bg`.
- Os gradientes das divisões da carta (`--div-*`) continuam como estão.
- Os tokens antigos (`--neon`, `--surface-2` etc.) ficam como apelidos dos novos até a entrega 2 terminar de migrar as telas. Depois são removidos.

**Fundo do app:** camadas só em CSS, nesta ordem de cima para baixo:

1. Scanlines (linhas horizontais a 2% de opacidade).
2. Grade HUD ciana de 26px.
3. Alambrado em losango (SVG inline em data URI).
4. Brilho magenta no canto superior direito.
5. Brilho ciano à esquerda.

Nenhuma imagem é baixada.

### 3.2 Tipografia

| Papel | Fonte | Uso |
|---|---|---|
| Títulos e rótulos | Chakra Petch 500/600/700, maiúsculas, `letter-spacing: .06em` | substitui a Oswald |
| Leituras de dados | JetBrains Mono 500/700 | XP, atributos, códigos, distâncias, horários |
| Tag de rua | Permanent Marker | no máximo uma por tela, só decorativa e com `aria-hidden` |
| Corpo | Inter 400/600/700 | continua |

- As fontes ficam em `/assets/fonts/` como woff2, só com o subset latino.
- Chakra Petch 700 e Inter 400 entram com `preload`.
- Texto em mono nunca fica abaixo de 11px.

### 3.3 Formas

| Forma | Onde |
|---|---|
| Canto chanfrado (`clip-path`, 10px) | botões, chips, inputs, moedas |
| Colchetes de mira (pseudo-elementos `::before`/`::after`) | painéis de destaque (classe `.brk`) |
| Hexágono | badge de nível e botão central |
| Painel de vidro | `--surface`, borda `--line` e `backdrop-filter: blur(10px)`; sem suporte, usa `--surface-solid` |

### 3.4 Componentes base

Ficam em CSS, com JS só onde há comportamento:

- **Botões:** `.btn--primary` (gradiente com brilho), `.btn--secondary` (contorno ciano), `.btn--ghost` e `.btn--danger`, todos com no mínimo 44px de altura.
- **Formulário:** input, select e textarea com fundo de vidro, foco ciano, erro e ajuda.
- **Chips:** filtro, status (aberto, lotado, pico) e papel no time.
- **`.hud-panel`:** vidro, colchetes e título no formato `// Título`, com leitura mono à direita.
- **`.hex-level`:** badge de nível.
- **`.xp-bar`:** segmentada, com o brilho ciano passando para magenta.
- **`.readout`:** par rótulo/valor em mono.
- **Toast:** borda lateral magenta e variante de conquista com tag.
- **Modal e folha:** a folha sobe de baixo no celular e vira modal centralizado no desktop.

### 3.5 Carta holográfica (`assets/css/card.css`, reescrito)

- Formato atual (escudo com cantos cortados), com fundo da divisão.
- Reflexo holográfico animado sobre a carta: um gradiente em `mix-blend-mode: overlay` percorre a superfície a cada ~3,5s.
- No Painel, a carta fica dentro de um anel tracejado e de um arco girando, com os seis atributos lidos em mono dos dois lados.
- `renderPlayerCard` mantém a assinatura atual, então todas as telas que mostram carta mudam juntas.

### 3.6 Movimento

- Animações previstas: reflexo da carta, arco girando, barra de XP enchendo ao carregar, entrada da folha, toast de conquista e transições de tela.
- Com `prefers-reduced-motion: reduce`, todas viram estado final instantâneo.

### 3.7 Organização do CSS

| Arquivo | Conteúdo |
|---|---|
| `tokens.css` | cores, fontes, espaços, raios, sombras |
| `base.css` | reset, fundo do app, tipografia, `@font-face` |
| `components.css` | botões, formulários, chips, toast, modal, folha |
| `hud.css` | `.hud-panel`, `.brk`, `.hex-level`, `.xp-bar`, `.readout`, tags |
| `shell.css` | topo, bottom nav, rail, botão central, menu do avatar, espaço reservado |
| `states.css` | skeleton, vazio, erro |
| `card.css` | carta holográfica |

Toda página logada carrega os sete arquivos, na ordem acima.

## 4. Shell de app

### 4.1 Componente

`assets/js/components/app-shell.js` substitui `navbar.js`. A assinatura é `renderAppShell({ profile, roles, membership })`, e as 14 páginas que hoje chamam `renderNavbar` passam a chamar `renderAppShell`. `navbar.js` é removido.

### 4.2 Celular (abaixo de 860px)

- **Topo fino:**
  - Logo VP hexagonal à esquerda.
  - Sino de notificações (componente atual) e avatar à direita.
- **Bottom nav fixa:**
  - Itens: Início, Times, [botão central], Quadras, Perfil.
  - Fundo de vidro.
  - Item ativo em ciano, marcado com `aria-current="page"`.
  - Respeita `env(safe-area-inset-bottom)`.
- **Botão central:** hexágono com o gradiente primário, saltando acima da barra.

### 4.3 Desktop (a partir de 860px)

- Rail vertical à esquerda (~88px) com ícone e rótulo dos mesmos itens.
- O botão central vira "Ação" no topo do rail.
- Sino e avatar vão para o pé do rail.
- O conteúdo ocupa o resto da tela, com largura máxima de 1080px.

### 4.4 Menu do avatar

- **Minha carta:** perfil público.
- **Moderação:** só para master ou moderador.
- **Master:** só para master.
- **Instalar app:** escondido quando o app já está instalado.
- **Sair.**

### 4.5 Folha de ações rápidas

- `assets/js/lib/quick-actions.js` exporta a lista de ações. Cada ação tem `id`, rótulo, ícone, `href` e uma função `visible(ctx)`, que recebe `{ profile, roles, membership }`.

| Ação | Visível quando | Destino |
|---|---|---|
| Buscar quadra | sempre | `/app/quadras.html` |
| Criar time | não tem time | `/app/time-novo.html` |
| Convidar parça | é capitão ou vice | página do time, seção de convites |
| Cadastrar local | sempre | `/app/local-novo.html` |

- As fases seguintes só acrescentam itens à lista: "Reservar quadra" na 3B, "Marcar jogo" na fase de jogos.
- A folha fecha com Esc, com clique fora ou arrastando para baixo. Tem `role="dialog"`, `aria-modal="true"` e foco preso, e devolve o foco ao botão central ao fechar.

### 4.6 Páginas públicas

Landing, `/quadra/{slug}`, `/jogador/{u}`, `/time/{slug}` e `/convite/{code}`:

- **Visitante deslogado:** topo com logo, "Entrar" e "Criar minha carta", sem bottom nav.
- **Visitante logado:** shell completo.

### 4.7 Sem salto de layout

- O `<body>` de toda página logada recebe a classe `has-shell` no HTML estático, e o CSS reserva desde o início o espaço do topo e da bottom nav (ou do rail).
- O JS só preenche esse espaço, então nada pula quando o shell monta.

## 5. PWA

### 5.1 Manifest (`/manifest.webmanifest`)

- **Nome:** "VarzeaPro", `short_name` "VarzeaPro".
- **Exibição:** `display: standalone`, `orientation: portrait`.
- **Início:** `start_url: /app/painel.html?origem=app`, `scope: /`.
- **Cores:** `background_color` e `theme_color` `#05060C`.
- **Ícones:** em `/assets/img/icons/`, a partir de um novo símbolo VP hexagonal em SVG:
  - 192 e 512 com `purpose: any`.
  - 512 com `purpose: maskable`.
  - `apple-touch-icon` de 180.
- **Atalhos:** "Quadras" (`/app/quadras.html`) e "Meu time" (`/app/times.html`).

Toda página inclui `<link rel="manifest">`, `theme-color` e `apple-touch-icon`. As páginas logadas incluem também `apple-mobile-web-app-capable` e `viewport-fit=cover`.

### 5.2 Service worker (`/sw.js`)

- **Cache do shell:** cache versionado `vp-shell-<versão>` com CSS, JS, fontes, ícones, `offline.html` e o CSS e as imagens do Leaflet que estão em `assets/vendor`. A lista e a versão ficam em `assets/js/lib/sw-routes.js`, um módulo puro importado pelo SW.
- **Regras de rota** (`classifyRequest(url, mode)`):

| Requisição | Estratégia |
|---|---|
| Navegação (HTML) da mesma origem | *network-first*; sem rede, versão em cache ou `offline.html` |
| Arquivo estático da mesma origem (`/assets/…`, `/manifest.webmanifest`) | *cache-first*, com atualização em segundo plano |
| Supabase, ViaCEP, tiles do OpenStreetMap, jsDelivr e qualquer outra origem | **nunca** passa pelo cache do SW; vai direto à rede |
| Métodos que não são GET | direto à rede |

- **Ativação:** apaga caches de versões antigas.
- **Nova versão:** ela espera instalada, e o app mostra o toast "Atualização disponível · Recarregar". Ao tocar, envia `SKIP_WAITING` e recarrega.
- **Registro:** feito em `boot.js`, só em produção (`location.hostname` diferente de `localhost`) para não atrapalhar o desenvolvimento.

### 5.3 Página offline (`/offline.html`)

- Visual Neon Cage com tag "sem sinal" e botão "Tentar de novo".
- Sem dependência de rede.

### 5.4 Instalar app

- **Android/Chrome:** o app guarda o `beforeinstallprompt`, e "Instalar app" chama `prompt()`.
- **iPhone/Safari:** uma folha explica "Compartilhar → Adicionar à Tela de Início", com ícones.
- **App já instalado** (`display-mode: standalone`): o item some.

### 5.5 `vercel.json`

- `/sw.js`: cabeçalho `Cache-Control: no-cache` e `Service-Worker-Allowed: /`.
- `/manifest.webmanifest`: `Content-Type: application/manifest+json`.
- CSP:
  - Entram `worker-src 'self'` e `manifest-src 'self'`.
  - `style-src` passa a ser só `'self'`.
  - `font-src` passa a ser `'self'`.
  - Os domínios do Google Fonts saem.

### 5.6 Fora desta entrega

Push notifications (o sino e o e-mail continuam como estão) e Capacitor/lojas.

## 6. Transições entre telas

- `base.css`, carregado por todas as páginas, declara `@view-transition { navigation: auto; }`.
- O topo, a bottom nav e o rail recebem `view-transition-name` próprios e ficam parados. O conteúdo (`main`) faz um slide curto com fade de ~220ms.
- A carta do jogador logado recebe `view-transition-name: my-card` onde aparece (Painel, Perfil, Minha carta), então "voa" entre essas telas.
> Nota (2026-10-18, execução): a carta é criada só depois do login e dos dados, então ainda não existe quando o navegador captura a página nova; o voo da carta fica para a entrega 2 (renderizar a carta de um perfil em cache antes do login).
- Com `prefers-reduced-motion`, a troca não anima.
- Navegadores sem suporte trocam de tela normalmente, sem animação.

## 7. Painel (tela-vitrine)

**Celular, de cima para baixo:**

1. Cabeçalho HUD:
   - `hex-level` com o nível.
   - Apelido.
   - Leitura mono `DIVISÃO · CIDADE · ONLINE_`.
   - Barra de XP segmentada com `XP atual / próximo nível` e `NV n+1 ▸`.
2. Carta holográfica no anel, com os atributos em mono dos dois lados e uma tag de rua.
3. Bloco "// Missões" (seção 8). Some quando tudo está completo e o selo já expirou.
4. Bloco "Meu time":
   - Com time: escudo, nome, papel e o aviso de inclusão pendente que já existe hoje.
   - Sem time: estado vazio com "Procurar times" e "Criar time".

**Desktop:** a carta e o cabeçalho ficam numa coluna, as missões e o time na outra.

- Os "Atalhos" atuais saem, porque a nav e a folha de ações cobrem esse papel.
- O toast de boas-vindas (`?bemvindo=1`) continua, na variante de conquista.
- Enquanto os dados carregam, a tela mostra skeletons da carta e dos blocos.

## 8. Missões de onboarding

`assets/js/lib/missions.js` exporta `getMissions({ profile, membership, isStandalone })`. A função é pura e devolve uma lista na ordem abaixo, cada item com `id`, `title`, `done` e `href`.

| id | Título | Concluída quando | Leva para |
|---|---|---|---|
| `photo` | Coloque foto ou avatar na carta | `profile.avatar_url` preenchido | Perfil, seção foto |
| `shirt` | Escolha seu número da camisa | `profile.shirt_number` preenchido | Perfil |
| `about` | Conte quem você é | `profile.bio` e `profile.neighborhood` preenchidos (sem só espaços) | Perfil |
| `team` | Entre ou crie um time | `membership` com time | Times |
| `install` | Instale o app | `isStandalone` verdadeiro, ou a flag `vp.installed` no `localStorage` | abre "Instalar app" |

- **`isStandalone`:** é `matchMedia('(display-mode: standalone)').matches || navigator.standalone === true`. Quando é verdadeiro, o app grava `vp.installed = 1` (em `try/catch`).
- **Bloco no Painel:**
  - Mostra o progresso (`3/5`), um diamante por missão (cheio quando feita) e a missão pendente como link.
  - Quando todas ficam feitas, o bloco vira o selo "Carta completa ✦". A data de conclusão fica em `localStorage` (`vp.missions.doneAt`), e depois de 7 dias o bloco some.
  - Sem `localStorage`, o selo aparece sempre, sem quebrar nada.
- **Sem recompensa:**
  - Não há XP nem moedas.
  - O texto fala em "conquista", nunca em "+XP".
  - A coluna `profiles.coins` continua fora da tela.
- **Banco:** sem migração e sem tabela nova.

## 9. Estados padrão (`assets/js/components/states.js`)

- **`skeleton(kind)`:**
  - `kind` é `'card'`, `'list'` ou `'panel'`.
  - Blocos com brilho percorrendo e `aria-hidden`.
  - O contêiner pai recebe `aria-busy="true"` até carregar.
- **`emptyState({ icon, title, text, action })`:**
  - Ícone em contorno ciano, título em Chakra Petch, texto e um botão opcional.
- **`errorState({ error, onRetry })`:**
  - A mensagem vem de `core/errors.js`, que traduz códigos `VP_`.
  - Botão "Tentar de novo" e `role="alert"`.

Nesta entrega os estados são usados no Painel e no shell (sino). A entrega 2 os aplica em todas as listas.

## 10. Acessibilidade e desempenho

- **Contraste AA:** todo par de texto sobre fundo atinge no mínimo 4.5:1, e texto grande (≥ 18,66px negrito) no mínimo 3:1. Isso é verificado por teste (seção 11).
- **Foco:** foco visível em ciano em todos os elementos interativos. Alvos de toque têm no mínimo 44×44px.
- **Tags:** as de pichação e os elementos puramente decorativos (anel, grade, scanlines) recebem `aria-hidden="true"`.
- **Desempenho:**
  - O fundo e as formas são só CSS e SVG inline.
  - As fontes são woff2 com subset e `font-display: swap`.
  - `backdrop-filter` só entra dentro de `@supports`.

## 11. Testes

Rodam com `node --test`, no padrão atual. Arquivos novos em `tests/`:

| Arquivo | Cobre |
|---|---|
| `missions.test.js` | cada regra de conclusão, bio só com espaços, ordem e `href` |
| `quick-actions.test.js` | visibilidade por papel (capitão, vice, jogador, sem time) |
| `sw-routes.test.js` | `classifyRequest` para navegação, estático, Supabase, ViaCEP, tiles, jsDelivr e POST; a lista do cache não inclui outras origens |
| `manifest.test.js` | campos obrigatórios, ícones 192 e 512, um ícone maskable, `start_url` dentro do `scope` |
| `contrast.test.js` | lê `tokens.css`, calcula o contraste WCAG dos pares declarados e exige o mínimo |

**Verificação visual por Claude**, em headless Chrome:

- Prints de landing, entrar e `offline.html` a 375px (dentro de iframe) e a 1280px.
- A landing herda o shell público. A reskin dela fica para a entrega 2.

**Checklist manual** (`docs/checklist-manual.md`, nova seção "Fundação Neon"), feito pelo usuário em produção, logado:

1. A nav aparece no celular e o rail no desktop, com o item ativo marcado.
2. A folha de ações mostra os itens certos para jogador sem time e para capitão.
3. O menu do avatar mostra Moderação e Master só para quem tem o papel.
4. Instalar no Android (prompt) e no iPhone (folha de instruções); o app abre em tela cheia pelo ícone.
5. Em modo avião, uma página já visitada abre do cache e uma nova mostra `offline.html`.
6. Depois de um deploy, aparece o toast de atualização e "Recarregar" traz a versão nova.
7. Ao navegar, o shell fica parado e a carta voa entre Painel e Perfil.
8. As missões marcam conforme o perfil e o time, e o selo aparece ao completar tudo.
9. Com redução de movimento ativada no sistema, nada anima.
10. As telas antigas (times, quadras, local, moderação, master) continuam funcionando com o shell novo.

## 12. Riscos

| Risco | Mitigação |
|---|---|
| Service worker servindo versão velha depois do deploy | cache versionado, `sw.js` sem cache HTTP, toast de atualização e navegação *network-first* |
| SW guardando resposta autenticada do Supabase | regra explícita de "nunca cachear outras origens", coberta por teste |
| Telas antigas quebrando visualmente com os tokens novos | apelidos dos tokens antigos e o item 10 do checklist |
| `backdrop-filter` e animações pesando em celular fraco | fallback sólido, reduced motion, animações só com `transform` e `opacity` |
| Neon cansando a vista ou contraste baixo | teste de contraste e tag de pichação limitada a uma por tela |

## 13. Fora do escopo

- Reskin detalhada das telas (entrega 2).
- Push notifications.
- Capacitor e lojas.
- XP e moedas de missões.
- Modo claro.
- Ranking e jogos.
