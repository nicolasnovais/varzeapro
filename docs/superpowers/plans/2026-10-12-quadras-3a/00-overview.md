# VarzeaPro Fase 3A (Locais e quadras): Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donos cadastram locais com prova de existência, a moderação aprova, e locais aprovados aparecem na busca com mapa, quadras, preços e a agenda livre da semana.

**Architecture:** Regras puras (validação de local, geração de horários livres) ficam em `assets/js/lib/` com testes `node --test`. O banco ganha a migração `0007_venues.sql`: tabelas, RLS com colunas restritas para a chave Pix, bucket de fotos e funções RPC `security definer` para toda escrita. As telas usam Leaflet com OpenStreetMap para o pino e o mapa, e o ViaCEP para o endereço.

**Tech Stack:** HTML5, CSS3, JavaScript ES2022 sem build, `@supabase/supabase-js@2.45.4` via jsDelivr ESM, Leaflet 1.9.4 (JS via jsDelivr, CSS e imagens em `assets/vendor/leaflet/`), Supabase (Postgres 15+, Storage), Vercel, Google Apps Script, Node 24 (`node --test`).

**Spec:** `docs/superpowers/specs/2026-10-12-quadras-design.md`. Este plano cobre só a entrega 3A (seções 3.1, 4.1, 4.4 nas partes de local, 5 nas linhas marcadas 3A, 6 a 9 nas partes de local, 10 e 11). As entregas 3B e 3C terão planos próprios.

O plano está dividido em arquivos. Execute as tarefas na ordem numérica.

| Arquivo | Tarefas |
|---|---|
| `01-libs.md` | 1 e 2: `lib/venue.js` e rotas em `lib/url.js`; `lib/schedule.js` |
| `02-banco.md` | 3 e 4: migração `0007` com teste SQL `007` (ponto de parada); `core/api.js`, `core/errors.js`, avisos no sino |
| `03-componentes.md` | 5 a 7: CSP, Leaflet e `venue-map.js`; `schedule-editor.js` e `price-picker.js`; `venue-photos.js` |
| `04-paginas.md` | 8 a 11: cadastro em passos; gestão do local; busca e página pública; moderação e navbar |
| `05-email-e-entrega.md` | 12: e-mail `venue_reviewed`, checklist "Locais" e verificação em produção |

## Global Constraints

- Idioma de toda UI, mensagens e documentação: português do Brasil. Commits em inglês (Conventional Commits) terminando com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Sem etapa de build e sem dependências npm de runtime.
- Supabase JS fixado em `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm` (já importado por `core/supabase.js`). Leaflet fixado em `https://cdn.jsdelivr.net/npm/leaflet@1.9.4/+esm`.
- Nenhum `innerHTML`. HTML com `h()` de `components/dom.js`; SVG com `renderSvg()` de `components/svg.js`. Cores e posições dinâmicas só por CSSOM (`el.style.setProperty`), nunca pelo atributo `style` (CSP `style-src 'self'`).
- Páginas nunca chamam o Supabase direto; só `core/api.js`. A única chamada externa fora do Supabase é o ViaCEP, feita por `lib/viacep.js` (Tarefa 4).
- Caminhos de assets sempre absolutos (`/assets/...`).
- Erros de negócio do banco usam o prefixo `VP_`, traduzidos em `core/errors.js`.
- Preço por jogador em centavos, só de 500 a 5000 em passos de 500 (R$ 5 a R$ 50). Durações: 60, 90 e 120 minutos.
- Horários de grade em múltiplos de 30 minutos, de `00:00` a `24:00`, sem virar o dia. Fuso `America/Sao_Paulo` (UTC−3 fixo, sem horário de verão desde 2019).
- Local: nome de 3 a 60 caracteres; de 2 a 8 fotos, ao menos uma `facade`; CEP com 8 dígitos; telefone com 10 ou 11 dígitos; chave Pix por tipo (`cpf` 11 dígitos, `cnpj` 14 dígitos, `email` minúsculo, `phone` `+55` + 10 ou 11 dígitos, `random` UUID minúsculo); descrição até 500 caracteres.
- Duplicidade: CEP + número únicos entre locais `pending` e `approved`; raio de 100 m para "possíveis duplicatas".
- Até 3 operadores por local.
- Entrega contínua: depois de cada tarefa, `main` recebe fast-forward da branch `fase-3a-locais` e push. Exceção: a partir da Tarefa 4, nada vai para a `main` antes de o usuário confirmar que a migração `0007` e o teste `007` rodaram (Tarefa 3, ponto de parada).

