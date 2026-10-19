# Modo Deus: design

Data: 2026-10-19. Aprovado em conversa com o usuário, seção a seção.

## 1. Objetivo

A conta master ganha acesso total ao app: vê, edita, aprova, cancela e pune qualquer coisa, sem depender de ser dono, capitão ou membro. O card do master mostra a divisão exclusiva "Dono da Rua", com nível 99 e XP 999.999, todos fictícios.

Todos os outros usuários seguem o fluxo estabelecido nas fases 1 a 3B. Nenhuma regra muda para eles.

### 1.1 Já entregue

A migração `0008c_master_self_review.sql` (commit 914e2ca, aplicada em produção em 2026-10-19) deixa o master revisar os próprios locais. Moderadores regionais continuam sem revisar o próprio local.

### 1.2 Fora deste pacote

- SMTP próprio no Supabase Auth, para que os e-mails de recuperação de senha cheguem. É configuração no painel, tratada à parte.
- Checklist "Reservas" da 3B, que foi pausado e será retomado depois.

## 2. Decisões

| Tema | Decisão |
|---|---|
| Quem é Deus | Quem tem o papel `master` e não está banido. Não há campo novo. |
| Escopo | Acesso total: reservas, times, locais, usuários, leitura de tudo e prazos. |
| Abordagem | Passe livre nas funções de **permissão**; as funções de **identidade** não mudam. |
| Limite que continua valendo | Dois jogos não ocupam a mesma quadra no mesmo horário (restrição de exclusão). O limite de 60 dias de antecedência também continua. |
| Auditoria | Toda ação que só passou por causa do Modo Deus grava `payload.god = true` no `audit_log`. |
| Autoproteção | O master não bane a si mesmo e não remove o próprio papel master. |
| Divisão | "Dono da Rua", derivada do papel master; nenhum nível a alcança. |
| Nível e XP | 99 e 999.999, gravados pela migração no perfil do master. Atributos e overall continuam reais. |
| Quem vê o card | Todos, no perfil público e no card do master. |

## 3. Banco: migração `0010_god_mode.sql`

A numeração `0009` fica reservada para a 3C.

### 3.1 Base

- `vp_is_god()`: `is_master() and not current_user_banned()`. É a única fonte do Modo Deus.
- `vp_god_audit(action, target_type, target_id, payload)`: grava no `audit_log` com `payload || {"god": true}`. Só é chamada quando a ação passou **apenas** por causa do Modo Deus.

### 3.2 Funções de permissão que ganham `or vp_is_god()`

Leitura:
- `can_see_venue`, `can_see_court`, `can_see_reservation`, `can_manage_venue_photos`.
- `venue_private` (chave Pix) passa a aceitar o master.

Exigência:
- `vp_require_venue_owner`, `vp_require_court_owner`: editar qualquer local, quadra, grade, bloqueio, horário extra e preço.
- `vp_require_staff`, `vp_require_captain`, `can_manage_crest`: editar qualquer time e escudo, trocar capitão, remover membros, dissolver.

Cada função redefinida mantém assinatura, `security definer set search_path = public` e grants.

### 3.3 Funções de identidade que não mudam

`has_role`, `is_master`, `is_staff`, `is_venue_owner`, `is_venue_staff`, `is_team_staff`.

Elas decidem quem recebe avisos, quem conta como "o time" e quem é "o dono". Como não mudam, o master não recebe os avisos de locais e times alheios e não aparece como dono ou membro nas listas.

### 3.4 RPCs com checagem no próprio corpo

Cada um é redefinido a partir do corpo atual (0008 e 0008b), com um ramo para o master:

| RPC | Poder do master |
|---|---|
| `answer_reservation` | Aceita e recusa qualquer pedido. |
| `cancel_reservation` | Cancela qualquer reserva aberta como dono (`cancelled_owner`), com motivo obrigatório e sem a regra das 24 h. |
| `add_reservation_guest`, `remove_reservation_guest` | Mexe em qualquer lista aberta. |
| `reservation_roster`, `team_reservation_stats` | Vê qualquer lista e histórico. |
| `request_reservation` | Pede em nome de qualquer time não dissolvido, sem o mínimo de 1 h. O máximo de 60 dias e a trava de horário continuam. |

Os avisos e e-mails seguem as regras atuais: quem recebe é o time ou a equipe do local, como se a ação tivesse vindo do dono ou do capitão. O campo `actor` traz o username do master.

### 3.5 Usuários

