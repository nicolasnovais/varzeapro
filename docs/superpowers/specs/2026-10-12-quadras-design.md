# VarzeaPro — Fase 3: Quadras (Design)

- **Data:** 2026-10-12
- **Status:** aprovado em sessão de brainstorming, aguardando revisão da spec escrita
- **Depende de:** Fase 1 (`2026-10-10-fundacao-design.md`), Fase 2 (`2026-10-10-times-design.md`) e Fase 2.5 (`2026-10-12-polimento-design.md`)

## 1. Objetivo

Donos de quadra publicam seus locais, montam a agenda e recebem reservas de times. No dia do jogo, o dono confere na entrada, por QR Code, quem está na lista da reserva e registra o pagamento de cada um ou do time.

A fase sai em três entregas, cada uma com plano, branch e verificação em produção próprios, sob esta única spec:

| Entrega | Conteúdo | Resultado utilizável |
|---|---|---|
| **3A: Locais e quadras** | Cadastro do local com CEP, pino no mapa, fotos e fachada; checagem de duplicidade; aprovação pela moderação; quadras, agenda, preços e operadores; busca com mapa; página pública do local | Locais aprovados aparecem na busca, com a agenda livre da semana |
| **3B: Reservas** | Pedido do capitão ou vice, aceite e recusa do dono, lista com elenco e convidados, cancelamento, falta, avisos no sino e por e-mail | Reserva de ponta a ponta, sem check-in |
| **3C: Check-in e pagamento** | "Meu QR" com código que muda a cada 30 s e funciona sem internet, leitor do dono e dos operadores, código digitado, Pix gerado pelo app, "cada um paga" ou "capitão paga" | O ciclo completo na quadra |

A 3B começa só depois de a 3A ser aprovada em produção pelo usuário, e a 3C depois da 3B.

## 2. Decisões

| Tema | Decisão |
|---|---|
| Quem publica | Qualquer jogador com onboarding completo cadastra um local. O local só aparece na busca depois que o master ou um moderador da região aprova. A Fase 7 passará a exigir o plano Quadra. |
| Local e quadras | Um **local** (endereço) tem uma ou mais **quadras**, cada uma com modalidade própria (`campo`, `society` ou `futsal`). A duplicidade é checada no local. |
| Prova de existência | CEP preenchido pelo ViaCEP, número, pino no mapa (OpenStreetMap), pelo menos 2 fotos com uma de fachada, telefone ou WhatsApp, e a checagem humana da moderação com link para o Google Maps. |
| Duplicidade | O banco recusa um segundo local com o mesmo CEP e número enquanto o primeiro estiver pendente ou aprovado. Locais num raio de 100 m aparecem como possíveis duplicatas, para o dono no cadastro e para a moderação na revisão. |
| Agenda | Grade semanal por quadra (dia, abre, fecha), bloqueios (intervalos fechados) e horários extras avulsos (abrem fora da grade numa data). As reservas começam a cada 30 minutos. |
| Durações | 1 h, 1 h 30 e 2 h. O dono escolhe quais oferece em cada quadra. |
| Preço | Por jogador, escolhido de uma lista fixa: R$ 5, 10, 15, 20, 25, 30, 35, 40, 45 ou 50. Cada duração oferecida tem um preço normal e um preço de pico. As faixas de pico são marcadas na grade semanal. A reserva usa o preço da faixa em que começa e guarda o valor do momento do pedido. |
| Quem reserva | Capitão ou vice, em nome do time. O dono (não os operadores) aceita ou recusa. |
| Lista da reserva | O elenco ativo do time e até 10 convidados com conta no app, adicionados por @username pelo capitão ou vice. O adversário entra na Fase 4, quando o amistoso for marcado na reserva. |
| Pagamento | Fora do caminho da reserva: a reserva aceita está garantida. O pagamento acontece na chegada, por Pix gerado pelo app (direto para a chave do dono) ou em dinheiro. O VarzeaPro não intermedeia dinheiro. |
| Quem paga | O capitão escolhe na reserva: "cada um paga o seu" (cada jogador paga no próprio check-in) ou "eu pago o total" (o capitão paga presentes × valor por jogador). |
| Check-in | O jogador mostra o QR ("Meu QR") ou dita o código de 6 dígitos. O dono ou um operador lê na tela "Check-in". O código muda a cada 30 s, funciona sem internet no celular do jogador e não pode ser reaproveitado. |
| Operadores | O dono indica até 3 operadores por @username. Eles só fazem check-in e marcam pagamento. |
| Cancelamento | O capitão ou vice cancela pelo app até 24 h antes do início. O dono cancela a qualquer momento, com motivo obrigatório. |
| Falta | Reserva confirmada sem nenhum check-in até o fim vira "não compareceu" e entra no histórico do time, visível ao dono em pedidos futuros. Punição automática fica para depois (seção 12). |
| Pedido sem resposta | Expira no horário de início e vira recusado com o motivo "sem resposta". |
| Antecedência | Pedidos de até 60 dias à frente e com pelo menos 1 h de antecedência. |
| Onde fica a lógica | Funções RPC `security definer` no Postgres, como na Fase 2. `pg_cron` encerra prazos a cada 15 minutos. O frontend lê por RLS e escreve só pelas funções, via `core/api.js`. |

