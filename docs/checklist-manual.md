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

## Produção
- [ ] /jogador/{username} abre o perfil na URL da Vercel.
- [ ] Console do navegador sem erros de CSP.
- [ ] /time/{slug} e /convite/{codigo} abrem na URL da Vercel.
- [ ] `npm test` passa; `supabase/tests/001` a `005` retornam OK.
