// Traduz erros do Supabase e do app para mensagens curtas em português.

export const MESSAGES = {
  GENERIC: 'Algo deu errado. Tente de novo.',
  OFFLINE: 'Sem conexão. Verifique sua internet e tente de novo.',
  RATE_LIMIT: 'Muitas tentativas. Aguarde um minuto e tente de novo.',
  USERNAME_TAKEN: 'Esse nome de usuário já está em uso.',
  DUPLICATE: 'Esse registro já existe.',
  VP_ATTR_CAP: 'Seus atributos passaram do limite: soma máxima 360 e overall máximo 65.',
  VP_PROTECTED_FIELD: 'Você não pode alterar esse campo.',
  VP_FORBIDDEN: 'Você não tem permissão para essa ação.',
  VP_ONBOARDING_INCOMPLETE: 'Complete todos os campos obrigatórios e envie sua foto antes de continuar.',
  VP_INVALID_BIRTH_DATE: 'A data de nascimento não pode estar no futuro.',
  VP_INVALID_ROLE: 'Papel inválido.',
  VP_NOT_FOUND: 'Usuário não encontrado.',
  VP_IMAGE_UNREADABLE: 'Não foi possível ler essa imagem. Tente uma foto JPG ou PNG.',
  VP_IMAGE_TOO_BIG: 'A foto ficou grande demais mesmo após reduzir. Tente outra imagem.',
  VP_NOT_CONFIGURED: 'O app ainda não foi configurado. Avise o administrador.',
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

  if (err.code === '23505') return message.includes('username') ? MESSAGES.USERNAME_TAKEN : MESSAGES.DUPLICATE;
  if (err.code === '42501' || /row-level security|permission denied/i.test(message)) return MESSAGES.VP_FORBIDDEN;
  if (err.status === 429 || /rate limit/i.test(message)) return MESSAGES.RATE_LIMIT;

  for (const [pattern, text] of AUTH_PATTERNS) if (pattern.test(message)) return text;

  if ((err.name === 'TypeError' && /fetch/i.test(message)) || /network/i.test(message)) return MESSAGES.OFFLINE;
  return MESSAGES.GENERIC;
}
