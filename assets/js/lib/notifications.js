// Texto e destino de cada aviso. Usado pelo sino e pela página de notificações.
import { teamHref, venueManageHref, venueHref } from './url.js';
import { formatDeadline } from './format.js';

const FALLBACK = { text: 'Você tem um novo aviso.', href: '/app/notificacoes.html', canRespond: false };

export function describeNotification(n) {
  const p = n?.payload ?? {};
  const team = p.team_name ?? 'time';
  const href = p.team_slug ? teamHref(p.team_slug) : '/app/times.html';
  const result = (text, extra = {}) => ({ text, href, canRespond: false, ...extra });

  switch (n?.type) {
    case 'team_inclusion':
      return result(`@${p.actor} incluiu você no ${team}. Você pode recusar até ${formatDeadline(p.refuse_until)}.`,
        { canRespond: true });
    case 'team_join_request':
      return result(`@${p.actor} pediu para entrar no ${team}.`, { href: `${href}#gestao` });
    case 'team_captaincy_received':
      return result(`Você agora é o capitão do ${team}.`);
    case 'team_player_transferred_out':
      return result(`@${p.player} foi incluído no ${p.new_team_name}. A vaga dele no ${team} fica guardada até ${formatDeadline(p.reserved_until)}.`,
        { href: `${href}#gestao` });
    case 'team_reservation_released':
      return result(`O ${team} liberou sua vaga. Se recusar a inclusão atual, você ficará sem time.`);
    case 'team_inclusion_refused':
      return result(`@${p.player} recusou entrar no ${team} e voltou ao time anterior, se tinha vaga guardada.`);
    case 'team_request_answered':
      return result(`Seu pedido para entrar no ${team} foi ${p.approved ? 'aceito' : 'recusado'}.`);
    case 'team_joined_by_invite':
      return result(`@${p.player} entrou no ${team} pelo link de convite.`);
    case 'team_removed':
      return result(`Você foi removido do ${team}.`, { href: '/app/times.html' });
    case 'team_vice_changed':
      return result(p.is_vice ? `Você agora é vice-capitão do ${team}.` : `Você deixou de ser vice-capitão do ${team}.`);
    case 'team_dissolved':
      return result(`O ${team} foi dissolvido.`, { href: '/app/times.html' });
    case 'venue_approved':
      return result(`Seu local ${p.venue_name} foi aprovado e já aparece na busca.`, { href: venueManageHref(p.venue_id) });
    case 'venue_rejected':
      return result(`Seu local ${p.venue_name} precisa de ajustes: ${p.note}`, { href: venueManageHref(p.venue_id) });
    case 'venue_suspended':
      return result(`Seu local ${p.venue_name} foi suspenso: ${p.note}`, { href: venueManageHref(p.venue_id) });
    case 'venue_operator_added':
      return result(`Você agora é operador do local ${p.venue_name}.`, { href: venueHref(p.venue_slug) });
    default:
      return { ...FALLBACK };
  }
}
