// Traduz erros do Supabase e do app para mensagens curtas em português.

export const MESSAGES = {
  GENERIC: 'Algo deu errado. Tente de novo.',
  OFFLINE: 'Sem conexão. Verifique sua internet e tente de novo.',
  RATE_LIMIT: 'Muitas tentativas. Aguarde um minuto e tente de novo.',
  USERNAME_TAKEN: 'Esse nome de usuário já está em uso.',
  DUPLICATE: 'Esse registro já existe.',
  VP_ATTR_CAP: 'Seus atributos passaram do limite: soma máxima 360 e overall máximo 65.',
  VP_INVALID_PROFILE: 'Confira o apelido (2 a 20 letras) e a posição.',
  VP_PROTECTED_FIELD: 'Você não pode alterar esse campo.',
  VP_FORBIDDEN: 'Você não tem permissão para essa ação.',
  VP_ONBOARDING_INCOMPLETE: 'Complete todos os campos obrigatórios e envie sua foto antes de continuar.',
  VP_INVALID_BIRTH_DATE: 'A data de nascimento não pode estar no futuro.',
  VP_INVALID_ROLE: 'Papel inválido.',
  VP_NOT_FOUND: 'Usuário não encontrado.',
  VP_IMAGE_UNREADABLE: 'Não foi possível ler essa imagem. Tente uma foto JPG ou PNG.',
  VP_IMAGE_TOO_BIG: 'A foto ficou grande demais mesmo após reduzir. Tente outra imagem.',
  VP_NOT_CONFIGURED: 'O app ainda não foi configurado. Avise o administrador.',
  CONFLICT: 'Alguém mexeu nesse elenco ao mesmo tempo. Atualize a página e tente de novo.',
  VP_INVALID_TEAM: 'Confira os dados do time.',
  VP_TEAM_NAME_TAKEN: 'Já existe um time com esse nome.',
  VP_TEAM_FULL: 'O elenco está cheio (máximo de 30 no campo, 20 no society e 15 no futsal).',
  VP_ALREADY_CAPTAIN: 'Você é capitão de outro time. Transfira a capitania ou dissolva o time antes.',
  VP_TARGET_IS_CAPTAIN: 'Esse jogador é capitão de outro time e não pode ser incluído.',
  VP_ALREADY_MEMBER: 'Esse jogador já está no time.',
  VP_INCLUSION_PENDING: 'Esse jogador tem uma inclusão em outro time ainda em aberto. Tente depois do prazo.',
  VP_PLAYER_NOT_FOUND: 'Nenhum jogador com esse @username.',
  VP_NOT_TEAM_STAFF: 'Só o capitão ou um vice pode fazer isso.',
  VP_NOT_CAPTAIN: 'Só o capitão pode fazer isso.',
  VP_NOT_MEMBER: 'Esse jogador não está no time.',
  VP_CAPTAIN_CANNOT_LEAVE: 'Transfira a capitania ou dissolva o time antes de sair.',
  VP_VICE_LIMIT: 'O time já tem 2 vices.',
  VP_REQUEST_PENDING: 'Você já tem um pedido pendente para esse time.',
  VP_REQUEST_CLOSED: 'Esse pedido já foi respondido ou cancelado.',
  VP_REFUSE_WINDOW_CLOSED: 'O prazo para recusar já passou.',
  VP_INVITE_EXPIRED: 'Este convite expirou.',
  VP_INVITE_REVOKED: 'Este convite foi cancelado pelo time.',
  VP_INVITE_NOT_FOUND: 'Convite não encontrado.',
  VP_TEAM_DISSOLVED: 'Este time não existe mais.',
  VP_SHIRT_NUMBER: 'O número da camisa vai de 1 a 99.',
  VP_AVATAR_CONFIG: 'Não deu para salvar o avatar. Tente de novo.',
  VP_AVATAR_RENDER: 'Não deu para gerar o avatar. Envie uma foto.',
  VP_INVALID_VENUE: 'Confira os dados do local.',
  VP_VENUE_NOT_FOUND: 'Local ou quadra não encontrado.',
  VP_NOT_VENUE_OWNER: 'Só o dono do local pode fazer isso.',
  VP_VENUE_LOCKED: 'O endereço e a foto da fachada não mudam depois do envio. Fale com a moderação.',
  VP_VENUE_STATE: 'Esse local não permite essa ação agora.',
  VP_VENUE_INCOMPLETE: 'Complete o endereço, o pino, as fotos (com a fachada), o telefone, o Pix e ao menos uma quadra com horário e preço.',
  VP_VENUE_DUPLICATE: 'Esse local já está no app. Fale com a moderação se ele for seu.',
  VP_PHOTO_LIMIT: 'O local pode ter até 8 fotos.',
  VP_PIX_INVALID: 'Chave Pix inválida para o tipo escolhido.',
  VP_NOTE_REQUIRED: 'Escreva o motivo.',
  VP_OPERATOR_LIMIT: 'O local já tem 3 operadores.',
  VP_OPERATOR_INVALID: 'Esse jogador já gerencia o local.',
  VP_HOURS_INVALID: 'Confira os horários: de 30 em 30 minutos, o fim depois do início e sem faixas sobrepostas.',
  VP_PRICE_INVALID: 'Escolha um valor da lista (R$ 5 a R$ 50 por jogador) para cada duração.',
  VP_VENUE_NOT_APPROVED: 'Esse local não está recebendo reservas agora.',
  VP_SLOT_OUTSIDE_HOURS: 'A quadra não abre nesse horário.',
  VP_SLOT_UNAVAILABLE: 'Esse horário acabou de ser reservado. Escolha outro.',
  VP_RELEASE_NOT_FOUND: 'Essa versão de novidades não existe mais. Recarregue a página.',
  VP_INVALID_CONTACT: 'Confira o assunto (até 80 caracteres) e a mensagem (até 1000).',
  VP_CONTACT_LIMIT: 'Você já mandou 3 mensagens hoje. Tente amanhã.',
  VP_SLOT_TOO_SOON: 'Peça com pelo menos 1 hora de antecedência e até 60 dias à frente.',
  VP_RESERVATION_CLOSED: 'Essa reserva já foi respondida, cancelada ou encerrada.',
  VP_CANCEL_TOO_LATE: 'Faltam menos de 24 horas. Para cancelar, fale com o dono da quadra.',
  VP_GUEST_LIMIT: 'A reserva já tem 10 convidados.',
  VP_GUEST_IN_TEAM: 'Esse jogador já está no elenco.',
  VP_DURATION_UNAVAILABLE: 'Essa quadra não oferece essa duração.',
  VP_INVALID_RESERVATION: 'Confira os dados da reserva.',
  VP_RESERVATION_NOT_FOUND: 'Reserva não encontrada.',
  VP_GUEST_ALREADY: 'Esse jogador já está na lista.',
  VP_GUEST_NOT_FOUND: 'Esse jogador não está na lista.',
};

