# VarzeaPro — Fase 1: Fundação (Design)

- **Data:** 2026-10-10
- **Status:** aprovado em sessão de brainstorming, aguardando revisão da spec escrita
- **Conta master:** varzeapro.master@gmail.com
- **Repositório:** github.com/nicolasnovais/varzeapro (privado)

## 1. Visão do produto

VarzeaPro centraliza, de forma gamificada, tudo o que envolve preparar um amistoso ou campeonato de futebol amador regional. Funciona como rede social por assinatura: conecta jogadores, times, donos de quadra e organizadores de eventos. O visual segue o estilo dos jogos EA FC/FIFA: cartas de jogador com overall e atributos, divisões coloridas e ranking.

O lançamento acontece em **Guarulhos (SP)**, aberto ao público. O modelo de dados já separa regiões, de modo que novas cidades entram sem refazer a estrutura.

### 1.1 Fases

O projeto se divide em sete subprojetos. Cada um terá spec, plano e implementação próprios. Esta spec detalha apenas a Fase 1; as demais aparecem aqui só para registrar decisões já tomadas.

| Fase | Subprojeto | Depende de |
|---|---|---|
| 1 | Fundação: login, hierarquia, perfil, carta, painel master | — |
| 2 | Times: cadastro, elenco, convites, pedidos, capitania | 1 |
| 3 | Quadras: publicação, agenda por horário, reservas | 1, 2 |
| 4 | Jogos e placar: marcação de amistoso, confirmação de resultado | 2, 3 |
| 5 | Gamificação: XP, níveis, moedas, palpites, conquistas, brindes | 4 |
| 6 | Eventos e campeonatos: inscrição, chaveamento, tabela | 2, 4 |
| 7 | Social e assinatura: feed, seguir, Mercado Pago | 1 |

## 2. Decisões já tomadas (fases futuras)

Estas regras não são implementadas na Fase 1, mas o banco da Fase 1 já reserva os campos que elas exigem.

### 2.1 Assinatura low ticket (Fase 7)

Pagamento via **Mercado Pago Assinaturas** (Pix e cartão, sem mensalidade fixa).

| Plano | Preço | Público | Libera |
|---|---|---|---|
| Várzea | Grátis | Jogador | Perfil e carta básica, 1 time, ranking, 3 palpites por semana |
| Craque | R$ 4,90/mês | Jogador | Carta especial, estatísticas detalhadas, palpites ilimitados, +100 moedas por mês, selo |
| Capitão | R$ 9,90/mês | Dono de time | Gerir elenco, amistosos ilimitados (grátis: 2 por mês), reservar quadra, página personalizada |
| Quadra | R$ 14,90/mês | Dono de quadra | Publicar quadra e agenda, receber reservas, destaque na busca |
| Campeonato | R$ 19,90 por evento | Organizador | Criar campeonato, chaveamento, tabela, inscrições |

- O plano anual cobra 10 meses e entrega 12.
- Craque e Capitão têm 7 dias grátis.
- Quem indica um novo assinante ganha 1 mês grátis.
- Os planos se somam no mesmo usuário.
- Quando a assinatura vence, a conta volta ao plano grátis sem perder dados. As funções pagas ficam visíveis e travadas.

### 2.2 XP, níveis, moedas e brindes (Fase 5)

**XP** mede progresso, só acumula e define o nível. **Moedas** são gastas em customização, destaques e palpites. Nenhuma das duas tem valor em dinheiro, e não existe aposta com dinheiro real (a Lei 14.790/2023 exige outorga federal para isso). O nome final da moeda ainda será escolhido.

Ganho de XP:

| Ação | XP |
|---|---|
| Jogar amistoso com placar confirmado pelos dois times | +50 |
| Vitória / empate | +30 / +10 |
| Gol / assistência | +10 / +5 |
| Craque da partida (votação) | +40 |
| Participar de campeonato | +100 |
| Campeão / vice | +500 / +250 |
| Acertar placar exato no palpite | +20 |
| Indicar amigo que joga uma partida | +50 |
| Login diário em sequência | +5 por dia, até 7 dias |

Antifraude: o XP de jogo só conta após os dois capitães confirmarem o placar; no máximo 2 jogos por dia rendem XP; conta nova só ganha XP de partida depois de completar o perfil.

Níveis vão de 1 a 100, com curva progressiva, agrupados em divisões:

| Divisão | Níveis | Privilégio |
|---|---|---|
| Bronze | 1–19 | — |
| Prata | 20–39 | Criar enquetes, moldura animada na carta |
| Ouro | 40–59 | Prioridade na fila de reserva de quadra, +10% de moedas |
| Elite | 60–79 | Validar placar de jogos de terceiros, selo verificado |
| Lenda | 80–99 | Destaque na home regional, convite antecipado para eventos grandes |
| Ícone da Várzea | 100 | Carta exclusiva, mural da fama permanente |