## Esclarecimentos da spec

1. **Moderação em página própria:** o painel master exige o papel `master`, e moderadores também precisam revisar locais. Por isso a aba "Locais pendentes" vira a página `/app/moderacao.html`, aberta a master e moderadores; a navbar mostra o link "Moderação" para os dois papéis.
2. **Reordenar fotos fica fora:** as fotos ficam na ordem em que foram enviadas. `reorder_venue_photos` da spec não entra (YAGNI).
3. **`court_busy` na 3A** devolve só os bloqueios; a 3B a substitui para incluir as reservas.
4. **Suspensão avisa o dono** com o tipo `venue_suspended` (só no sino), além dos tipos da spec.
5. **Erros extras:** `VP_PHOTO_LIMIT` (mais de 8 fotos), `VP_VENUE_STATE` (ação que o status atual não permite, como reenviar um local aprovado) e `VP_NOTE_REQUIRED` (recusa ou suspensão sem motivo).
6. **Chave Pix na 3A** sai por `venue_private(venue)` só para o dono, os operadores e a moderação. A 3B acrescenta quem está na lista de uma reserva confirmada.
7. **Página pública só para quem está logado,** como as páginas de time: `/quadra/{slug}` sem sessão leva ao login e volta.
8. **Fotos usam `processAvatar`** (quadrado de até 512 px, WebP), como manda a spec.
9. **Endereço, pino, região e fachada travam já no envio** (status `pending`), não só depois da aprovação: a moderação revisa um endereço estável.
10. **A identidade do dono (`owner_id` e perfil público) é pública na 3A,** como a do capitão de um time. A restrição de "nome do dono" da spec vale para o nome do titular Pix exibido junto ao BR Code na 3C.
11. **Migration `0007b_venues_hardening.sql`** (após a revisão final) audita horários extras e bloqueios, impede moderador banido de ler a chave Pix e proíbe moderar o próprio local. As migrations 0008/0009 continuam reservadas à 3B/3C, como na spec.

## Mapa de arquivos

```
varzeapro/
├── vercel.json                                       # CSP, Permissions-Policy, rewrite /quadra/:slug
├── app/  local-novo.html  local.html  quadras.html  quadra.html  moderacao.html   (novos)
├── assets/
│   ├── vendor/leaflet/  leaflet.css  images/*.png      (copiados do pacote leaflet@1.9.4)
│   ├── css/components.css                            # + blocos de mapa, agenda, preços, fotos, locais
│   └── js/
│       ├── lib/  venue.js  schedule.js  viacep.js  (novos); url.js  notifications.js  (alterados)
│       ├── components/  venue-map.js  schedule-editor.js  price-picker.js  venue-photos.js
│       │                venue-card.js  (novos); navbar.js (alterado)
│       ├── core/  api.js  errors.js  (alterados)
│       └── pages/  local-novo.js  local.js  quadras.js  quadra.js  moderacao.js  (novos);
│                   master.js (alterado: rótulos de auditoria de locais)
├── supabase/migrations/0007_venues.sql               (novo)
├── supabase/migrations/0007b_venues_hardening.sql    (novo)
├── supabase/tests/007_venues_test.sql                (novo); cleanup.sql (alterado)
├── supabase/tests/007b_venues_hardening_test.sql     (novo)
├── apps-script/avisos-email.gs                       # + venue_approved / venue_rejected
├── tests/  venue.test.js  schedule.test.js  (novos); url.test.js  errors.test.js  notifications.test.js  (alterados)
└── docs/  checklist-manual.md  setup.md                # + seção "Locais"
```

## Preparação (antes da Tarefa 1)

```bash
cd C:/Users/Nicolas/Desktop/Codigos/varzeapro
git checkout main && git pull --ff-only
git checkout -b fase-3a-locais
npm test   # esperado: 84 testes passando
```

## Rotina de entrega de cada tarefa

Depois do commit de cada tarefa (respeitando a exceção da migração `0007`):

```bash
npm test
git checkout main && git merge --ff-only fase-3a-locais && git push origin main
git checkout fase-3a-locais
```

Confira que a Vercel publicou (a página alterada responde 200 em https://varzeapro.vercel.app).
