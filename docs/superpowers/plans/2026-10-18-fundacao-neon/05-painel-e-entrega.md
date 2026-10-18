# Fundação Neon · Parte 5: Painel e entrega (Tarefas 10 e 11)

Leia antes `00-overview.md`. As Tarefas 1 a 9 já estão na `main`.

---

### Task 10: Painel novo (tela-vitrine) com missões

**Files:**
- Create: `assets/js/components/painel-view.js`, e `scratch-painel.html` só para teste local (ignorado pelo git).
- Modify: `app/painel.html` (só o `<body>`), `assets/js/pages/painel.js` (reescrito) e `assets/css/components.css` (sai Atalhos, entra Painel).

**Interfaces:**
- Consumes:
  - `getMissions`, `missionProgress` e `showCompleteBadge` (Tarefa 1).
  - `skeleton`, `emptyState` e `errorState` (Tarefa 6).
  - `renderPlayerCard(..., { mine: true })` e `.card-stage` (Tarefa 7).
  - `mountAppShell` (Tarefa 8), `icon` (Tarefa 8), `isInstalled` e `startInstall` (Tarefa 9).
  - `divisionForLevel`, `attrsFromProfile` e `ATTR_LABELS` de `lib/overall.js`.
  - `ROLE_LABELS` de `lib/team.js`, `teamHref` de `lib/url.js`, `formatDeadline` e `isOpen` de `lib/format.js`.
  - `renderTeamCrest` de `components/team-crest.js`.
- Produces: `painel-view.js`, com funções que só desenham (sem rede nem armazenamento):
  - `headView({ profile, regionName })` devolve `Node[]`.
  - `cardStageView({ profile, team })` devolve `Node[]`.
  - `missionsView({ missions, complete, onInstall })` devolve um `Node`.
  - `teamView({ membership })` devolve um `Node`.

- [ ] **Step 1: Marcação de `app/painel.html`**

Troque tudo entre `<body class="has-shell">` e `</body>` por:

```html
  <main class="container page">
    <div class="painel__grid">
      <section class="stack">
        <div id="hud-head" class="painel-head" aria-busy="true"></div>
        <div id="my-card" class="card-stage" aria-busy="true"></div>
      </section>
      <section class="stack">
        <div id="missions" aria-busy="true"></div>
        <div id="my-team" aria-busy="true"></div>
      </section>
    </div>
  </main>
```

- [ ] **Step 2: `assets/js/components/painel-view.js`**