Brindes saem por **meta atingida**, nunca por sorteio. Sorteio configura promoção comercial e exige autorização federal (Lei 5.768/71). Parceiros locais fornecem os brindes em troca de exposição. Cada resgate gera um código único, que o parceiro valida no app.

Temporadas trimestrais reiniciam o ranking; XP e nível permanecem.

### 2.3 Times e transferências (Fase 2 e Fase 6)

- Cada jogador pertence a **um time por vez** e pode trocar de time sem limite.
- XP, nível e estatísticas pessoais acompanham o jogador. O histórico de jogos fica com o time antigo.
- O capitão só sai depois de transferir a capitania ou excluir o time.
- Cada transferência gera um post no feed.

Pedidos e convites:

- **Pedido do jogador** exige aprovação: o capitão aprova a entrada no time; o organizador aprova a inscrição em campeonato.
- **Inclusão pelo capitão ou pelo organizador** vale na hora, sem aprovação.
- O jogador incluído recebe notificação e pode recusar em até 48 horas sem penalidade, mesmo durante campeonato.
- Um jogador preso a campeonato ativo não pode ser incluído por terceiros em outro time.
- Um jogador cujo time não está em campeonato ativo sai automaticamente do time antigo ao ser incluído no novo.

Durante campeonato ativo:

- O jogador inscrito não se transfere direto para outro time.
- Para sair do time, pede autorização ao organizador.
- Aprovada a saída, o jogador fica fora do campeonato até o fim e só pode acompanhá-lo como espectador. Só entra em time novo depois que o campeonato terminar.
- Se o time ficar abaixo do mínimo de jogadores, o organizador recebe aviso.

A tabela `requests` (tipo, solicitante, aprovador, status, datas) registra todos os pedidos e serve de histórico para a moderação.

## 3. Hierarquia de usuários

Os papéis se somam. Há dois tipos.

**Papéis de plataforma** (valem para a conta toda):

| Papel | Origem | Escopo |
|---|---|---|
| Master | Seed de migração para varzeapro.master@gmail.com | Tudo: nomeia moderadores e parceiros, gere planos e brindes |
| Moderador | Nomeado pelo master | Uma região: denúncias, disputas de placar, banimentos |
| Parceiro | Aprovado pelo master | Valida códigos de brinde da própria loja |
| Jogador | Cadastro | Base de todo usuário |

**Papéis de contexto** (valem dentro de um time, quadra ou evento; Fases 2 a 6):

| Papel | Origem | Pode |
|---|---|---|
| Capitão | Cria o time (plano Capitão) | Convidar e remover jogadores, marcar jogos, confirmar placar, nomear vice |
| Vice-capitão | Nomeado pelo capitão | O mesmo que o capitão, exceto excluir o time e transferir a capitania |
| Dono de quadra | Cadastra quadra (plano Quadra) | Gerir agenda e aceitar ou recusar reservas |
| Organizador | Cria evento (pagamento avulso) | Gerir inscrições, chaveamento e resultados do evento |
| Validador | Divisão Elite | Confirmar placar disputado de jogos de terceiros |

O banco aplica todas as permissões via Row Level Security. O frontend apenas esconde o que o usuário não pode usar.

## 4. Escopo da Fase 1

### 4.1 Entra

1. **Landing pública** (`index.html`) no visual FC: hero, como funciona, planos, chamada para cadastro.
2. **Cadastro** com e-mail e senha ou com Google. Confirmação de e-mail obrigatória. Aceite de termos de uso e política de privacidade (LGPD).
3. **Login, recuperação de senha e logout.**
4. **Onboarding** em três passos após o primeiro login: dados básicos, foto, posição e atributos. O app fica bloqueado até o perfil estar completo.
5. **Criação e edição de perfil:** nome, apelido, data de nascimento, cidade e bairro (Guarulhos pré-selecionado), posição, pé dominante, altura, bio e foto enviada do dispositivo.
6. **Carta do jogador** estilo FC: foto, overall, posição, seis atributos (RIT, FIN, PAS, DRI, DEF, FIS), divisão e nível. Na Fase 1 o jogador autoavalia os atributos, com soma máxima de 360 e overall inicial máximo de 65.
7. **Perfil público** em `/jogador/{username}`.
8. **Painel master** mínimo: listar usuários, nomear e remover moderador e parceiro, banir e desbanir conta.
9. **Guardas de rota:** página logada sem sessão redireciona ao login; página restrita sem papel mostra "acesso negado".
10. **Painel do jogador** com a própria carta, nível e atalhos. Times e quadras aparecem como "em breve".

