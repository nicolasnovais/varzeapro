import { isGod } from '../lib/god.js';
import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import {
  getMyRoles, getRegions, getVenueById, getVenuePrivate, updateVenue, setVenuePix, submitVenue, venuesNear,
  addVenueOperator, removeVenueOperator,
} from '../core/api.js';
import { attachPlayerSearch } from '../components/player-search.js';
import { mountAppShell } from '../components/app-shell.js';
import { createPinPicker, createVenuesMap } from '../components/venue-map.js';
import { createVenuePhotos } from '../components/venue-photos.js';
import { confirmDialog } from '../components/modal.js';
import { createVenueCourts } from '../components/venue-courts.js';
import { createVenueReservations } from '../components/venue-reservations.js';
import { showToast, notifyError } from '../components/toast.js';
import { translateError } from '../core/errors.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { lookupCep } from '../lib/viacep.js';
import { geocodeAddress, GEOCODE_DEBOUNCE_MS } from '../lib/geocode.js';
import {
  normalizeCep, formatCep, normalizePhone, formatPhone, normalizePixKey, PIX_KEY_TYPES, VENUE_STATUS_LABELS,
  venueMissing, googleMapsUrl,
} from '../lib/venue.js';
import { venueHref } from '../lib/url.js';

boot();
const shell = mountAppShell();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions] = await Promise.all([getMyRoles(), getRegions()]);
shell.setUser({ profile, roles });
const god = isGod(roles, profile);

const root = document.querySelector('#content');
const venueId = Number(new URLSearchParams(window.location.search).get('id')) || null;
const LOCKED = ['pending', 'approved', 'suspended'];
let venue = null;
let pix = null;
let pinHandle = null;
let renderToken = 0;

const errorSlot = (name) => h('small', { class: 'field-error', 'data-error-for': name });
function textField(name, label, value, attrs = {}) {
  const id = `f-${name}`;
  return h('div', { class: 'field' },
    h('label', { for: id }, label),
    h('input', { id, name, value: value ?? '', ...attrs }),
    errorSlot(name));
}

function courtSummary() {
  return (venue.courts ?? []).map((c) => ({ active: c.active, hours: c.hours?.length ?? 0, prices: c.prices?.length ?? 0 }));
}

function statusPanel() {
  const locked = LOCKED.includes(venue.status);
  const missing = venueMissing({ venue: { ...venue, ...pix }, photos: venue.photos ?? [], courts: courtSummary() });
  const canSubmit = ['draft', 'rejected'].includes(venue.status);
  return h('section', { class: 'panel stack venue-status' },
    h('div', { class: 'venue-status__head' },
      h('h1', {}, venue.name),
      h('span', { class: `badge badge--${venue.status}` }, VENUE_STATUS_LABELS[venue.status] ?? venue.status)),
    venue.review_note && ['rejected', 'suspended'].includes(venue.status)
      ? h('p', { class: 'venue-status__note' }, `Moderação: ${venue.review_note}`) : null,
    venue.status === 'pending' ? h('p', { class: 'muted' }, 'Em análise pela moderação. Você recebe um aviso com o resultado.') : null,
    venue.status === 'approved' ? h('a', { class: 'btn btn--secondary', href: venueHref(venue.slug) }, 'Ver página pública') : null,
    canSubmit && missing.length
      ? h('div', {}, h('p', {}, 'Para enviar à moderação, falta:'), h('ul', { class: 'missing-list' }, missing.map((m) => h('li', {}, m))))
      : null,
    canSubmit
      ? h('button', { class: 'btn btn--primary btn--block', type: 'button', disabled: missing.length > 0, onclick: submit }, 'Enviar para análise')
      : null,
    locked ? h('p', { class: 'field-hint' }, 'Endereço, pino e foto da fachada ficam travados depois do envio.') : null);
}

async function submit(event) {
  const button = event?.currentTarget;
  if (button) button.disabled = true;
  try {
    const near = await venuesNear(venue.lat, venue.lng, venue.id);
    if (near.length) {
      const list = near.map((n) => `${n.name} (${[n.street, n.number].filter(Boolean).join(', ')}, ~${n.meters} m)`).join('; ');
      const ok = await confirmDialog({
        title: 'Já existe local perto daqui',
        message: `Encontramos: ${list}. Se for o mesmo lugar, não envie e fale com a moderação.`,
        confirmLabel: 'Enviar mesmo assim',
      });
      if (!ok) return;
    }
    await submitVenue(venue.id);
    showToast('Local enviado para análise.', 'success');
    await reload();
  } catch (err) {
    showToast(translateError(err), 'error');
  } finally {
    if (button?.isConnected) button.disabled = false;
  }
}

