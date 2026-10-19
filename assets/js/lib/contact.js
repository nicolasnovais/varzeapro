// Regras do contato com o criador. O banco aplica as mesmas em public.send_contact_message (0011).
export const CONTACT_LIMITS = { subject: 80, body: 1000, perDay: 3 };

export function validateContact({ subject = '', body = '' } = {}) {
  const errors = {};
  const s = subject.trim();
  const b = body.trim();
  if (!s) errors.subject = 'Escreva um assunto.';
  else if (s.length > CONTACT_LIMITS.subject) errors.subject = `O assunto vai até ${CONTACT_LIMITS.subject} caracteres.`;
  if (!b) errors.body = 'Escreva a mensagem.';
  else if (b.length > CONTACT_LIMITS.body) errors.body = `A mensagem vai até ${CONTACT_LIMITS.body} caracteres.`;
  return errors;
}