## 3. Modelo de dados

Nomes em inglês e snake_case. Valores em dinheiro em centavos (`int`). Horários de grade em `time` local; instantes em `timestamptz`; conversões com `at time zone 'America/Sao_Paulo'`.

### 3.1 Entrega 3A — migração `0007_venues.sql`

```
venues
  id bigint identity pk
  slug text unique                  -- /quadra/{slug}; slugify(nome), sufixo -2, -3… em colisão
  name text                         -- 3 a 60 caracteres
  owner_id uuid -> profiles
  region_id bigint -> regions
  cep text                          -- 8 dígitos
  street, number, complement, neighborhood, city, state text
  lat double precision, lng double precision
  phone text                        -- 10 ou 11 dígitos (fixo ou celular)
  pix_key text, pix_key_type text   -- cpf | cnpj | email | phone | random
  description text                  -- até 500 caracteres
  status text                       -- draft | pending | approved | rejected | suspended
  review_note text, reviewed_by uuid, reviewed_at timestamptz
  created_at, updated_at timestamptz
  unique index (cep, number) where status in ('pending', 'approved')

venue_photos
  id bigint identity pk
  venue_id -> venues on delete cascade
  url text, kind text               -- facade | other
  position smallint

venue_operators
  venue_id -> venues, profile_id -> profiles, added_by uuid, added_at
  primary key (venue_id, profile_id)  -- até 3 por local

courts
  id bigint identity pk
  venue_id -> venues on delete cascade
  name text                         -- "Campo 1", 2 a 30 caracteres
  modality text                     -- campo | society | futsal
  active boolean default true

court_hours        (court_id, weekday 0-6, opens time, closes time)
court_peaks        (court_id, weekday 0-6, starts time, ends time)
court_extra_windows(court_id, day date, starts time, ends time)
court_blocks       (court_id, starts_at timestamptz, ends_at timestamptz, reason text)
court_prices       (court_id, minutes 60|90|120, price_cents, peak_price_cents)
  -- price_cents e peak_price_cents em (500, 1000, …, 5000)
```

O cadastro cria o local como `draft`, sobe as fotos (o caminho do arquivo precisa do id) e então chama `submit_venue`, que valida tudo e muda para `pending`. Depois de aprovado, endereço, CEP, número e pino ficam travados para o dono; nome, telefone, Pix, descrição, fotos extras, quadras, agenda, preços e operadores continuam editáveis. Mudar endereço exige a moderação (fora do escopo, seção 12).

Bucket `venues`: caminho `{venue_id}/{arquivo}`, até 2 MB, WebP, JPEG ou PNG, mesmo processamento do avatar (`processAvatar`, quadrado de até 512 px). Entre 2 e 8 fotos por local, pelo menos uma `facade`.

