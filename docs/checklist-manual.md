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
- [ ] `npm test` passa; `supabase/tests/001` a `007` retornam OK.
