# Checklist manual (antes de cada deploy)

Rode no celular (ou DevTools a 375 px) e no desktop. Marque cada item.

## Público
- [ ] Landing abre sem rolagem horizontal; carta de exemplo vira ao tocar.
- [ ] Termos e privacidade abrem pelo rodapé.

## Cadastro e login
- [ ] Cadastro vazio mostra erro em cada campo.
- [ ] Cadastro válido mostra "Confira seu e-mail" e o e-mail chega.
- [ ] Login antes de confirmar avisa para confirmar o e-mail.
- [ ] Link de confirmação entra no app e leva ao onboarding.
- [ ] Entrar com Google funciona e pede aceite dos termos no onboarding.
- [ ] Senha errada mostra "E-mail ou senha incorretos."
- [ ] Recuperar senha envia e-mail; o link permite criar senha nova.
- [ ] Login e cadastro têm o link "Esqueci minha senha".
- [ ] O olho dos campos de senha mostra e esconde o texto.
- [ ] Perfil → Segurança troca a senha; o login seguinte funciona com a nova.

## Onboarding e perfil
- [ ] Username reservado ou repetido é recusado.
- [ ] Foto vertical grande vira quadrado e aparece na carta.
- [ ] Atributos acima do teto ficam vermelhos e não salvam.
- [ ] Concluir leva ao painel com toast de boas-vindas.
- [ ] Editar perfil atualiza a carta ao vivo e persiste após recarregar.
- [ ] Sem internet aparece a faixa vermelha e o formulário não perde dados.

## Acesso
- [ ] Página logada sem sessão vai para o login e volta depois.
- [ ] Conta sem onboarding é levada ao onboarding.
- [ ] Conta comum vê "Acesso negado" em /app/master.html.
- [ ] Perfil público não mostra e-mail nem data de nascimento.

## Master
- [ ] Master nomeia e remove moderador; ação aparece em "Últimas ações".
- [ ] Banir: conta banida vê "Conta suspensa"; reativar devolve o acesso.

## Times
- [ ] Criar time com escudo enviado; o time aparece na lista e os filtros de cidade, modalidade e busca funcionam.
- [ ] Sigla com número ou nome repetido mostram erro e não criam o time.
- [ ] Sem escudo enviado, o escudo gerado mostra a sigla legível nas cores do time.
- [ ] Pedido de entrada: o capitão vê o aviso no sino sem recarregar e recebe e-mail em até 15 minutos.
- [ ] Aprovar o pedido coloca o jogador no elenco; recusar avisa o jogador.
- [ ] Link de convite em /convite/{codigo} na Vercel: sem sessão vai ao login e volta; "Entrar no time" funciona.
- [ ] Convite revogado mostra "Este convite foi cancelado pelo time."
- [ ] Incluir por @username um jogador que tem time: ele entra na hora e o time antigo mostra a vaga guardada.
- [ ] O jogador incluído recebe e-mail; ao recusar, volta ao time antigo com o mesmo papel.
- [ ] Com a vaga liberada pelo capitão antigo, recusar deixa o jogador sem time (o aviso explica isso).
- [ ] Capitão não consegue sair sem passar a capitania; o novo capitão recebe e-mail.
- [ ] Terceiro vice é recusado; vice não vê "Passar capitania" nem "Dissolver time".
- [ ] Dissolver exige digitar o nome; o elenco recebe aviso e o time some da lista.
- [ ] Perfil → Notificações desligado: novos avisos importantes não geram e-mail.
- [ ] Painel mostra "Meu time"; a carta mostra o escudo do time.
- [ ] Master → "Últimas ações" mostra as ações de time com o nome do time.

## Polimento
- [ ] Cadastro: o medidor muda enquanto digita (Fraca, Média, Forte, Muito forte) e o checklist marca cada item.
- [ ] "Gerar senha forte" preenche os dois campos, mostra a senha e "Copiar" funciona; o cadastro aceita a senha gerada.
- [ ] O auxílio de senha aparece também em "Nova senha" (link de recuperação) e em Perfil → Segurança.
- [ ] Onboarding, passo "Sua foto": "Criar avatar" abre o editor; salvar libera "Continuar" e a carta mostra o avatar.
- [ ] Editor: a galeria tem 12 prontos; pele, cabelo, barba, camisa e detalhe mudam a prévia na hora; "Aleatório" não apaga o número.
- [ ] Perfil: reabrir o editor traz os ajustes salvos; depois de enviar uma foto, o editor começa na galeria.
- [ ] Com time, "Usar cores do meu time" pinta a camisa nas cores do time.
- [ ] O número da camisa aparece na carta, no perfil público e no elenco; 0 e 100 são recusados.
- [ ] Criar time: bolinhas de cor e combinações prontas trocam as cores e a prévia acompanha; "Outra cor" abre o seletor do sistema.
- [ ] O escudo gerado (M3) mostra a sigla legível em cores claras e escuras, com a faixa diagonal e as três estrelas.
- [ ] Editor de avatar, seletor de cores e auxílio de senha a 375 px sem rolagem horizontal.

