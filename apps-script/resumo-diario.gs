/**
 * VarzeaPro · Resumo diário para o Gmail master.
 * Instalação: docs/setup.md, seção 7.
 */

const DESTINATARIO = 'varzeapro.master@gmail.com';

function enviarResumoDiario() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('SUPABASE_URL');
  const chave = props.getProperty('SUPABASE_SERVICE_KEY');
  if (!url || !chave) {
    throw new Error('Configure SUPABASE_URL e SUPABASE_SERVICE_KEY em Configurações do projeto > Propriedades do script.');
  }

  const desde = new Date(Date.now() - 24 * 60 * 60 * 1000);
  // Chaves novas (sb_secret_...) não são JWT e vão só no cabeçalho apikey.
  const headers = { apikey: chave };
  if (!chave.startsWith('sb_')) headers.Authorization = 'Bearer ' + chave;

  const resposta = UrlFetchApp.fetch(url + '/rest/v1/rpc/daily_summary', {
    method: 'post',
    contentType: 'application/json',
    headers: headers,
    payload: JSON.stringify({ p_since: desde.toISOString() }),
    muteHttpExceptions: true,
  });

  if (resposta.getResponseCode() !== 200) {
    MailApp.sendEmail(DESTINATARIO, '[VarzeaPro] Falha no resumo diário',
      'O Supabase respondeu ' + resposta.getResponseCode() + ':\n\n' + resposta.getContentText());
    return;
  }

  const resumo = JSON.parse(resposta.getContentText());
  const data = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy');
  const corpo = [
    'Resumo das últimas 24 horas',
    '',
    'Novos cadastros: ' + resumo.new_users,
    'Perfis completos: ' + resumo.completed_profiles,
    'Banimentos: ' + resumo.banned,
    '',
    'Total de usuários: ' + resumo.total_users,
  ].join('\n');

  MailApp.sendEmail(DESTINATARIO, '[VarzeaPro] Resumo de ' + data, corpo);
}

/** Rode uma vez para agendar o envio diário às 8h. */
function instalarGatilho() {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'enviarResumoDiario'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('enviarResumoDiario').timeBased().everyDays(1).atHour(8).create();
}
