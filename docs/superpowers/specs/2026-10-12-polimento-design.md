# VarzeaPro — Fase 2.5: Polimento (Design)

- **Data:** 2026-10-12
- **Status:** aprovado em sessão de brainstorming, aguardando revisão da spec escrita
- **Depende de:** Fase 1 (`2026-10-10-fundacao-design.md`) e Fase 2 (`2026-10-10-times-design.md`)

## 1. Objetivo

Três melhorias de interface pedidas depois da Fase 2:

1. Um gerador de avatar de jogador, alternativa a enviar foto, no onboarding (passo "Sua foto") e no perfil.
2. Um auxílio para criar senha: medidor de força, checklist de requisitos e gerador de senha forte.
3. Um seletor de cores de time no lugar do `input type=color` nativo, que aparece como uma barra esticada, e um escudo gerado com mais acabamento.

Junto com o avatar entra um campo novo no perfil: o número da camisa.

## 2. Decisões

| Tema | Decisão |
|---|---|
| Estilo do avatar | Silhueta sem rosto com número na camisa, em "3D desenhado" (SVG com gradientes, sombra e luz de contorno), iluminação "Estúdio": fundo escuro com holofote e contorno na cor da camisa. 3D real (WebGL) fica fora. |
| Como o usuário monta o avatar | Galeria de 12 avatares prontos; qualquer um abre no editor para ajustar pele, cabelo, cor do cabelo, barba, cor da camisa, cor do detalhe e número. Botão "Aleatório". |
| Como o avatar vira `avatar_url` | O navegador desenha o SVG num canvas de 512×512, exporta WebP (JPEG se o navegador não gerar WebP) e envia pelo mesmo caminho da foto. Nada muda para carta, perfil e elenco. |
| Ajustes do avatar | Salvos em `profiles.avatar_config` (jsonb) para o editor reabrir como estava. Enviar uma foto de verdade zera o campo. |
| Cor da camisa | Livre, escolhida numa paleta. Quem tem time vê o atalho "Usar cores do meu time". A imagem salva não acompanha trocas de time. |
| Número da camisa | Campo novo `profiles.shirt_number`, de 1 a 99, opcional. Aparece na carta, no elenco e no avatar. Não precisa ser único no time. |
| Senha | Medidor (fraca, média, forte), checklist e botão "Gerar senha forte", em cadastro, nova senha e Perfil → Segurança. A regra mínima continua a de hoje: 8 caracteres, com letra e número. |
| Escudo gerado | Um único modelo, "M3": formato do escudo clássico, faixa diagonal na cor secundária com três estrelas dentro, sigla embaixo com contorno escuro, em 3D desenhado. Sem modelos à escolha e sem coluna nova em `teams`. |
| Cores do time | Componente com 15 cores prontas para cada campo, 8 combinações prontas, "Outra cor" (abre o seletor nativo) e prévia ao vivo do escudo. |

## 3. Banco de dados

Migração `supabase/migrations/0006_profile_avatar.sql`:

```
alter table public.profiles
  add column shirt_number smallint,
  add column avatar_config jsonb;
```

A validação segue o padrão `VP_` da Fase 1, num gatilho `before insert or update` (ou numa função chamada pelo gatilho de perfil que já existe):

- `shirt_number` fora de 1 a 99 levanta `VP_SHIRT_NUMBER`. Nulo é permitido.
- `avatar_config` que não seja objeto JSON, ou com mais de 2048 bytes (`octet_length(avatar_config::text)`), levanta `VP_AVATAR_CONFIG`. Nulo é permitido.

As políticas de RLS de `profiles` não mudam: o dono já pode atualizar a própria linha. O `avatar_config` não é sensível, mas fica fora de `PUBLIC_COLUMNS` porque só o editor do próprio usuário precisa dele.

`core/errors.js` ganha as mensagens:

- `VP_SHIRT_NUMBER`: "O número da camisa vai de 1 a 99."
- `VP_AVATAR_CONFIG`: "Não deu para salvar o avatar. Tente de novo."