## Locais
- [ ] "Cadastrar meu local" cria o rascunho e abre a gestão com o aviso de boas-vindas.
- [ ] CEP + "Buscar" preenche rua, bairro e cidade; CEP inexistente pede o endereço à mão.
- [ ] Pino no mapa por toque e por "Usar minha localização"; "Salvar dados" grava.
- [ ] Fotos: a fachada e até 8 no total; a nona não entra.
- [ ] Pix inválido para o tipo é recusado; o válido salva.
- [ ] Quadra com grade, pico e preços da lista; faixas sobrepostas são recusadas.
- [ ] Horário extra e bloqueio entram e saem.
- [ ] Operador por @username, até 3.
- [ ] O status lista o que falta; com tudo pronto, "Enviar para análise" mostra as duplicatas próximas antes de enviar.
- [ ] Mesmo CEP e número de um local em análise ou aprovado é recusado.
- [ ] Moderação: recusar exige motivo; o dono vê o aviso no sino e recebe e-mail em até 15 minutos.
- [ ] Aprovar: o local aparece na busca, no mapa e em /quadra/{slug} com os horários livres e o pico.
- [ ] Endereço e fachada ficam travados depois do envio.
- [ ] Suspender tira da busca; reativar devolve.
- [ ] Conta comum vê "Acesso negado" em /app/moderacao.html.
- [ ] Tudo a 375 px sem rolagem horizontal; console sem erro de CSP (mapa e ViaCEP carregam).

## Reservas
- [ ] Página da quadra, como capitão ou vice: aparece "Toque num horário para pedir a reserva"; como jogador comum, "Só o capitão ou um vice do time pede reserva"; sem time, "Entre num time para pedir reserva".
- [ ] Tocar num horário abre a folha "Pedir reserva" com local, horário, duração, valor (com "pico" quando for o caso) e "Quem paga"; "Pedir reserva" leva à página da reserva com o toast de pedido enviado.
- [ ] O horário pedido some da agenda livre para todos; pedir o mesmo horário com outro time mostra "Esse horário acabou de ser reservado".
- [ ] O dono e os operadores recebem o aviso no sino e o e-mail "Novo pedido de reserva" em até 15 minutos.
- [ ] Gestão do local → "Reservas": o pedido aparece no dia certo com "Aceitar" e "Recusar"; operador não tem esses botões (só vê pela página da reserva).
- [ ] Aceitar: o capitão e os vices recebem o aviso e o e-mail "Reserva aceita"; o status vira "Confirmada".
- [ ] Recusar com motivo: o time vê o motivo na página da reserva e no aviso.
- [ ] Recusar: o capitão e os vices recebem o e-mail "Reserva recusada", com o motivo quando houver.
- [ ] O dono não tem "Cancelar reserva" num pedido pendente (só "Aceitar" e "Recusar").
- [ ] Lista: elenco aparece com Capitão, Vice e Elenco; adicionar convidado por @username funciona; jogador do elenco é recusado; o 11º convidado é recusado; o convidado recebe o aviso e vê a reserva em "Minhas reservas".
- [ ] Time cancela uma reserva confirmada com mais de 24 h: o dono e os operadores recebem o aviso e o e-mail "Reserva cancelada". Com menos de 24 h, aparece "Faltam menos de 24 horas…" e não há botão.
- [ ] Capitão dissolve um time com reserva futura: a reserva vira "Cancelada pelo time" com motivo "time dissolvido", o horário volta a ficar livre e o dono e os operadores recebem o aviso e o e-mail.
- [ ] Pedido pendente pode ser retirado pelo time ("Retirar pedido").
- [ ] Dono cancela uma confirmada só com motivo; o time recebe o aviso e o e-mail.
- [ ] Um pedido sem resposta até o horário vira "Recusada" com motivo "sem resposta" e aviso ao time (em até 15 minutos depois do início).
- [ ] Painel: "Minhas reservas" mostra as próximas do time e as em que sou convidado; sem nenhuma, mostra o estado vazio.
- [ ] Hexágono, como capitão ou vice: a primeira ação é "Reservar quadra".
- [ ] Reativar um local suspenso avisa no sino ("foi reativado") e não manda o e-mail de aprovação.
- [ ] /app/reserva.html e o "Minhas reservas" do Painel a 375 px, sem rolagem horizontal.
- [ ] Tudo a 375 px sem rolagem horizontal; console sem erro de CSP.

