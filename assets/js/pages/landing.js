import { boot } from '../components/boot.js';
import { renderPlayerCard } from '../components/player-card.js';

boot();

document.querySelector('#demo-card').append(renderPlayerCard({
  username: 'craque_gru', nickname: 'Craque', full_name: 'Jogador Exemplo', position: 'ATA', foot: 'D',
  height_cm: 178, neighborhood: 'Vila Galvão', bio: 'Camisa 9 do bairro.',
  attr_pac: 72, attr_sho: 70, attr_pas: 55, attr_dri: 66, attr_def: 30, attr_phy: 60, level: 42, avatar_url: null,
}, { size: 'lg' }));

// O Supabase é carregado depois da carta, para a landing funcionar mesmo sem configuração.
try {
  const { getSession } = await import('../core/auth.js');
  if (await getSession()) {
    document.querySelectorAll('[data-cta]').forEach((a) => {
      a.textContent = 'Ir para o painel';
      a.href = '/app/painel.html';
    });
    document.querySelector('[data-cta-login]')?.remove();
  }
} catch (err) {
  console.warn('[VarzeaPro:landing] sessão indisponível', err);
}