## 4. Módulos

### 4.1 Base de sombreamento — `assets/js/lib/shade.js` (novo)

Funções puras, sem DOM: `mix(a, b, t)`, `lighten(hex, t)`, `darken(hex, t)` sobre cores `#RRGGBB`, com valores presos entre 0 e 255. Avatar e escudo usam estas funções para montar os gradientes de luz.

### 4.2 Avatar — `assets/js/lib/avatar.js` (novo)

Modelo puro, testável no Node:

- `AVATAR_OPTIONS`:
  - `skin`: 6 tons, do mais claro ao mais escuro.
  - `hair`: `careca`, `raspado`, `curto`, `topete`, `black`, `longo`.
  - `hairColor`: 5 cores (preto, castanho escuro, castanho, loiro, ruivo).
  - `beard`: `sem`, `curta`, `cheia`.
  - `shirt` e `trim`: a mesma paleta de 15 cores do seletor de time (seção 4.6).
- `normalizeAvatarConfig(cfg)`: devolve um config completo. Qualquer valor ausente ou fora das listas vira o padrão daquele campo. `number` só passa se for inteiro de 1 a 99; senão vira `null`.
- `randomAvatarConfig(rng = Math.random)`: sorteia um config válido. O `rng` injetável deixa o teste determinístico; aqui `Math.random` basta, porque não há segredo.
- `AVATAR_PRESETS`: 12 configs prontos, variados em pele, cabelo e camisa.
- `avatarSvg(cfg, { idPrefix, withNumber = true })`: devolve a string SVG (viewBox 0 0 120 120) no estilo Estúdio. Todo `id` interno leva o `idPrefix`, para que vários avatares na mesma página não compartilhem gradientes. Usa só atributos de apresentação (`fill`, `stroke`, `opacity`), nunca `style=`, por causa do `style-src` da CSP.

### 4.3 Editor de avatar — `assets/js/components/avatar-maker.js` (novo)

`openAvatarMaker({ config, shirtNumber, teamColors, onSave(blob, config) })` abre um modal (reusa `modal.js`) com:

- prévia grande do avatar, desenhada no DOM (onde o Oswald funciona);
- galeria dos 12 presets, em carrossel horizontal no celular;
- controles: pele, cabelo, cor do cabelo e barba como grupos de botões; cor da camisa e do detalhe como bolinhas; número como campo de 1 a 99;
- botões "Aleatório", "Usar cores do meu time" (só quando `teamColors` vier preenchido), "Cancelar" e "Salvar avatar".

O config inicial é `config` se existir; senão um preset. O número inicial é `shirtNumber` do perfil.

Ao salvar, `renderAvatarBlob(config)`:

1. Gera `avatarSvg(config, { withNumber: false })` e carrega numa `Image` por URL `blob:`.
2. Desenha num canvas de 512×512.
3. Espera `document.fonts.load('700 1em Oswald')` e escreve o número com `fillText`, com sombra para o relevo. Isso é necessário porque um SVG usado como imagem não carrega fontes externas.
4. Exporta com `canvas.toBlob('image/webp', 0.9)`. Se o resultado não for WebP, exporta `image/jpeg`.

Depois chama `onSave(blob, config)`.

### 4.4 Ligação com a foto — `assets/js/components/avatar-upload.js`

- Ganha o botão "Criar avatar" ao lado de "Escolher foto", e as opções `config`, `shirtNumber`, `teamColors` e `onAvatarSaved(blob, config)`.
- "Criar avatar" abre o editor. Ao salvar, mostra a prévia, envia o blob pelo mesmo `onProcessed` e depois chama `onAvatarSaved`.
- Enviar uma foto de verdade passa a chamar `onPhotoSaved()`, que a página usa para gravar `avatar_config: null`.

`core/api.js`:

- `EDITABLE_FIELDS` ganha `shirt_number` e `avatar_config`.
- `PUBLIC_COLUMNS` ganha `shirt_number`.