### 3.2 Entrega 3B — migração `0008_reservations.sql`

```
reservations
  id bigint identity pk
  court_id -> courts, team_id -> teams, requested_by uuid
  starts_at, ends_at timestamptz, minutes smallint
  price_cents int                   -- preço por jogador congelado no pedido
  is_peak boolean
  payment_mode text                 -- each | captain
  status text                       -- pending | confirmed | rejected | cancelled_team
                                    -- | cancelled_owner | no_show | completed
  status_reason text
  answered_by uuid, answered_at, cancelled_by uuid, cancelled_at
  created_at timestamptz
  exclude using gist (court_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('pending', 'confirmed'))   -- extensão btree_gist

reservation_guests
  reservation_id -> reservations on delete cascade
  profile_id -> profiles, added_by uuid, added_at
  primary key (reservation_id, profile_id)        -- até 10 por reserva
```

### 3.3 Entrega 3C — migração `0009_checkins.sql`

```
checkin_secrets                     -- sem acesso pela API (RLS sem políticas)
  profile_id pk -> profiles
  secret bytea                      -- 20 bytes aleatórios
  last_step bigint                  -- último passo TOTP aceito (anti-reuso)
  created_at

checkins
  id bigint identity pk
  reservation_id -> reservations, profile_id -> profiles
  scanned_by uuid, method text      -- qr | code
  paid boolean, paid_method text    -- pix | cash; nulos no modo captain
  created_at
  unique (reservation_id, profile_id)

reservations (+ colunas)
  paid_at timestamptz, paid_by uuid, paid_method text   -- modo captain
```

## 4. Regras e funções RPC

Toda escrita passa por funções `security definer` que validam a regra, gravam `audit_log` e criam notificações na mesma transação. Erros de negócio usam o prefixo `VP_` (seção 7).

### 4.1 Locais (3A)

- `create_venue(...)` → cria em `draft` com o dono = `auth.uid()`; exige onboarding completo.
- `update_venue(id, ...)` → só o dono; respeita os campos travados após aprovação.
- `add_venue_photo`, `remove_venue_photo`, `reorder_venue_photos` → só o dono.
- `submit_venue(id)` → `draft` ou `rejected` para `pending`; exige CEP com 8 dígitos, número, pino, telefone, chave Pix válida pelo tipo, de 2 a 8 fotos com uma `facade`, ao menos uma quadra ativa com horário e preço. Recusa duplicata de CEP e número (`VP_VENUE_DUPLICATE`).
- `venues_near(lat, lng, meters default 100)` → locais `pending` ou `approved` no raio, por distância de Haversine em SQL, sem PostGIS. Devolve só id, nome, endereço e status.
- `review_venue(id, approve boolean, note)` → master, ou moderador da mesma região; recusa exige nota. Notifica o dono.
- `set_venue_status(id, 'suspended' | 'approved', note)` → master ou moderador da região.
- `add_venue_operator(venue, username)`, `remove_venue_operator(venue, profile)` → só o dono; até 3 (`VP_OPERATOR_LIMIT`).
- Quadras e agenda: `save_court(...)`, `set_court_hours(court, jsonb)`, `set_court_peaks(court, jsonb)`, `add_court_extra_window`, `remove_court_extra_window`, `add_court_block`, `remove_court_block`, `set_court_prices(court, jsonb)` → só o dono; validam faixas (abre antes de fecha, sem sobreposição no mesmo dia) e preços (`VP_PRICE_INVALID`).
- `court_busy(court, from, to)` → intervalos ocupados (pendentes, confirmados e bloqueios) sem identificar o time; usado para montar a agenda livre.

### 4.2 Reservas (3B)

