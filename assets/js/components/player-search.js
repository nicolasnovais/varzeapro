// Combobox acessível: sugere jogadores enquanto a pessoa digita um @username.
import { h } from './dom.js';
import { searchPlayers } from '../core/api.js';
import { normalizeQuery, shouldSearch, SEARCH_DEBOUNCE_MS } from '../lib/player-search.js';

const PLACEHOLDER = '/assets/img/avatar-placeholder.svg';
let counter = 0;

// `prefix` é o texto posto antes do username ao escolher ('@' por padrão; '' quando a tela já mostra o @).
export function attachPlayerSearch(input, { onPick, prefix = '@' } = {}) {
  counter += 1;
  const listId = `player-search-${counter}`;
  // mousedown na lista (itens e barra de rolagem) não tira o foco do input
  const list = h('ul', { class: 'player-search__list', id: listId, role: 'listbox', 'aria-label': 'Jogadores encontrados', hidden: true, onmousedown: (event) => event.preventDefault() });
  const wrap = h('span', { class: 'player-search' });
  input.replaceWith(wrap);
  wrap.append(input, list);

  input.setAttribute('autocomplete', 'off');
  input.setAttribute('autocapitalize', 'none');
  input.setAttribute('autocorrect', 'off');
  input.setAttribute('spellcheck', 'false');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', listId);
  input.setAttribute('aria-expanded', 'false');

  let players = [];
  let active = -1;
  let seq = 0;
  let timer = null;

  function setActive(index) {
    active = index;
    list.querySelectorAll('[role=option]').forEach((li, i) => {
      if (i === index) li.setAttribute('aria-selected', 'true');
      else li.removeAttribute('aria-selected');
    });
    if (index >= 0 && players[index]) {
      input.setAttribute('aria-activedescendant', `${listId}-${index}`);
      list.children[index]?.scrollIntoView?.({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }

  function close() {
    seq += 1;
    clearTimeout(timer);
    players = [];
    list.hidden = true;
    list.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    setActive(-1);
  }

  function pick(player) {
    input.value = `${prefix}${player.username}`;
    close();
    onPick?.(player);
  }

  function open(results) {
    players = results;
    list.replaceChildren(...(results.length
      ? results.map((p, i) => h('li', {
        class: 'player-search__item', id: `${listId}-${i}`, role: 'option',
        onclick: () => pick(p),
      },
      h('img', { src: p.avatar_url || PLACEHOLDER, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy' }),
      h('div', {}, h('strong', {}, p.nickname ?? p.username), h('small', {}, `@${p.username}`))))
      : [h('li', { class: 'player-search__item player-search__empty', role: 'option', 'aria-disabled': 'true' }, 'Nenhum jogador encontrado')]));
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    setActive(-1);
  }

  function onInput() {
    clearTimeout(timer);
    if (!shouldSearch(input.value)) { close(); return; }
    const mine = ++seq;
    timer = setTimeout(async () => {
      try {
        const results = await searchPlayers(normalizeQuery(input.value));
        if (mine === seq) open(results ?? []);
      } catch (err) {
        console.error('[VarzeaPro:player-search]', err);
        if (mine === seq) close();
      }
    }, SEARCH_DEBOUNCE_MS);
  }

  function onKeydown(event) {
    const isOpen = !list.hidden;
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      close();
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && isOpen && players.length) {
      event.preventDefault();
      const last = players.length - 1;
      if (event.key === 'ArrowDown') setActive(active >= last ? 0 : active + 1);
      else setActive(active <= 0 ? last : active - 1);
    } else if (event.key === 'Enter' && isOpen && active >= 0 && players[active]) {
      event.preventDefault();
      pick(players[active]);
    }
  }

  function onOutside(event) {
    if (!input.isConnected) { api.destroy(); return; }
    if (!wrap.contains(event.target)) close();
  }

  function onFocusout(event) {
    if (!event.relatedTarget || !wrap.contains(event.relatedTarget)) close();
  }

  input.addEventListener('input', onInput);
  input.addEventListener('keydown', onKeydown);
  document.addEventListener('click', onOutside);
  wrap.addEventListener('focusout', onFocusout);

  const api = {
    destroy() {
      close();
      input.removeEventListener('input', onInput);
      input.removeEventListener('keydown', onKeydown);
      document.removeEventListener('click', onOutside);
      wrap.removeEventListener('focusout', onFocusout);
    },
  };
  return api;
}