`pages/onboarding.js` e `pages/perfil.js` passam `config`, `shirtNumber` e `teamColors` (o perfil busca o time por `getMyMembership`; o onboarding não passa, porque o jogador ainda não tem time) e gravam `{ avatar_config, shirt_number }` com `updateMyProfile` depois do envio da imagem.

### 4.5 Número da camisa no perfil, na carta e no elenco

- `components/profile-fields.js`: campo "Número da camisa" (1 a 99, opcional), com a dica "Para mudar o número no avatar, abra o editor de avatar." Mudar o campo não regenera a imagem.
- `components/player-card.js`: mostra o número quando existir.
- `pages/time.js`: o elenco mostra o número antes do nome quando existir.

### 4.6 Seletor de cores — `assets/js/components/color-picker.js` (novo)

`createColorPicker({ name, label, value, onChange })` desenha:

- 15 bolinhas com as cores de `TEAM_PALETTE` (nova constante em `lib/team.js`), cada uma um `button` com `aria-label` em português ("Verde neon", "Azul marinho"...) e `aria-pressed`;
- a bolinha "Outra cor", que dispara um `input type=color` escondido e mantém o valor no formulário pelo mesmo `name` de hoje (`color_primary` / `color_secondary`).

`components/team-form.js` troca os dois `input type=color` por dois seletores e acrescenta a linha "Combinações prontas" com os 8 pares de `TEAM_COLOR_PAIRS` (também em `lib/team.js`); um toque preenche as duas cores. A prévia do escudo continua ao vivo.

### 4.7 Escudo M3 — `lib/crest.js` e `components/team-crest.js`

- `crest.js` troca `CREST_STRIPE_PATH` pelos paths do M3: contorno externo, escudo interno, faixa diagonal (recortada pelo escudo interno) e posições das três estrelas. `crestModel` continua devolvendo `primary`, `secondary`, `ink` e `tag`, e passa a devolver `starInk = inkFor(secondary)`.
- `team-crest.js` desenha:
  - contorno na secundária e escudo interno na principal, ambos com gradiente de luz;
  - faixa diagonal na secundária com três estrelas em `starInk`;
  - sigla em Oswald, branca, com contorno `#0B0F1A` (`paint-order="stroke"`), o que a deixa legível sobre qualquer combinação de cores;
  - brilho de vidro por cima e sombra projetada.
- Os ids dos gradientes levam um prefixo único por escudo. Escudo enviado (`crest_url`) continua igual.

### 4.8 Senha — `assets/js/lib/password.js` e `components/password-helper.js` (novos)

`lib/password.js`:

- `passwordStrength(pw)` devolve `{ score, label, checks }`:
  - `checks`: `len` (8 ou mais), `letter`, `number`, `upper`, `symbol`.
  - `score 0`, "Fraca": não cumpre a regra mínima (`len`, `letter` e `number`).
  - `score 1`, "Média": cumpre a regra mínima.
  - `score 2`, "Forte": regra mínima e mais `upper` ou `symbol`, com 10 caracteres ou mais.
  - `score 3`, "Muito forte": todas as cinco checagens e 12 caracteres ou mais.
  - Senha vazia: `score 0`, `label ''`.
- `generatePassword(length = 16)` usa `crypto.getRandomValues` (nunca `Math.random`), sorteia de um alfabeto sem caracteres ambíguos (sem `0 O o 1 l I`) e garante pelo menos uma minúscula, uma maiúscula, um número e um símbolo, embaralhando o resultado.

`components/password-helper.js`, `attachPasswordHelper({ input, confirmInput })`, coloca abaixo do campo:

- barra de força em quatro níveis com a legenda em `aria-live="polite"`;
- checklist dos cinco itens, cada um marcado ao cumprir; `upper` e `symbol` aparecem como "recomendado";
- botão "Gerar senha forte": preenche os dois campos, mostra a senha (deixa o olho do `password-toggle.js` aberto) e mostra "Copiar". Se `navigator.clipboard` falhar, aparece "Copie manualmente."

Usado em `pages/cadastro.js`, `pages/nova-senha.js` e no formulário de senha de `pages/perfil.js`. `validatePassword` continua sendo a regra que bloqueia o envio.