- `request_reservation(court, starts_at, minutes, payment_mode)` → capitão ou vice de time ativo; local `approved` e quadra ativa; duração oferecida pela quadra; início em múltiplo de 30 min, de 1 h a 60 dias à frente; o intervalo cabe inteiro numa faixa da grade ou num horário extra do dia e não toca bloqueio (`VP_SLOT_OUTSIDE_HOURS`); sem sobreposição (`VP_SLOT_UNAVAILABLE`, garantido também pela restrição de exclusão). Congela `price_cents` e `is_peak`. Notifica o dono e os operadores.
- `answer_reservation(id, accept boolean, reason)` → só o dono; só `pending`. Notifica capitão e vices.
- `cancel_reservation(id, reason)` → capitão ou vice até 24 h antes (`VP_CANCEL_TOO_LATE`); o dono a qualquer momento antes do fim, com motivo obrigatório. Notifica o outro lado.
- `add_reservation_guest(id, username)`, `remove_reservation_guest(id, profile)` → capitão ou vice; até 10 (`VP_GUEST_LIMIT`); o convidado não pode já estar no elenco. O convidado recebe aviso no sino.
- `reservation_roster(id)` → elenco ativo do time no momento da consulta mais os convidados, com marcação de origem (`team` ou `guest`).
- Tarefa `pg_cron` a cada 15 minutos (`close_reservations`): pedidos `pending` com início já passado viram `rejected` ("sem resposta"); confirmadas com fim já passado viram `completed` se houver check-in e `no_show` se não houver. Antes da 3C, toda confirmada passada vira `completed`.

### 4.3 Check-in e pagamento (3C)

- Código: TOTP (RFC 6238), HMAC-SHA1, 6 dígitos, passo de 30 s. O banco aceita a janela atual e a vizinha (±1 passo) e grava `last_step`; um passo já usado é recusado (`VP_CHECKIN_INVALID`).
- `get_my_checkin_secret()` → devolve o segredo do próprio jogador em base32, criando-o se não existir. `reset_my_checkin_secret()` → gera outro e invalida o anterior.
- `checkin_scan(reservation, payload)` → dono ou operador do local da reserva; reserva `confirmed`; agora entre 30 min antes do início e o fim (`VP_CHECKIN_WRONG_TIME`). `payload` é o conteúdo do QR (`VP1:<profile_id>:<código>`) ou 6 dígitos; com dígitos, o banco testa o código contra cada pessoa da lista e, se mais de uma bater, pede o QR. Pessoa fora da lista: `VP_CHECKIN_NOT_LISTED`; já registrada: `VP_CHECKIN_ALREADY`. Cria o check-in e devolve nome, foto, origem (`team` ou `guest`), modo de pagamento e valor.
- `checkin_mark_paid(checkin, method)` → modo `each`; dono ou operador; `pix` ou `cash`.
- `reservation_mark_paid(reservation, method)` → modo `captain`; dono ou operador; grava `paid_at`, `paid_by` e `paid_method`.
- A chave Pix e o nome do dono só são devolvidos ao dono, aos operadores e a quem está na lista de uma reserva confirmada naquele local.

### 4.4 Leitura (RLS)

- `venues`, `venue_photos`, `courts` e tabelas de agenda e preço: todos leem locais `approved`; o dono e a moderação leem todos os seus, inclusive `draft`, `pending`, `rejected` e `suspended`. As colunas `pix_key` e `pix_key_type` não entram no `select` público; saem só pela função da seção 4.3.
- `venue_operators`: o dono e os próprios operadores.
- `reservations` e `reservation_guests`: o time (todo o elenco ativo), os convidados, o dono e os operadores do local, e a moderação.
- `checkins`: o dono, os operadores, o próprio jogador e o capitão e vices do time.

## 5. Telas e componentes

### 5.1 Páginas novas