```js
import { h } from './dom.js';
import { icon } from './icons.js';
import { renderPlayerCard } from './player-card.js';
import { renderTeamCrest } from './team-crest.js';
import { emptyState } from './states.js';
import { ATTR_LABELS, attrsFromProfile, divisionForLevel } from '../lib/overall.js';
import { missionProgress } from '../lib/missions.js';
import { ROLE_LABELS } from '../lib/team.js';
import { teamHref } from '../lib/url.js';
import { formatDeadline, isOpen } from '../lib/format.js';

// Partes visuais do Painel. Só desenham: quem chama busca os dados e guarda estado.

export function headView({ profile, regionName = null }) {
  const division = divisionForLevel(profile.level);
  const where = [division.label, regionName].filter(Boolean).join(' · ').toUpperCase();
  return [
    h('div', { class: 'painel-head__row' },
      h('div', { class: 'hex-level', 'aria-hidden': 'true' }, h('span', {}, String(profile.level))),
      h('div', {},
        h('h1', { class: 'painel-head__name' }, profile.nickname),
        h('p', { class: 'mono painel-head__meta' }, `${where} · ONLINE`, h('span', { class: 'blink', 'aria-hidden': 'true' }, '_')),
        h('p', { class: 'visually-hidden' }, `Nível ${profile.level}, divisão ${division.label}.`))),
    h('div', {
      class: 'xp-bar', role: 'progressbar', 'aria-label': 'Progresso de XP',
      'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0',
    }, h('div', { class: 'xp-bar__fill' })),
    h('div', { class: 'mono painel-head__xp' }, h('span', {}, `XP ${profile.xp}`), h('span', {}, `NV ${profile.level + 1} ▸`)),
    h('p', { class: 'field-hint' }, 'O XP chega com os jogos, na próxima fase do app.'),
  ];
}

export function cardStageView({ profile, team = null }) {
  const attrs = attrsFromProfile(profile);
  const readout = (keys) => keys.flatMap((key) => [ATTR_LABELS[key], ' ', h('b', {}, String(attrs[key])), h('br')]);
  return [
    h('span', { class: 'card-stage__ring', 'aria-hidden': 'true' }),
    h('span', { class: 'card-stage__arc', 'aria-hidden': 'true' }),
    h('p', { class: 'readout card-stage__readout card-stage__readout--left', 'aria-hidden': 'true' }, readout(['pac', 'sho', 'pas'])),
    h('p', { class: 'readout card-stage__readout card-stage__readout--right', 'aria-hidden': 'true' }, readout(['dri', 'def', 'phy'])),
    renderPlayerCard(profile, { size: 'lg', team, mine: true }),
    h('span', { class: 'tag-street', 'aria-hidden': 'true' }, 'rua é rua!'),
  ];
}

// complete: todas feitas. Aí o bloco vira o selo de conquista (a página decide se ainda mostra).
export function missionsView({ missions, complete, onInstall }) {
  if (complete) {
    return h('section', { class: 'hud-panel brk' },
      h('p', { class: 'complete-badge' }, 'Carta completa ✦'),
      h('p', { class: 'muted' }, 'Conquista desbloqueada: perfil, time e app prontos. Agora é jogar.'));
  }
  const { done, total } = missionProgress(missions);
  const item = (m) => {
    const content = [
      h('span', { class: `diamond${m.done ? ' is-done' : ''}`, 'aria-hidden': 'true' }),
      h('span', { class: 'mission__title' }, m.title),
      h('span', { class: 'visually-hidden' }, m.done ? ' (feita)' : ' (pendente)'),
    ];
    if (m.done) return h('li', { class: 'mission is-done' }, content);
    if (m.href) return h('li', { class: 'mission' }, h('a', { class: 'mission__link', href: m.href }, content));
    return h('li', { class: 'mission' },
      h('button', { class: 'mission__link', type: 'button', onclick: (event) => onInstall(event.currentTarget) }, content));
  };
  return h('section', { class: 'hud-panel brk', 'aria-labelledby': 'missions-title' },
    h('div', { class: 'hud-panel__head' },
      h('h2', { class: 'hud-panel__title', id: 'missions-title' }, 'Missões'),
      h('span', { class: 'hud-panel__meta' }, `${done}/${total}`)),
    h('ul', { class: 'missions' }, missions.map(item)));
}

export function teamView({ membership }) {
  if (!membership?.team) {
    return h('section', { class: 'hud-panel brk' },
      h('div', { class: 'hud-panel__head' }, h('h2', { class: 'hud-panel__title' }, 'Meu time')),
      emptyState({
        icon: icon('shield'),
        title: 'Sem time ainda',
        text: 'Entre num time do bairro ou monte o seu e chame a galera.',
        action: { label: 'Procurar times', href: '/app/times.html' },
      }),
      h('div', { class: 'painel-team__alt' }, h('a', { class: 'btn btn--secondary btn--sm', href: '/app/time-novo.html' }, 'Criar time')));
  }
  const { team } = membership;
  const pending = isOpen(membership.refuse_until);
  return h('section', { class: `hud-panel brk${pending ? ' pending-banner' : ''}` },
    h('div', { class: 'hud-panel__head' },
      h('h2', { class: 'hud-panel__title' }, 'Meu time'),
      h('span', { class: 'hud-panel__meta' }, ROLE_LABELS[membership.role] ?? '')),
    h('a', { class: 'painel-team', href: teamHref(team.slug) },
      renderTeamCrest(team, { size: 'sm' }),
      h('span', { class: 'painel-team__name' }, team.name),
      h('span', { class: 'painel-team__go', 'aria-hidden': 'true' }, '›')),
    pending
      ? h('p', { class: 'field-hint' }, `Você foi incluído e pode recusar até ${formatDeadline(membership.refuse_until)}. `,
        h('a', { href: teamHref(team.slug) }, 'Responder'))
      : null);
}
```

- [ ] **Step 3: Reescrever `assets/js/pages/painel.js`**