### 4.2 Fica de fora

Times, quadras, jogos, XP, moedas, campeonatos, feed, pagamento e testes automatizados de navegador.

### 4.3 Premissa de layout

Mobile first. O layout nasce para tela de celular e se expande para desktop.

## 5. Arquitetura

- **Frontend:** HTML, CSS e JavaScript puro em ES modules, sem etapa de build. Uma página HTML por tela.
- **Backend:** Supabase (Postgres, Auth, Storage, RLS e funções SQL), projeto na região `sa-east-1`.
- **Serverless:** pasta `api/` da Vercel, reservada para webhooks de pagamento (Fase 7).
- **Deploy:** Vercel conectada ao GitHub. Push na `main` publica em produção; cada branch gera uma URL de prévia.
- **Automação:** Google Apps Script na conta master, fora do núcleo do app.

### 5.1 Estrutura de pastas

```
varzeapro/
├── index.html                 # landing
├── login.html, cadastro.html, recuperar-senha.html
├── app/
│   ├── painel.html
│   ├── onboarding.html
│   ├── perfil.html            # criar e editar
│   ├── jogador.html           # perfil público
│   └── master.html            # painel master
├── assets/
│   ├── css/                   # tokens.css, base.css, components.css, card.css
│   ├── img/
│   └── js/
│       ├── core/              # config, supabase, auth, guard, api, errors
│       ├── components/        # player-card, avatar-upload, toast, modal, navbar
│       ├── lib/               # funções puras testáveis (overall, validação, imagem)
│       └── pages/             # um módulo por página
├── api/                       # serverless Vercel (Fase 7)
├── supabase/
│   ├── migrations/            # SQL versionado, aplicado em ordem
│   └── tests/                 # testes de RLS e triggers
├── apps-script/               # automações do Gmail master
├── tests/                     # testes JS (node --test)
├── docs/
│   ├── setup.md               # criação de contas e configuração
│   ├── checklist-manual.md
│   └── superpowers/specs/
├── vercel.json
└── .gitignore
```

### 5.2 Módulos centrais

| Módulo | Responsabilidade |
|---|---|
| `core/config.js` | URL do Supabase e chave anon (públicas por design) |
| `core/supabase.js` | Cliente Supabase único |
| `core/auth.js` | Cadastro, login, Google, logout, recuperação, sessão |
| `core/guard.js` | `requireAuth()`, `requireOnboarding()`, `requireRole(role)` |
| `core/api.js` | Toda leitura e escrita no banco. As páginas nunca chamam o Supabase direto |
| `core/errors.js` | Traduz erros do Supabase para mensagens em português |
| `lib/overall.js` | Cálculo de overall por posição, espelho do trigger SQL para a prévia |
| `lib/validate.js` | Validação de username, bio, atributos e datas |
| `lib/image.js` | Recorte quadrado, redimensionamento para 512 px, conversão para WebP |
| `components/player-card.js` | Renderiza a carta FC a partir de um perfil |
| `components/avatar-upload.js` | Seleção de arquivo, prévia e upload |

A chave `service_role` nunca entra no frontend nem no repositório.

## 6. Modelo de dados

```
regions
  id, name, state, slug (único), active
  seed: Guarulhos / SP

profiles                          -- 1:1 com auth.users
  id (= auth.users.id)
  username         único, minúsculo, [a-z0-9_], 3 a 20 caracteres
  full_name, nickname, birth_date
  region_id → regions, neighborhood
  position         GOL | ZAG | LAT | VOL | MEI | ATA
  foot             D | E | AMBOS
  height_cm, bio (até 160 caracteres), avatar_url
  attr_pac, attr_sho, attr_pas, attr_dri, attr_def, attr_phy   -- 1 a 99
  overall          calculado por trigger
  xp = 0, level = 1, coins = 0                                 -- Fase 5
  plan = 'free'    free | craque | capitao | quadra            -- Fase 7
  plan_expires_at
  onboarding_done = false, banned = false
  accepted_terms_at, created_at, updated_at

platform_roles
  profile_id → profiles, role (master | moderator | partner)
  region_id → regions (null = global)
  granted_by → profiles, granted_at
  chave única: (profile_id, role, region_id)

audit_log
  id, actor_id, action, target_type, target_id, payload jsonb, created_at
```

### 6.1 Regras no banco