| Página | Entrega | Conteúdo |
|---|---|---|
| `/app/quadras.html` | 3A | Busca: lista e mapa, filtros de cidade, bairro e modalidade. Só locais aprovados. |
| `/quadra/{slug}` (`app/quadra.html`) | 3A | Fotos, quadras, preços (normal e pico), mapa, telefone e agenda livre da semana por quadra e duração. Na 3B ganha o formulário de pedido. |
| `/app/local-novo.html` | 3A | Cadastro em passos: CEP (ViaCEP) e número; pino no mapa, com "usar minha localização"; fotos com a fachada; telefone e Pix; primeira quadra, grade e preços; revisão com as possíveis duplicatas; enviar. |
| `/app/local.html?id=` | 3A | Gestão do dono: status e nota da moderação, dados, fotos, quadras, grade, pico, bloqueios, horários extras, preços e operadores. Na 3B ganha a agenda de reservas do dia com aceite e recusa. |
| `/app/reserva.html?id=` | 3B | Status, quadra, horário, valor por jogador, modo de pagamento, lista (elenco e convidados), adicionar convidado, cancelar. Para o dono: aceitar, recusar e cancelar com motivo. |
| `/app/meu-qr.html` | 3C | QR e código de 6 dígitos que mudam a cada 30 s, barra de tempo, "trocar meu código". Funciona offline depois do primeiro acesso. |
| `/app/checkin.html` | 3C | Para dono e operadores: reservas de hoje do local; leitor de QR pela câmera e campo de código; cartão do jogador; Pix (QR e copia-e-cola) do valor; marcar Pix ou dinheiro; no modo capitão, "Cobrar o total" e "Marcar como pago". |

O painel master (`/app/master.html`) ganha a aba "Locais pendentes" (3A): fotos, endereço, link para o Google Maps (`https://www.google.com/maps/search/?api=1&query=<lat>,<lng>`), possíveis duplicatas no raio e aprovar ou recusar com nota. O moderador vê só a própria região.

### 5.2 Bibliotecas e componentes novos

- `lib/venue.js` (3A): normalização e validação de CEP, telefone, chave Pix por tipo, lista de preços, durações e distância de Haversine (a mesma regra do SQL).
- `lib/schedule.js` (3A): gera os inícios livres de uma quadra num dia a partir da grade, horários extras, bloqueios, intervalos ocupados e duração; marca pico. É a mesma regra de `request_reservation`; os dois lados têm testes com os mesmos casos.
- `lib/totp.js` (3C): base32, cálculo TOTP com WebCrypto (HMAC-SHA1) e o formato do QR.
- `lib/pix.js` (3C): BR Code estático (EMV) com chave, nome (sem acento, até 25 caracteres), cidade (até 15), valor com 2 casas e CRC16-CCITT.
- `components/venue-map.js` (3A): Leaflet com tiles do OpenStreetMap e o crédito "© OpenStreetMap"; modos "escolher pino" e "mostrar locais".
- `components/schedule-editor.js` (3A): grade semanal, pico, bloqueios e horários extras.
- `components/price-picker.js` (3A): durações e preços normal e de pico pela lista fixa.
- `components/qr-scanner.js` (3C): câmera com `BarcodeDetector` quando existir; senão `jsQR`.
- `components/qr-code.js` (3C): desenha QR (para "Meu QR" e para o Pix).

Bibliotecas externas, com versão fixa: Leaflet (JS pelo jsDelivr; CSS e ícones copiados para `assets/vendor/leaflet/`), `jsQR` e um gerador de QR, ambos pelo jsDelivr.

### 5.3 Mudanças no que existe

- `vercel.json`:
  - CSP `connect-src` ganha `https://viacep.com.br`;
  - `img-src` ganha `https://*.tile.openstreetmap.org`;
  - `Permissions-Policy` passa a `camera=(self), microphone=(), geolocation=(self)`;
  - rewrite `/quadra/:slug`.
- `core/api.js`: funções das seções 4.1 a 4.3.
- `core/errors.js`: mensagens da seção 7.
- `components/navbar.js`: link "Quadras" (3A); "Meu QR" (3C).
- Painel do jogador: "Minhas reservas" do time (3B).
- `apps-script/avisos-email.gs`: os novos tipos da seção 8.

## 6. Notificações