function addressSection() {
  const token = renderToken;
  const locked = LOCKED.includes(venue.status);
  let point = venue.lat != null ? { lat: venue.lat, lng: venue.lng } : null;
  const pinStatus = h('small', { class: 'field-hint', 'aria-live': 'polite' },
    point ? 'Pino marcado.' : 'Toque no mapa para marcar a entrada do local.');
  const mapBox = h('div', { class: 'venue-map' });
  const cepStatus = h('small', { class: 'field-hint', 'aria-live': 'polite' });
  const dis = locked ? { disabled: true } : {};

  const form = h('form', { class: 'panel stack', novalidate: true },
    h('h2', {}, '1. Endereço e pino'),
    textField('name', 'Nome do local', venue.name, { required: true, maxlength: '60' }),
    h('div', { class: 'field' },
      h('label', { for: 'f-region' }, 'Cidade'),
      h('select', { id: 'f-region', name: 'region_id', ...dis },
        regions.map((r) => h('option', { value: r.id, selected: r.id === venue.region_id }, `${r.name}/${r.state}`))),
      errorSlot('region_id')),
    h('div', { class: 'field cep-field' },
      h('label', { for: 'f-cep' }, 'CEP'),
      h('div', { class: 'cep-field__row' },
        h('input', { id: 'f-cep', name: 'cep', value: formatCep(venue.cep), inputmode: 'numeric', maxlength: '9', ...dis }),
        locked ? null : h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: fillFromCep }, 'Buscar')),
      cepStatus, errorSlot('cep')),
    textField('street', 'Rua', venue.street, { maxlength: '120', ...dis }),
    textField('number', 'Número', venue.number, { maxlength: '10', ...dis }),
    textField('complement', 'Complemento', venue.complement, { maxlength: '60' }),
    textField('neighborhood', 'Bairro', venue.neighborhood, { maxlength: '60', ...dis }),
    textField('city', 'Cidade (endereço)', venue.city, { maxlength: '60', ...dis }),
    textField('state', 'UF', venue.state, { maxlength: '2', ...dis }),
    h('div', { class: 'field' },
      h('span', { class: 'field-label' }, 'Pino no mapa'),
      mapBox,
      locked ? h('a', { href: googleMapsUrl(venue.lat, venue.lng), target: '_blank', rel: 'noopener' }, 'Abrir no Google Maps')
        : h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: useMyLocation }, 'Usar minha localização'),
      pinStatus, errorSlot('pin')),
    textField('phone', 'Telefone ou WhatsApp do local', formatPhone(venue.phone), { inputmode: 'tel', maxlength: '20' }),
    h('div', { class: 'field' },
      h('label', { for: 'f-description' }, 'Descrição'),
      h('textarea', { id: 'f-description', name: 'description', maxlength: '500', rows: '3' }, venue.description ?? ''),
      errorSlot('description')),
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Salvar dados'));

  async function fillFromCep() {
    const cep = normalizeCep(form.elements.namedItem('cep').value);
    if (!cep) {
      cepStatus.textContent = 'Digite os 8 números do CEP.';
      return;
    }
    cepStatus.textContent = 'Buscando...';
    const found = await lookupCep(cep);
    if (!found) {
      cepStatus.textContent = 'Não achamos esse CEP. Preencha o endereço à mão.';
      return;
    }
    for (const key of ['street', 'neighborhood', 'city', 'state']) {
      if (found[key]) form.elements.namedItem(key).value = found[key];
    }
    cepStatus.textContent = 'Endereço preenchido. Confira e informe o número.';
    scheduleGeocode();
  }

  let geocodeTimer = null;
  let geocodeSeq = 0;
  // Qualquer edição, pino manual ou nova renderização invalida a busca em andamento.
  const stale = (seq) => seq !== geocodeSeq || token !== renderToken || !form.isConnected;
  function scheduleGeocode() {
    if (locked) return;
    geocodeSeq += 1;
    clearTimeout(geocodeTimer);
    geocodeTimer = setTimeout(runGeocode, GEOCODE_DEBOUNCE_MS);
  }

  async function runGeocode() {
    const value = (name) => form.elements.namedItem(name).value.trim();
    const address = {
      street: value('street'), number: value('number'), neighborhood: value('neighborhood'), city: value('city'),
      state: value('state'), cep: normalizeCep(value('cep')) ? value('cep') : '',
    };
    const seq = geocodeSeq;
    if (stale(seq) || (!(address.street && address.city) && !address.cep)) return;
    pinStatus.textContent = 'Procurando o endereço no mapa...';
    const found = await geocodeAddress(address);
    if (stale(seq)) return;
    if (!found) {
      pinStatus.textContent = 'Não achamos esse endereço no mapa. Marque o pino à mão.';
      return;
    }
    if (!pinHandle) {
      pinStatus.textContent = 'Endereço encontrado, mas o mapa ainda não carregou. Marque o pino quando ele aparecer.';
      return;
    }
    const hadPin = point != null;
    pinHandle.moveTo({ lat: found.lat, lng: found.lng });
    if (!found.precise) pinStatus.textContent = 'Não achamos o número exato. Confira o pino e arraste se precisar.';
    else pinStatus.textContent = hadPin
      ? 'Pino movido para o endereço. Confira e arraste se precisar.'
      : 'Pino colocado no endereço. Arraste se precisar ajustar.';
  }

  if (!locked) {
    for (const name of ['street', 'number', 'neighborhood', 'city', 'state', 'cep']) {
      form.elements.namedItem(name).addEventListener('input', scheduleGeocode);
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      pinStatus.textContent = 'Seu navegador não informa a localização. Marque no mapa.';
      return;
    }
    pinStatus.textContent = 'Buscando sua localização...';
    navigator.geolocation.getCurrentPosition(
      (pos) => pinHandle?.moveTo({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => { pinStatus.textContent = 'Não deu para pegar sua localização. Marque no mapa.'; },
      { enableHighAccuracy: true, timeout: 10000 });
  }

  queueMicrotask(async () => {
    try {
      pinHandle?.destroy();
      pinHandle = null;
      const handle = locked
        ? await createVenuesMap(mapBox, [venue])
        : await createPinPicker(mapBox, {
          value: point,
          onChange: (p) => {
            point = p;
            geocodeSeq += 1;
            clearTimeout(geocodeTimer);
            pinStatus.textContent = 'Pino marcado. Salve os dados para gravar.';
          },
        });
      if (token !== renderToken) {
        handle.destroy();
        return;
      }
      pinHandle = handle;
    } catch {
      mapBox.replaceChildren(h('p', { class: 'map-error' }, 'Não deu para carregar o mapa.'));
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const get = (name) => form.elements.namedItem(name).value.trim();
    const rawCep = get('cep');
    const rawPhone = get('phone');
    const values = {
      name: get('name'), region_id: Number(get('region_id')), cep: rawCep ? normalizeCep(rawCep) : null,
      street: get('street') || null, number: get('number') || null, complement: get('complement') || null,
      neighborhood: get('neighborhood') || null, city: get('city') || null, state: get('state').toUpperCase() || null,
      lat: point?.lat ?? null, lng: point?.lng ?? null, phone: rawPhone ? normalizePhone(rawPhone) : null,
      description: form.elements.namedItem('description').value.trim() || null,
    };
    const errors = {};
    if (values.name.length < 3 || values.name.length > 60) errors.name = 'Use de 3 a 60 caracteres.';
    if (rawCep && !values.cep) errors.cep = 'CEP com 8 números.';
    if (values.state && !/^[A-Z]{2}$/.test(values.state)) errors.state = 'Use a sigla do estado, por exemplo SP.';
    if (rawPhone && !values.phone) errors.phone = 'Telefone com DDD, fixo ou celular.';
    if (Object.keys(errors).length) return showFieldErrors(form, errors);
    await withBusy(form, async () => {
      await updateVenue(venue.id, values);
      showToast('Dados salvos.', 'success');
      await reload();
    }, 'venue-save');
  });

  return form;
}

function photosSection() {
  const photos = createVenuePhotos({
    venueId: venue.id, photos: venue.photos ?? [], locked: LOCKED.includes(venue.status),
    onChange: (list) => {
      venue.photos = list;
      root.querySelector('.venue-status')?.replaceWith(statusPanel());
    },
  });
  return h('section', { class: 'panel stack' }, h('h2', {}, '2. Fotos'), photos.el);
}

function pixSection() {
  const form = h('form', { class: 'panel stack', novalidate: true },
    h('h2', {}, '3. Pix para receber dos times'),
    h('p', { class: 'field-hint' }, 'O pagamento vai direto para esta chave. Ela só aparece para você, seus operadores, a moderação e quem tiver reserva confirmada.'),
    h('div', { class: 'field' },
      h('label', { for: 'f-pix-type' }, 'Tipo de chave'),
      h('select', { id: 'f-pix-type', name: 'pix_type' },
        Object.entries(PIX_KEY_TYPES).map(([value, label]) => h('option', { value, selected: pix?.pix_key_type === value }, label)))),
    textField('pix_key', 'Chave Pix', pix?.pix_key ?? '', { autocomplete: 'off', maxlength: '77' }),
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Salvar Pix'));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const type = form.elements.namedItem('pix_type').value;
    const key = normalizePixKey(type, form.elements.namedItem('pix_key').value);
    if (!key) return showFieldErrors(form, { pix_key: 'Chave inválida para o tipo escolhido.' });
    await withBusy(form, async () => {
      await setVenuePix(venue.id, type, key);
      showToast('Pix salvo.', 'success');
      pix = await getVenuePrivate(venue.id);
      root.querySelector('.venue-status')?.replaceWith(statusPanel());
    }, 'venue-pix');
  });
  return form;
}

function operatorsSection() {
  const operators = (venue.operators ?? []).map((o) => o.profile).filter(Boolean);
  const form = h('form', { class: 'inline-form', novalidate: true },
    h('input', { name: 'username', placeholder: '@usuario', autocomplete: 'off', 'aria-label': 'Usuário do operador' }),
    h('button', { class: 'btn btn--secondary btn--sm', type: 'submit', disabled: operators.length >= 3 }, 'Adicionar'));
  attachPlayerSearch(form.elements.namedItem('username'));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const username = form.elements.namedItem('username').value.trim().replace(/^@/, '').toLowerCase();
    if (!username) return;
    await withBusy(form, async () => {
      await addVenueOperator(venue.id, username);
      showToast('Operador adicionado.', 'success');
      await reload();
    }, 'venue-operator');
  });
  return h('section', { class: 'panel stack' },
    h('h2', {}, '5. Operadores'),
    h('p', { class: 'field-hint' }, 'Até 3 pessoas que fazem o check-in e marcam pagamentos na quadra. Elas não mexem em agenda nem preço.'),
    h('ul', { class: 'venue-mini-list' }, operators.length ? operators.map((p) => h('li', {},
      `@${p.username}`,
      h('button', {
        class: 'btn btn--ghost btn--sm', type: 'button',
        onclick: async () => {
          try {
            await removeVenueOperator(venue.id, p.id);
            showToast('Operador removido.', 'success');
            await reload();
          } catch (err) {
            notifyError(err, 'venue-operator');
          }
        },
      }, 'Remover')))
      : [h('li', { class: 'muted' }, 'Nenhum operador.')]),
    form);
}