RPCs novos, só para o master:
- `admin_set_banned(p_profile uuid, p_banned boolean)`. Recusa `p_profile = auth.uid()` com `VP_FORBIDDEN`.
- `admin_update_profile(p_profile uuid, p_nickname text, p_shirt_number smallint, p_position text)`. Usa as mesmas validações do perfil.

Os dois gravam no `audit_log`. Se já existir um RPC de banimento no painel master, ele é reaproveitado em vez de duplicado.

Remover o próprio papel master também passa a ser recusado com `VP_FORBIDDEN`.

### 3.6 Perfil do master

A migração grava `level = 99` e `xp = 999999` no perfil de quem tem o papel master. Ela roda com privilégio administrativo, que o trigger `profiles_before_write` já permite. Usuários comuns continuam barrados pelo trigger (`VP_PROTECTED_FIELD`).

### 3.7 Teste `010_god_mode_test.sql`

Para cada poder, dois casos: o master consegue, e um usuário comum sem vínculo continua barrado. Mais:
- o master não recebe aviso de local ou time alheio depois de agir nele;
- o master não bane a si mesmo e não remove o próprio papel;
- um master banido perde o Modo Deus;
- a trava de horário duplicado vale também para o master;
- ações do Modo Deus gravam `payload.god = true`.

O teste segue o estilo de `008` e `008b`: schema `vp_test`, ids fixos com prefixo próprio, limpeza no fim e a linha final `OK: 010_god_mode_test passou`.

## 4. Telas

### 4.1 Base

- `core/api.js` ganha `isGod()`. Reaproveita a leitura de papéis já usada no painel master e na moderação e guarda o resultado durante a página.
- As regras puras de `lib/` recebem `god` como opção, por exemplo `canAnswer(r, { god })` e `teamCancelState(r, now, { god })`. Os testes de `node --test` cobrem os dois lados.

### 4.2 O que cada tela libera

| Tela | Para o master |
|---|---|
| Página da quadra | Pede reserva escolhendo qualquer time num seletor da folha; vê horários a partir de agora. |
| Página da reserva | Aceitar, recusar, cancelar com motivo a qualquer momento, adicionar e remover convidados, ver o histórico do time. |
| Gestão do local | Abre qualquer local: dados, fotos, Pix, quadras, grade, preços e o painel "Reservas". |
| Página do time | Editar, escudo, trocar capitão, remover membros, dissolver. |
| Perfil de jogador | Botões "Editar" (apelido, número, posição) e "Banir" / "Desbanir". |
| Busca de locais | Mostra também locais em análise e suspensos, com o status indicado. |

### 4.3 Sinal visual

- Selo dourado "MODO DEUS" no menu do avatar.
- Botões que só aparecem por causa do Modo Deus ganham contorno dourado.
- Ações perigosas (dissolver, banir, cancelar a menos de 24 h) pedem confirmação com o texto "Você está usando o Modo Deus".

Erros do banco seguem as mensagens de `core/errors.js`.

## 5. Card "Dono da Rua"

- `lib/overall.js` ganha `divisionFor(profile, { god })`. Para o master devolve `{ key: 'dono-da-rua', label: 'Dono da Rua' }`; para os outros, a escala atual de `divisionForLevel`.
- O Painel e o card do jogador usam `divisionFor`. Para saber se o dono do card é o master, a tela usa o papel do perfil exibido, não o de quem está vendo.
- Painel: a barra de XP mostra "MAX" no lugar de "NV 100 ▸".
- Visual exclusivo por classe CSS:
  - card holográfico dourado;
  - coroa no hexágono do nível;
  - rodapé "DONO DA RUA" no lugar de "Nv 99 · Lenda".
- Animações respeitam `prefers-reduced-motion`.

## 6. Entrega

1. Plano em `docs/superpowers/plans/2026-10-19-modo-deus/`, execução por subagentes com revisão por tarefa e revisão final, na branch `modo-deus`.
2. Ponto de parada: o usuário aplica `0010` e roda `010` no SQL Editor.
3. O push para a `main` é feito pelo usuário com `! git -C ... push origin <sha>:main`, sempre de um commit revisado. O commit 914e2ca (0008c) vai junto no primeiro push.
4. Checklist "Modo Deus" em `docs/checklist-manual.md`: cada poder testado com o master, e a confirmação de que uma conta comum continua barrada.

## 7. Critérios de pronto

- `npm test` passa.
- Testes SQL `010` passam em produção.
- Checklist "Modo Deus" completo em produção.
- Nenhuma regra muda para usuários comuns: os testes SQL de 001 a 008b continuam válidos.