```js
import { boot } from '../components/boot.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getMyMembership, getRegions } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { showToast } from '../components/toast.js';
import { skeleton, errorState } from '../components/states.js';
import { isInstalled, startInstall } from '../components/pwa.js';
import { headView, cardStageView, missionsView, teamView } from '../components/painel-view.js';
import { getMissions, missionProgress, showCompleteBadge } from '../lib/missions.js';

boot();
const shell = mountAppShell();

const slots = {
  head: document.querySelector('#hud-head'),
  card: document.querySelector('#my-card'),
  missions: document.querySelector('#missions'),
  team: document.querySelector('#my-team'),
};
slots.head.append(skeleton('panel'));
slots.card.append(skeleton('card'));
slots.missions.append(skeleton('list'));
slots.team.append(skeleton('panel'));

const fill = (slot, nodes) => {
  slot.replaceChildren(...[nodes].flat().filter(Boolean));
  slot.removeAttribute('aria-busy');
};

// Quando todas as missões ficaram completas (ms). Sem armazenamento, o selo aparece sempre.
const DONE_AT_KEY = 'vp.missions.doneAt';
function completedAt() {
  try {
    const saved = Number(localStorage.getItem(DONE_AT_KEY));
    if (saved > 0) return saved;
    localStorage.setItem(DONE_AT_KEY, String(Date.now()));
    return Number(localStorage.getItem(DONE_AT_KEY)) || null;
  } catch {
    return null;
  }
}

const { profile } = await requireAuth();
await requireOnboarding(profile);

let roles;
let membership;
let regions;
try {
  [roles, membership, regions] = await Promise.all([getMyRoles(), getMyMembership(), getRegions()]);
} catch (err) {
  Object.values(slots).forEach((slot) => fill(slot, null));
  fill(slots.head, errorState({ error: err, onRetry: () => window.location.reload() }));
  throw err;
}
shell.setUser({ profile, roles, membership });

if (new URLSearchParams(window.location.search).get('bemvindo') === '1') {
  showToast('Sua carta está pronta! Bem-vindo à VarzeaPro.', 'achievement', 6000);
  history.replaceState(null, '', '/app/painel.html');
}

const regionName = regions.find((r) => r.id === profile.region_id)?.name ?? null;
fill(slots.head, headView({ profile, regionName }));
fill(slots.card, cardStageView({ profile, team: membership?.team ?? null }));

const missions = getMissions({ profile, membership, isStandalone: isInstalled() });
const { complete } = missionProgress(missions);
if (complete && !showCompleteBadge(completedAt())) {
  slots.missions.remove();
} else {
  fill(slots.missions, missionsView({ missions, complete, onInstall: (button) => startInstall(button) }));
}

fill(slots.team, teamView({ membership }));
```

O `throw err` depois de mostrar o erro mantém o registro no console, porque o `boot()` captura `unhandledrejection` e mostra o toast.

- [ ] **Step 4: CSS do Painel em `assets/css/components.css`**

Apague o bloco `/* Atalhos do painel */` inteiro: `.shortcuts`, o `@media` dele e todas as regras `.shortcut`. No mesmo lugar, cole:

```css
/* Painel */
.painel__grid { display: grid; gap: var(--s-5); }
@media (min-width: 1000px) { .painel__grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; } }
.painel-head { display: grid; gap: var(--s-2); }
.painel-head__row { display: flex; align-items: center; gap: var(--s-3); }
.painel-head__name { margin: 0; font-size: clamp(1.4rem, 5vw, 2rem); }
.painel-head__meta { margin: 0; }
.painel-head__xp { display: flex; justify-content: space-between; }
.painel-head .field-hint { margin: 0; }
.blink { animation: blink 1s steps(1) infinite; }
@keyframes blink { 50% { opacity: 0; } }

.missions { list-style: none; margin: 0; padding: 0; }
.mission { border-top: 1px dashed rgba(0, 229, 255, .15); }
.mission:first-child { border-top: 0; }
.mission__link, .mission.is-done { display: flex; align-items: center; gap: var(--s-3); min-height: 44px; }
.mission__link {
  width: 100%; padding: 0;
  border: 0; background: none; cursor: pointer;
  color: var(--text); font: inherit; text-align: left; text-decoration: none;
}
.mission__link:hover .mission__title { color: var(--cyan); }
.mission.is-done .mission__title { color: var(--text-2); text-decoration: line-through; text-decoration-color: rgba(255, 43, 214, .7); }

.complete-badge {
  margin: 0;
  font: 700 1.2rem var(--font-display); text-transform: uppercase; letter-spacing: .08em;
  background: var(--grad-primary); -webkit-background-clip: text; background-clip: text; color: transparent;
}

.painel-team { display: flex; align-items: center; gap: var(--s-3); min-height: 56px; color: var(--text); text-decoration: none; }
.painel-team:hover { color: var(--text); }
.painel-team:hover .painel-team__name { color: var(--cyan); }
.painel-team__name { flex: 1; min-width: 0; font: 700 1rem var(--font-display); text-transform: uppercase; letter-spacing: .04em; overflow-wrap: anywhere; }
.painel-team__go { color: var(--cyan); font-size: 1.4rem; }
.painel-team__alt { display: flex; justify-content: center; }
```