function render() {
  renderToken += 1;
  root.replaceChildren(...[
    god && venue.owner_id !== profile.id
      ? h('p', { class: 'god-badge' }, 'MODO DEUS · VOCÊ NÃO É O DONO DESTE LOCAL') : null,
    statusPanel(),
    ['approved', 'suspended'].includes(venue.status) ? createVenueReservations({ venue }) : null,
    addressSection(),
    photosSection(),
    pixSection(),
    createVenueCourts({ venue, onChange: reload }),
    operatorsSection(),
  ].filter(Boolean));
}

async function reload() {
  venue = await getVenueById(venueId);
  pix = await getVenuePrivate(venueId);
  render();
}

let loadFailed = false;
try {
  venue = venueId ? await getVenueById(venueId) : null;
  if (venue && (venue.owner_id === profile.id || god)) pix = await getVenuePrivate(venueId);
} catch (err) {
  notifyError(err, 'venue-manage');
  loadFailed = true;
}
if (loadFailed || !venue || (venue.owner_id !== profile.id && !god)) {
  root.replaceChildren(h('div', { class: 'panel stack' },
    h('h1', {}, 'Local não encontrado'),
    h('p', { class: 'muted' }, 'Só o dono gerencia o local.'),
    h('a', { class: 'btn btn--secondary', href: '/app/local-novo.html' }, 'Meus locais')));
} else {
  render();
  if (new URLSearchParams(window.location.search).get('novo') === '1') {
    showToast('Local criado. Complete as seções e envie para análise.', 'success');
    history.replaceState(null, '', `/app/local.html?id=${venueId}`);
  }
}