const AUTH_PATTERNS = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada e o spam.'],
  [/user already registered/i, 'Já existe uma conta com esse e-mail. Tente entrar ou recuperar a senha.'],
  [/password should be at least/i, 'A senha precisa ter pelo menos 8 caracteres.'],
  [/new password should be different/i, 'A nova senha precisa ser diferente da atual.'],
  [/unable to validate email address/i, 'Informe um e-mail válido.'],
  [/(token|link).*(expired|invalid)|(expired|invalid).*(token|link)/i, 'Esse link expirou ou já foi usado. Peça um novo.'],
];

export function translateError(err) {
  if (!err) return MESSAGES.GENERIC;
  const message = String(err.message ?? err);

  const vp = message.match(/VP_[A-Z_]+/);
  if (vp && MESSAGES[vp[0]]) return MESSAGES[vp[0]];

  if (err.code === '23505') {
    if (message.includes('username')) return MESSAGES.USERNAME_TAKEN;
    if (message.includes('teams_name_active')) return MESSAGES.VP_TEAM_NAME_TAKEN;
    if (message.includes('requests_one_pending')) return MESSAGES.VP_REQUEST_PENDING;
    if (message.includes('team_members_')) return MESSAGES.CONFLICT;
    if (message.includes('venues_address_active')) return MESSAGES.VP_VENUE_DUPLICATE;
    return MESSAGES.DUPLICATE;
  }
  if (err.code === '23P01') return MESSAGES.VP_SLOT_UNAVAILABLE;
  if (err.code === '42501' || /row-level security|permission denied/i.test(message)) return MESSAGES.VP_FORBIDDEN;
  if (err.status === 429 || /rate limit/i.test(message)) return MESSAGES.RATE_LIMIT;

  for (const [pattern, text] of AUTH_PATTERNS) if (pattern.test(message)) return text;

  if ((err.name === 'TypeError' && /fetch/i.test(message)) || /network/i.test(message)) return MESSAGES.OFFLINE;
  return MESSAGES.GENERIC;
}