## Lançamento 1
- [ ] SMTP: "Esqueci minha senha" com uma conta iCloud de teste; o e-mail chega em português, com a cara do VP, e o link abre a tela de nova senha.
- [ ] Cadastro novo recebe o e-mail "Confirme seu e-mail" em português.
- [ ] Ao entrar no app, o pop-up "Bem-vindo ao VP" abre com a data e a lista de novidades; Esc e clique fora não fecham.
- [ ] "Ciente" fecha o pop-up; só depois disso o sino mostra "Novidades da versão 2026.10.19: Bem-vindo ao VP"; tocar no aviso abre a página Novidades.
- [ ] Recarregar a página e entrar em outro aparelho com a mesma conta: o pop-up não volta.
- [ ] Menu do avatar: "Novidades", "Sobre o VP" e "Fale com o criador".
- [ ] `/sobre.html` sem login: textos completos, sua foto no bloco do criador, "Entrar" e "Criar minha carta" no topo; "Falar com o criador" leva ao login e volta para o contato.
- [ ] `/sobre.html` logado: "Voltar ao app" no topo.
- [ ] Rodapé da landing tem "Sobre o VP".
- [ ] Contato: mandar uma mensagem; toast "Mensagem enviada!"; o master recebe o aviso no sino e o e-mail "Contato no VP: ..." em até 15 minutos; "Responder" no Gmail vai para o e-mail de quem mandou.
- [ ] A 4ª mensagem no mesmo dia mostra "Você já mandou 3 mensagens hoje. Tente amanhã."
- [ ] Painel master → "Mensagens de contato" lista as mensagens com @username e data; o texto abre ao tocar.
- [ ] Busca de jogador: em Operadores (gestão do local), Convidados (página da reserva) e Incluir jogador (time), digitar 2 letras mostra sugestões com foto, apelido e @; setas e Enter escolhem; tocar escolhe; a correção do teclado não cobre o campo.
- [ ] Pino pelo endereço: no cadastro do local, ao preencher rua, número, bairro e cidade (ou o CEP), o pino vai sozinho para o endereço com a mensagem de status; endereço sem número exato cai na rua ou no bairro com o aviso "Confira o pino"; o pino continua arrastável.
- [ ] Tudo a 375 px sem rolagem horizontal; console sem erro de CSP.

## Modo Deus
Use a conta master e uma conta comum (sem papel). Toda ação marcada com contorno dourado só aparece por causa do Modo Deus.
- [ ] Menu do avatar do master mostra o selo "MODO DEUS"; o da conta comum não mostra.
- [ ] Painel do master: card dourado "DONO DA RUA", hexágono 99 dourado com coroa ("coroa no hexágono") e "MAX" na barra de XP. Painel da conta comum continua com a divisão normal.
- [ ] Página do master vista pela conta comum (`/jogador/<username>`): card "Dono da Rua"; Nível "Dono da Rua".
- [ ] Página da quadra de um local alheio: "Modo Deus: toque num horário e escolha o time"; horários a partir de 1 minuto no futuro; a folha tem o seletor de time; o pedido sai em nome do time escolhido.
- [ ] Página dessa reserva: "Aceitar" e "Recusar" com contorno dourado, também quando o pedido vem de um time em que o master é capitão ou vice; aceitar funciona; o capitão do time recebe o aviso; o master não recebe aviso no sino.
- [ ] Mesma reserva: adicionar e remover convidado funciona.
- [ ] Cancelar como dono pede motivo com o aviso de Modo Deus; o time recebe o aviso.
- [ ] Gestão de um local alheio (`/app/local.html?id=...` ou "Gerenciar (Modo Deus)" na moderação, que aparece em locais pendentes, aprovados e suspensos): aviso "VOCÊ NÃO É O DONO DESTE LOCAL"; editar preço salva; Pix aparece.
- [ ] Página de um time alheio: aba "Gestão" aparece; "Tornar vice", "Passar capitania" e "Remover" funcionam; um master que é vice também ganha os controles de capitão; em time alheio os painéis Convites, Pedidos e Vagas guardadas ficam ocultos; depois da transferência há um só capitão (o capitão atual passa a jogador).
- [ ] Dissolver um time alheio pede confirmação com o aviso de Modo Deus.
- [ ] Perfil de um jogador: "Editar apelido" e "Banir/Desbanir" aparecem só em outros jogadores e funcionam; "Banir" nunca aparece no perfil de outro master; desbanir devolve o acesso.
- [ ] O master não consegue banir a si mesmo (o botão não aparece na própria página).
- [ ] Conta comum: nenhum dos botões dourados aparece; abrir `/app/local.html?id=<local alheio>` mostra "Local não encontrado".
- [ ] Tudo a 375 px sem rolagem horizontal; console sem erro de CSP.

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
- [ ] Ao navegar entre as páginas, o topo e a nav ficam parados e o conteúdo desliza. (A carta "voando" entre Painel e Perfil fica para a entrega 2.)
- [ ] Painel: as missões marcam conforme foto, número, bio e bairro, time e app instalado; cada pendente leva à tela certa; com tudo feito, aparece "Carta completa ✦".
- [ ] Com "Reduzir movimento" ligado no sistema, nada anima (carta, arco, transições).
- [ ] Times, time, quadras, local, quadra, perfil, notificações, moderação e master continuam funcionando com o visual novo, sem nada ilegível ou cortado a 375 px.

## Produção
- [ ] /jogador/{username} abre o perfil na URL da Vercel.
- [ ] Console do navegador sem erros de CSP.
- [ ] /time/{slug} e /convite/{codigo} abrem na URL da Vercel.
- [ ] `npm test` passa; `supabase/tests/001` a `008`, mais `007b`, `008b`, `010` e `011`, retornam OK (rode `0008b` antes de `008b`); as migrações `0010` e `0011` estão aplicadas.
