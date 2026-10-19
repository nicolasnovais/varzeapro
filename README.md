# VarzeaPro

Plataforma gamificada para futebol amador regional (várzea). Lançamento em Guarulhos/SP.

Produção: https://varzeapro.vercel.app (PWA: dá para instalar no celular).

## O que já funciona

- **Conta e perfil:** cadastro, onboarding, carta de jogador estilo FC (overall, atributos, divisão), avatar gerado ou foto, número da camisa.
- **Times:** criar time, escudo gerado, capitão e vices, convites por link, pedidos de entrada, inclusão com prazo de recusa, dissolução.
- **Quadras:** cadastro de locais com CEP, mapa e foto da fachada, aprovação pela moderação, grade semanal, horários extras, bloqueios e preços (normal e pico).
- **Reservas:** o capitão ou vice pede um horário livre, o dono aceita ou recusa, lista com elenco e até 10 convidados, cancelamento até 24 h antes, pedidos sem resposta expiram sozinhos.
- **Avisos:** sino no app e e-mail (Google Apps Script) para os avisos importantes.
- **Visual Neon Cage HUD:** painel com missões, navegação com trilho lateral no desktop e ações rápidas no hexágono.
- **Modo Deus:** a conta master tem acesso total (reservas, locais, times e jogadores), com carta exclusiva "Dono da Rua". Toda ação que só passou pelo Modo Deus fica registrada na auditoria. Os demais usuários seguem as regras normais.
- **Sobre o VP e contato:** página pública com a proposta e o criador, contato direto por e-mail e novidades a cada versão.
- **Busca e mapa:** busca de jogador enquanto digita (operadores, convidados e inclusão em time) e pino do mapa que vai sozinho para o endereço do local.

## Documentação

- Configuração de contas e deploy: `docs/setup.md`
- Checklist de testes manuais em produção: `docs/checklist-manual.md`
- Especificações e planos de cada fase: `docs/superpowers/specs/` e `docs/superpowers/plans/`

## Rodar localmente

    npm run dev      # http://localhost:3000
    npm test         # testes das funções JS

Testes do banco: rode as migrações de `supabase/migrations/` e depois os arquivos de `supabase/tests/` no SQL Editor do Supabase, na ordem numérica.

## Atualizações

- **2026-10-19:** Lançamento 1: Sobre o VP, contato com o criador e novidades (migração `0011`). Modo Deus para a conta master (migração `0010`) e carta "Dono da Rua". Reservas de quadra (Fase 3B, migrações `0008` e `0008b`).
- **2026-10-18:** Fundação Neon (visual novo, PWA) e locais e quadras (Fase 3A).
- **2026-10-12:** Times (Fase 2) e polimento (avatar, número da camisa, escudo).
- **2026-10-10:** Fundação (Fase 1): contas, perfil e carta.