## 5. Erros

| Situação | O que o usuário vê |
|---|---|
| Canvas ou exportação falha (navegador muito antigo) | "Não deu para gerar o avatar. Envie uma foto." O botão de foto continua funcionando. |
| Envio da imagem falha | Mensagem de `translateError`, como na foto; a prévia volta à imagem anterior. |
| `VP_SHIRT_NUMBER` / `VP_AVATAR_CONFIG` | Mensagens da seção 3. |
| `avatar_config` antigo ou adulterado | `normalizeAvatarConfig` corrige em silêncio; o editor nunca quebra. |
| Copiar senha falha | "Copie manualmente." |

## 6. Restrições técnicas

- **CSP:** `img-src` já aceita `blob:` e `data:`; não há mudança no `vercel.json`. SVGs usam só atributos de apresentação.
- **Fonte:** o número do avatar salvo é escrito pelo canvas depois de carregar o Oswald (seção 4.3).
- **Ids únicos:** todo SVG gerado (avatar e escudo) prefixa seus ids.
- **Acessibilidade:** bolinhas e presets são `button` com `aria-label` e `aria-pressed`; o modal reusa o foco e o Esc do `modal.js`.
- **Celular (375 px):** o editor fica em uma coluna (prévia, galeria em carrossel, controles), sem rolagem horizontal da página.

## 7. Testes

Automatizados (`node --test`):

- `tests/shade.test.js`: `mix`, `lighten` e `darken` nos extremos (0 e 1) e com valores que estourariam 255.
- `tests/avatar.test.js`:
  - `normalizeAvatarConfig` troca valores inválidos pelo padrão e aceita número só de 1 a 99;
  - os 12 presets já saem normalizados sem mudança;
  - `randomAvatarConfig` com `rng` fixo gera configs válidos;
  - `avatarSvg` prefixa todos os ids, não contém `style=` e omite o número com `withNumber: false`.
- `tests/password.test.js`:
  - `passwordStrength` nos limites de cada nível;
  - `generatePassword` entrega o tamanho pedido, todas as classes e nenhum caractere ambíguo;
  - 200 senhas geradas são todas diferentes.
- `tests/crest.test.js`: ampliado com `starInk` e os paths do M3.

SQL (`supabase/tests/006_profile_avatar_test.sql`):

- `shirt_number` 0 e 100 são recusados com `VP_SHIRT_NUMBER`; 7 e nulo são aceitos.
- `avatar_config` que não seja objeto (por exemplo `'[1]'`) ou maior que 2048 bytes é recusado com `VP_AVATAR_CONFIG`; um objeto pequeno é aceito.
- Um jogador não consegue alterar o `shirt_number` de outro.

Manual: `docs/checklist-manual.md` ganha a seção "Polimento":

- Criar avatar no onboarding conclui o passo e a carta mostra o avatar.
- No perfil, "Criar avatar" reabre com os ajustes salvos; enviar foto e reabrir o editor começa da galeria.
- O número aparece na carta e no elenco; 0 e 100 são recusados.
- O medidor muda conforme digita; "Gerar senha forte" preenche os dois campos e o cadastro funciona com ela.
- As bolinhas e as combinações trocam as cores do time e a prévia acompanha; "Outra cor" funciona.
- O escudo M3 mostra a sigla legível em cores claras e escuras.
- Tudo a 375 px sem rolagem horizontal.

## 8. Entrega

- Branch `fase-2-5-polimento`. Cada tarefa concluída faz fast-forward na `main` e push, para chegar à Vercel.
- A migração `0006` é aplicada pelo usuário no SQL Editor. Tarefas de interface que gravam `shirt_number` ou `avatar_config` só vão para a `main` depois de o usuário confirmar que a migração rodou.

## 9. Fora do escopo

- Número de camisa único por time.
- Avatar refeito sozinho ao trocar de time.
- Modelos de escudo à escolha.
- 3D real com WebGL.
- Avatar com rosto.
