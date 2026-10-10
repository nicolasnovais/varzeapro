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

## Produção
- [ ] /jogador/{username} abre o perfil na URL da Vercel.
- [ ] Console do navegador sem erros de CSP.
- [ ] `npm test` passa; `supabase/tests/001` e `002` retornam OK.