- [ ] **Step 5: Prévia local com dados falsos**

`scratch-painel.html` na raiz (ignorado pelo git):

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Prévia do painel</title>
  <link rel="stylesheet" href="/assets/css/tokens.css">
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="/assets/css/components.css">
  <link rel="stylesheet" href="/assets/css/hud.css">
  <link rel="stylesheet" href="/assets/css/shell.css">
  <link rel="stylesheet" href="/assets/css/states.css">
  <link rel="stylesheet" href="/assets/css/card.css">
</head>
<body class="has-shell">
  <main class="container page">
    <div class="painel__grid">
      <section class="stack"><div id="hud-head" class="painel-head"></div><div id="my-card" class="card-stage"></div></section>
      <section class="stack"><div id="missions"></div><div id="my-team"></div></section>
    </div>
  </main>
  <script type="module">
    import { mountAppShell } from '/assets/js/components/app-shell.js';
    import { headView, cardStageView, missionsView, teamView } from '/assets/js/components/painel-view.js';
    import { getMissions } from '/assets/js/lib/missions.js';
    const noTeam = new URLSearchParams(location.search).has('semtime');
    const profile = { id: 'x', username: 'nicolas', nickname: 'Nicolas', full_name: 'Nicolas Teste', position: 'ATA',
      level: 12, xp: 340, overall: 67, avatar_url: null, shirt_number: 9, bio: '', neighborhood: 'Vila Galvão',
      attr_pac: 72, attr_sho: 70, attr_pas: 55, attr_dri: 66, attr_def: 30, attr_phy: 60, onboarding_done: false };
    const membership = noTeam ? null : { role: 'captain', refuse_until: null, team: { slug: 'unidos', name: 'Unidos da Vila', tag: 'UDV', color_primary: '#00E5FF', color_secondary: '#05060C', crest_url: null } };
    mountAppShell().setUser({ profile, roles: [], membership });
    const put = (sel, nodes) => document.querySelector(sel).replaceChildren(...[nodes].flat());
    put('#hud-head', headView({ profile, regionName: 'Guarulhos' }));
    put('#my-card', cardStageView({ profile, team: membership?.team }));
    put('#missions', missionsView({ missions: getMissions({ profile, membership, isStandalone: false }), complete: false, onInstall: () => {} }));
    put('#my-team', teamView({ membership }));
  </script>
</body>
</html>
```

Atualize `scratch-375.html` (da Tarefa 8) para apontar os dois iframes para `/scratch-painel.html` e `/scratch-painel.html?semtime=1`. Rode `npm run dev` e:

```bash
CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=600,1500 --virtual-time-budget=4000 --screenshot="$TEMP/painel-375.png" http://localhost:3000/scratch-375.html
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=1280,900 --virtual-time-budget=4000 --screenshot="$TEMP/painel-1280.png" http://localhost:3000/scratch-painel.html
```

Leia os PNG e confira:
- **375px:**
  - Hexágono com o nível 12, "NICOLAS" e a leitura `BRONZE · GUARULHOS · ONLINE_` (nível 12 ainda é Bronze; Prata começa no 20).
  - Barra de XP vazia, com `XP 340` e `NV 13 ▸`.
  - A carta no palco, com o anel, o arco girando e os atributos dos dois lados, sem sobrepor a carta. Se sobrepuser, reduza `--stage-card` no `@media` de `card.css`.
  - A tag "rua é rua!".
  - Missões `3/5`: foto e "Conte quem você é" pendentes (a bio está vazia), número e time feitos, instalar pendente.
  - O bloco "Meu time" com o escudo. Na moldura `?semtime=1`, aparece o estado vazio com "Procurar times" e "Criar time".
- **1280px:** duas colunas, a carta à esquerda e as missões e o time à direita, com o rail à esquerda.
- Nenhuma rolagem horizontal em nenhum dos casos.

- [ ] **Step 6: Verificar e commitar**

Run: `npm test`
Expected: PASS.

```bash
git add app/painel.html assets/js/pages/painel.js assets/js/components/painel-view.js assets/css/components.css
git commit -m "feat: redesign dashboard with HUD header, card stage and missions

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Depois, faça a rotina de entrega.

---

### Task 11: Checklist manual, verificação em produção e memória

**Files:**
- Modify: `docs/checklist-manual.md` (seção "Fundação Neon")
- Modify, fora do repositório: `C:\Users\Nicolas\.claude\projects\C--Users-Nicolas-Desktop-Codigos\memory\varzeapro-neon.md`