- Um trigger em `auth.users` cria a linha de `profiles` no cadastro.
- Um trigger calcula `overall` como média ponderada dos atributos, com pesos por posição. `lib/overall.js` replica a fórmula para a prévia, e um teste garante que as duas versões coincidem.
- Um trigger recusa atributos cuja soma passe de 360 ou cujo overall passe de 65, enquanto a Fase 5 não liberar a evolução.
- O usuário não altera `xp`, `level`, `coins`, `plan`, `plan_expires_at`, `banned` nem `overall`. Só funções `security definer` ou o master mudam esses campos.
- A migração de seed concede o papel master ao usuário com e-mail varzeapro.master@gmail.com no primeiro login dele.
- Ações do master e de moderadores passam por funções SQL que gravam em `audit_log`.

### 6.2 RLS

| Tabela | Leitura | Escrita |
|---|---|---|
| `regions` | Pública | Só master |
| `profiles` | Logados veem perfis não banidos; master e moderador veem todos | Cada um edita o próprio perfil, só nos campos permitidos |
| `platform_roles` | Pública | Só master, via função |
| `audit_log` | Master e moderador | Nenhuma escrita direta; só funções |

Conta banida faz login, vê um aviso e não acessa mais nada.

### 6.3 Storage

- Bucket `avatars` com leitura pública.
- Caminho fixo `avatars/{user_id}/avatar.webp`; cada usuário escreve só na própria pasta.
- Limite de 2 MB e tipos `image/*`.
- O navegador recorta, redimensiona e converte antes do envio. A URL salva leva `?v={timestamp}` para furar o cache.

## 7. Fluxos

1. Landing → cadastro (e-mail e senha ou Google).
2. E-mail de confirmação → login.
3. Sem `onboarding_done` → onboarding: dados, foto, atributos com prévia da carta ao vivo.
4. Perfil completo → painel com carta, nível e atalhos.
5. Edição de perfil a qualquer momento em `app/perfil.html`.
6. Sessão expirada → login → retorno à página de origem (`?next=`).

## 8. Visual

- Fundo escuro `#0B0F1A`, acento verde-neon `#00FF87`, dourado `#F5C542`.
- Google Fonts: Oswald para títulos e números, Inter para texto.
- Carta em formato de escudo com gradiente por divisão: bronze, prata, ouro, elite (roxo), lenda (azul-gelo), ícone (branco e dourado).
- Microanimações: carta vira ao tocar ou passar o mouse, brilho na borda, barra de XP que enche.
- Todas as cores e espaçamentos vivem em `assets/css/tokens.css`.
- Contraste mínimo AA, foco visível no teclado, `prefers-reduced-motion` desliga as animações.

## 9. Tratamento de erros

- Erros do Supabase viram mensagens claras em português ("E-mail ou senha incorretos", "Esse apelido já está em uso").
- Upload com falha mantém a foto anterior e mostra aviso.
- Sem conexão, uma faixa fixa avisa o usuário e o formulário preserva o que foi digitado.
- Erros inesperados mostram um toast genérico e vão para o console com contexto.

## 10. Configuração e contas

Todas as contas são gratuitas e criadas com varzeapro.master@gmail.com: GitHub (repositório privado `varzeapro`), Supabase (`sa-east-1`), Vercel e Google Cloud Console (credencial OAuth). O arquivo `docs/setup.md` descreve cada passo.

Segredos ficam nas Environment Variables da Vercel e nas Propriedades do Script do Apps Script. O `.gitignore` bloqueia `.env*`.

## 11. Apps Script

`apps-script/resumo-diario.gs` envia todo dia às 8h, ao Gmail master, o resumo de novos cadastros, perfis completos e banimentos. O script lê o Supabase pela API REST com a chave guardada nas Propriedades do Script. A instalação é manual e está descrita em `docs/setup.md`.

## 12. Testes

- **Banco (`supabase/tests/`):** usuário A não edita o perfil de B; usuário não altera o próprio `xp`, `plan` ou `banned`; atributos acima do teto são recusados; só o master concede papéis; upload fora da própria pasta é recusado; conta banida não lê perfis.
- **JavaScript (`tests/`, `node --test`):** overall por posição, validação de username e atributos, tradução de erros, cálculo de dimensões do redimensionamento.
- **Manual (`docs/checklist-manual.md`):** cadastro, confirmação, onboarding, foto, edição, perfil público, guardas e painel master, no celular e no desktop, antes de cada deploy.

## 13. Critérios de pronto

- Um usuário novo se cadastra, confirma o e-mail, completa o onboarding com foto e vê a própria carta, tanto no celular quanto no desktop, na URL de produção da Vercel.
- O master nomeia um moderador e bane uma conta, e as duas ações aparecem no `audit_log`.
- Todos os testes de banco e de JavaScript passam.
- O checklist manual passa por completo.