Novos tipos no sino (tabela `notifications` da Fase 2):

| Tipo | Para | Entrega |
|---|---|---|
| `venue_approved`, `venue_rejected` | dono | 3A |
| `venue_operator_added` | operador | 3A |
| `reservation_requested` | dono e operadores | 3B |
| `reservation_accepted`, `reservation_rejected`, `reservation_expired` | capitão e vices | 3B |
| `reservation_cancelled` | o outro lado (time ou dono e operadores) | 3B |
| `reservation_guest_added` | convidado | 3B |

## 7. Erros

| Código | Mensagem |
|---|---|
| `VP_VENUE_DUPLICATE` | Esse local já está no app. Fale com a moderação se ele for seu. |
| `VP_VENUE_INCOMPLETE` | Complete o endereço, o pino, as fotos (com a fachada), o telefone, o Pix e ao menos uma quadra com horário e preço. |
| `VP_VENUE_NOT_APPROVED` | Esse local ainda não foi aprovado. |
| `VP_VENUE_LOCKED` | O endereço não muda depois da aprovação. Fale com a moderação. |
| `VP_NOT_VENUE_OWNER` | Só o dono do local pode fazer isso. |
| `VP_NOT_VENUE_STAFF` | Só o dono ou um operador do local pode fazer isso. |
| `VP_OPERATOR_LIMIT` | O local já tem 3 operadores. |
| `VP_PRICE_INVALID` | Escolha um valor da lista (R$ 5 a R$ 50 por jogador). |
| `VP_HOURS_INVALID` | Confira os horários: o fim vem depois do início e as faixas não se sobrepõem. |
| `VP_PIX_INVALID` | Chave Pix inválida para o tipo escolhido. |
| `VP_SLOT_OUTSIDE_HOURS` | A quadra não abre nesse horário. |
| `VP_SLOT_UNAVAILABLE` | Esse horário acabou de ser reservado. Escolha outro. |
| `VP_SLOT_TOO_SOON` | Peça com pelo menos 1 hora de antecedência e até 60 dias à frente. |
| `VP_RESERVATION_CLOSED` | Essa reserva já foi respondida, cancelada ou encerrada. |
| `VP_CANCEL_TOO_LATE` | Faltam menos de 24 horas. Para cancelar, fale com o dono da quadra. |
| `VP_GUEST_LIMIT` | A reserva já tem 10 convidados. |
| `VP_GUEST_IN_TEAM` | Esse jogador já está no elenco. |
| `VP_CHECKIN_INVALID` | Código inválido ou vencido. Peça para atualizar o QR. |
| `VP_CHECKIN_AMBIGUOUS` | Esse código serve para mais de um jogador. Leia o QR. |
| `VP_CHECKIN_NOT_LISTED` | Esse jogador não está na lista desta reserva. |
| `VP_CHECKIN_ALREADY` | Esse jogador já fez check-in. |
| `VP_CHECKIN_WRONG_TIME` | O check-in abre 30 minutos antes do início e fecha no fim da reserva. |

Falhas externas: ViaCEP fora do ar ou CEP inexistente mostram "Não achamos esse CEP. Preencha o endereço à mão." e liberam os campos; mapa sem carregar mostra "Não deu para carregar o mapa" e mantém o resto da tela; câmera negada mostra o campo de código.

## 8. E-mail de avisos

Quatro tipos novos entram no Apps Script da Fase 2, com o mesmo envio a cada 15 minutos e a mesma preferência `email_notifications`:

| Tipo | Para | Assunto |
|---|---|---|
| `venue_reviewed` | dono | "Seu local foi aprovado" ou "Seu local precisa de ajustes" |
| `reservation_requested` | dono e operadores | "Novo pedido de reserva: {quadra}, {data} {hora}" |
| `reservation_answered` | capitão e vices | "Reserva aceita" ou "Reserva recusada" |
| `reservation_cancelled` | o outro lado | "Reserva cancelada: {quadra}, {data} {hora}" |

## 9. Segurança