**Interfaces:**
- Consumes: tudo das Tarefas 1 a 10 já em produção.
- Produces: o checklist que fecha a entrega 1.

- [ ] **Step 1: Atualizar o checklist**

Em `docs/checklist-manual.md`, acrescente esta seção antes de `## Produção`:

```markdown
## Fundação Neon
- [ ] Celular: topo com marca, sino e avatar; bottom nav com Início, Times, hexágono, Quadras e Perfil; o item da página atual em ciano.
- [ ] Desktop: rail à esquerda com "Ação" no topo, os 4 itens e o avatar embaixo; o conteúdo não fica escondido atrás do rail.
- [ ] Hexágono: sem time, mostra "Buscar quadra", "Criar time" e "Cadastrar local"; como capitão ou vice, "Convidar parça" abre a aba Gestão do time.
- [ ] A folha fecha com Esc, tocando fora e arrastando a alça para baixo; o foco volta ao hexágono.
- [ ] Menu do avatar: "Minha carta" sempre; "Moderação" só para moderador ou master; "Master" só para master; "Sair" funciona.
- [ ] Android (Chrome): "Instalar app" abre o pedido do sistema; o app instalado abre em tela cheia pelo ícone, com o ícone VP hexagonal.
- [ ] iPhone (Safari): "Instalar app" mostra os passos; depois de "Adicionar à Tela de Início", o app abre em tela cheia.
- [ ] Modo avião: uma página já visitada abre do cache; uma nunca visitada mostra "Você está offline", e "Tentar de novo" recarrega quando a rede volta.
- [ ] Depois de um deploy que muda `sw.js` ou `lib/sw-routes.js`, aparece "Atualização disponível · Recarregar", e o botão traz a versão nova.
- [ ] Ao navegar entre as páginas, o topo e a nav ficam parados e o conteúdo desliza; a carta "voa" do Painel para o Perfil.
- [ ] Painel: as missões marcam conforme foto, número, bio e bairro, time e app instalado; cada pendente leva à tela certa; com tudo feito, aparece "Carta completa ✦".
- [ ] Com "Reduzir movimento" ligado no sistema, nada anima (carta, arco, transições).
- [ ] Times, time, quadras, local, quadra, perfil, notificações, moderação e master continuam funcionando com o visual novo, sem nada ilegível ou cortado a 375 px.
```

- [ ] **Step 2: Verificação sem login em produção**

Com o Chrome headless (375px num iframe, e 1280px), confira em https://varzeapro.vercel.app:
- `/`: topo público, carta holo, botões chanfrados e fontes novas.
- `/login.html` e `/cadastro.html`: fontes locais carregam, e o console não mostra erro de CSP (rode também `curl -s https://varzeapro.vercel.app/login.html | grep -c fonts.googleapis`, que deve dar `0`).
- `/offline.html`: tela offline com a tag "sem sinal".

- [ ] **Step 3: Verificação com login (usuário)**

Peça ao usuário para rodar a seção "Fundação Neon" do checklist em produção, no celular (Android ou iPhone) e no computador. Guie bloco a bloco: navegação, ações e menu, instalação, offline e atualização, Painel e missões, telas antigas. Corrija o que falhar antes de seguir, com um commit e uma entrega por correção.

Para testar o toast de atualização, suba `SHELL_VERSION` em `lib/sw-routes.js` (por exemplo, `2026-10-18.2`), commite e entregue. O usuário, com o app já aberto, recarrega uma vez e vê o toast.

- [ ] **Step 4: Commit do checklist e entrega**

```bash
git add docs/checklist-manual.md
git commit -m "docs: add Fundação Neon manual checklist

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Faça a rotina de entrega.

- [ ] **Step 5: Fechar a branch**

Com o checklist aprovado pelo usuário:

```bash
git checkout main && git pull --ff-only
git branch -d fase-neon-1
git push origin --delete fase-neon-1 2>/dev/null || true   # só se ela foi enviada
```

- [ ] **Step 6: Memória**

Atualize `varzeapro-neon.md` na memória:
- A entrega 1 foi concluída, com a data e o commit final.
- O que ficou como pendência menor.
- O próximo passo é a entrega 2 ("Reskin tela a tela"), que começa com brainstorming e uma spec própria.
- Os apelidos de tokens antigos (`--neon` etc.) devem ser removidos ao fim da entrega 2.

Atualize também a linha correspondente em `MEMORY.md`.
