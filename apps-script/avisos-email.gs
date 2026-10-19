/**
 * VarzeaPro · E-mails dos avisos importantes: time, moderação de locais e reservas.
 * Fica no mesmo projeto do resumo diário e usa as mesmas propriedades do script.
 * Instalação: docs/setup.md, seção 8.
 */

const APP_URL = 'https://varzeapro.vercel.app';

function chamarSupabase_(funcao, corpo) {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('SUPABASE_URL');
  const chave = props.getProperty('SUPABASE_SERVICE_KEY');
  if (!url || !chave) {
    throw new Error('Configure SUPABASE_URL e SUPABASE_SERVICE_KEY em Configurações do projeto > Propriedades do script.');
  }
  // Chaves novas (sb_secret_...) não são JWT e vão só no cabeçalho apikey.
  const headers = { apikey: chave };
  if (!chave.startsWith('sb_')) headers.Authorization = 'Bearer ' + chave;

  const resposta = UrlFetchApp.fetch(url + '/rest/v1/rpc/' + funcao, {
    method: 'post',
    contentType: 'application/json',
    headers: headers,
    payload: JSON.stringify(corpo),
    muteHttpExceptions: true,
  });
  const codigo = resposta.getResponseCode();
  if (codigo < 200 || codigo >= 300) {
    throw new Error('Supabase respondeu ' + codigo + ' em ' + funcao + ': ' + resposta.getContentText());
  }
  const texto = resposta.getContentText();
  return texto ? JSON.parse(texto) : null;
}

function prazo_(iso) {
  return Utilities.formatDate(new Date(iso), 'America/Sao_Paulo', "dd/MM 'às' HH'h'mm");
}

function horario_(p) {
  return prazo_(p.starts_at) + ' (' + (p.minutes === 60 ? '1 h' : p.minutes === 90 ? '1 h 30' : '2 h') + ')';
}

function mensagem_(aviso) {
  const p = aviso.payload || {};
  const time = p.team_name || 'seu time';
  const link = p.team_slug ? APP_URL + '/time/' + p.team_slug : APP_URL + '/app/notificacoes.html';
  switch (aviso.type) {
    case 'team_inclusion':
      return {
        assunto: 'Você foi incluído no ' + time,
        texto: '@' + p.actor + ' incluiu você no ' + time + '. Se não quiser ficar, recuse até ' + prazo_(p.refuse_until) + '.',
        link: link,
      };
    case 'team_join_request':
      return {
        assunto: 'Pedido para entrar no ' + time,
        texto: '@' + p.actor + ' pediu para entrar no ' + time + '. Aprove ou recuse na aba Gestão do time.',
        link: link + '#gestao',
      };
    case 'team_captaincy_received':
      return {
        assunto: 'Você é o novo capitão do ' + time,
        texto: 'A capitania do ' + time + ' foi transferida para você.',
        link: link,
      };
    case 'venue_approved':
      return {
        assunto: 'Seu local ' + p.venue_name + ' foi aprovado',
        texto: 'O ' + p.venue_name + ' passou pela moderação e já aparece na busca de quadras.',
        link: APP_URL + '/app/local.html?id=' + p.venue_id,
      };
    case 'venue_rejected':
      return {
        assunto: 'Seu local ' + p.venue_name + ' precisa de ajustes',
        texto: 'A moderação pediu ajustes no ' + p.venue_name + ': ' + p.note + '. Corrija e envie de novo.',
        link: APP_URL + '/app/local.html?id=' + p.venue_id,
      };
    case 'reservation_requested':
      return {
        assunto: 'Novo pedido de reserva: ' + p.court_name + ', ' + prazo_(p.starts_at),
        texto: '@' + p.actor + ' (' + time + ') pediu o ' + p.court_name + ' do ' + p.venue_name + ' em ' + horario_(p)
          + '. Aceite ou recuse no app. Sem resposta até o início, o pedido expira.',
        link: APP_URL + '/app/reserva.html?id=' + p.reservation_id,
      };
    case 'reservation_accepted':
      return {
        assunto: 'Reserva aceita: ' + p.venue_name + ', ' + prazo_(p.starts_at),
        texto: 'O ' + p.venue_name + ' confirmou a reserva do ' + time + ' no ' + p.court_name + ' em ' + horario_(p)
          + '. Monte a lista e chame os convidados pelo app.',
        link: APP_URL + '/app/reserva.html?id=' + p.reservation_id,
      };
    case 'reservation_rejected':
      return {
        assunto: 'Reserva recusada: ' + p.venue_name + ', ' + prazo_(p.starts_at),
        texto: 'O ' + p.venue_name + ' recusou a reserva do ' + time + ' em ' + horario_(p)
          + (p.reason ? ': ' + p.reason + '.' : '.') + ' Escolha outro horário no app.',
        link: APP_URL + '/app/reserva.html?id=' + p.reservation_id,
      };
    case 'reservation_cancelled':
      return {
        assunto: 'Reserva cancelada: ' + p.court_name + ', ' + prazo_(p.starts_at),
        texto: p.by === 'owner'
          ? 'O ' + p.venue_name + ' cancelou a reserva do ' + time + ' em ' + horario_(p) + ': ' + p.reason + '.'
          : 'O ' + time + ' cancelou a reserva do ' + p.court_name + ' em ' + horario_(p) + '. O horário voltou a ficar livre.',
        link: APP_URL + '/app/reserva.html?id=' + p.reservation_id,
      };
    case 'contact_message':
      return {
        assunto: 'Contato no VP: ' + p.subject,
        texto: '@' + p.username + ' (' + p.nickname + ') mandou uma mensagem:\n\n' + p.body,
        link: APP_URL + '/app/master.html#contato',
        replyTo: p.reply_to,
      };
    default:
      return null;
  }
}

function enviarAvisos() {
  const avisos = chamarSupabase_('pending_email_notifications', { p_limit: 50 }) || [];
  const enviados = [];
  const pulados = [];
  try {
    for (const aviso of avisos) {
      if (MailApp.getRemainingDailyQuota() < 1) break; // o resto sai no próximo ciclo
      const msg = mensagem_(aviso);
      if (!msg || !aviso.email) {
        pulados.push(aviso.id);
        continue;
      }
      MailApp.sendEmail({
        to: aviso.email,
        subject: '[VarzeaPro] ' + msg.assunto,
        name: 'VarzeaPro',
        replyTo: msg.replyTo || undefined,
        body: [
          'Fala, ' + (aviso.nickname || 'craque') + '!',
          '',
          msg.texto,
          '',
          'Abra no app: ' + msg.link,
          '',
          'Para não receber estes e-mails, desligue em Perfil > Notificações.',
        ].join('\n'),
      });
      enviados.push(aviso.id);
    }
  } finally {
    // Marca o que já saiu mesmo se um envio falhar no meio, para não repetir e-mail.
    if (enviados.length) chamarSupabase_('mark_notifications_emailed', { p_ids: enviados, p_status: 'sent' });
    if (pulados.length) chamarSupabase_('mark_notifications_emailed', { p_ids: pulados, p_status: 'skipped' });
  }
}

/** Rode uma vez para agendar o envio a cada 15 minutos. */
function instalarGatilhoAvisos() {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'enviarAvisos'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('enviarAvisos').timeBased().everyMinutes(15).create();
}