- O segredo do código de check-in nunca sai do banco para outra pessoa: só o próprio jogador o recebe. No aparelho, fica no armazenamento do navegador, protegido pela CSP; "trocar meu código" invalida o anterior.
- Cada código é aceito uma vez (`last_step`), então um print ou uma foto do QR não servem depois de lidos.
- A chave Pix do dono é dado pessoal: sai só pela função da seção 4.3, para quem tem motivo de vê-la.
- O Pix vai direto para o dono; o VarzeaPro não guarda nem movimenta dinheiro, nem confirma pagamento por conta própria. "Pago" é uma marcação do dono ou do operador e fica registrada com quem marcou.
- Fotos e textos do local passam pelo mesmo cuidado de sempre: nada de `innerHTML`, SVG e QR desenhados com `createElementNS` ou canvas.
- Toda ação de moderação, de agenda, de reserva e de check-in grava `audit_log`.

## 10. Testes

Automatizados (`node --test`):

- `tests/venue.test.js`: CEP, telefone, cada tipo de chave Pix, lista de preços, durações e Haversine (com um par de pontos conhecido a cerca de 100 m).
- `tests/schedule.test.js`: grade simples; duas faixas no mesmo dia; pico; bloqueio no meio; horário extra; reserva existente; duração que não cabe antes do fechamento; início em múltiplos de 30 min; dia sem grade; fuso de São Paulo.
- `tests/totp.test.js`: vetores SHA1 do RFC 6238 (truncados para 6 dígitos), base32 e o formato `VP1:`.
- `tests/pix.test.js`: CRC16 de um payload de exemplo do manual do BR Code do Banco Central; nome e cidade sem acento e cortados; valor com 2 casas; montagem completa conferida campo a campo.

SQL (um arquivo por migração, no padrão das fases anteriores):

- `007`: duplicidade por CEP e número; `venues_near` no raio; `submit_venue` com e sem requisitos; aprovação por moderador da região e recusa por moderador de outra região; travas após aprovação; preço fora da lista; operadores até 3; RLS de rascunho e de chave Pix.
- `008`: pedido dentro e fora da grade; sobreposição; antecedência; só capitão ou vice; aceite só pelo dono; cancelamento antes e depois de 24 h; convidados até 10 e sem repetir elenco; `close_reservations` para sem resposta e concluída.
- `009`: código certo, errado, vencido e reutilizado; fora da lista; fora do horário; operador pode, estranho não pode; marcação de pagamento nos dois modos; `close_reservations` para `no_show`.

Navegador: Chrome headless a 375 px e no desktop para busca, mapa, cadastro em passos, página do local, reserva, "Meu QR" e check-in com código digitado. O checklist manual ganha as seções "Locais", "Reservas" e "Check-in".

## 11. Entrega

- Três planos em sequência, um por entrega, cada um com branch própria (`fase-3a-locais`, `fase-3b-reservas`, `fase-3c-checkin`).
- Cada entrega tem sua migração, aplicada pelo usuário no SQL Editor pela área de transferência, seguida do teste SQL. Tarefas de interface que dependem da migração só vão para a `main` depois de o usuário confirmar que ela rodou.
- Depois de cada tarefa, fast-forward da `main` e push, para chegar à Vercel.
- Cada entrega termina com o checklist da sua seção rodado pelo usuário em produção.

## 12. Fora do escopo

- Pagamento automático pelo Mercado Pago, com confirmação e estorno no app (Fase 7).
- Punição automática por falta (por exemplo, 2 faltas em 30 dias bloqueiam reservas por 15 dias). Combinada para depois da Fase 3.
- Prioridade da divisão Ouro na fila de reservas (Fase 5).
- Time adversário na lista da reserva (Fase 4).
- Mudança de endereço de local aprovado, transferência de dono e reivindicação de local cadastrado por outra pessoa.
- Avaliações e notas de quadra.
- Mensalista e reserva recorrente.
- Planos pagos Quadra e Capitão (Fase 7).
