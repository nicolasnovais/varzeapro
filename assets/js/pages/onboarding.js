import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, halt } from '../core/guard.js';
import {
  getRegions, updateMyProfile, uploadMyAvatar, acceptTerms, completeOnboarding, isUsernameAvailable,
} from '../core/api.js';
import {
  basicsFieldset, readBasics, attributesFieldset, readAttributes, termsField,
} from '../components/profile-fields.js';
import { createAvatarUpload } from '../components/avatar-upload.js';
import { renderPlayerCard } from '../components/player-card.js';
import { showToast } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { validateBasics, validatePositionFoot, validateAttributes, isEmpty } from '../lib/validate.js';
import { attrsFromProfile } from '../lib/overall.js';
import { safeNextPath } from '../lib/url.js';

boot();
const nextPath = safeNextPath(new URLSearchParams(window.location.search).get('next'), null);

let { profile } = await requireAuth();
if (profile.onboarding_done) {
  window.location.replace(nextPath ?? '/app/painel.html');
  await halt();
}

const regions = await getRegions();
const root = document.querySelector('#onboarding');
const stepLabel = document.querySelector('#step-label');
const dots = document.querySelectorAll('.steps__dot');

const steps = [stepBasics, stepPhoto, stepAttributes];

function go(index) {
  stepLabel.textContent = `Passo ${index + 1} de 3`;
  dots.forEach((dot, i) => dot.classList.toggle('is-active', i <= index));
  root.replaceChildren(steps[index]());
  window.scrollTo({ top: 0 });
}

const backButton = (index) => h('button', { class: 'btn btn--ghost btn--block', type: 'button', onclick: () => go(index) }, 'Voltar');

function stepBasics() {
  const needsTerms = !profile.accepted_terms_at;
  const form = h('form', { class: 'stack', novalidate: true },
    basicsFieldset(profile, regions),
    needsTerms ? termsField() : null,
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Continuar'));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const values = readBasics(form);
    const errors = validateBasics(values);
    if (needsTerms && !form.terms.checked) errors.terms = 'Você precisa aceitar os termos para continuar.';
    if (!isEmpty(errors)) return showFieldErrors(form, errors);

    await withBusy(form, async () => {
      if (!(await isUsernameAvailable(values.username, profile.id))) {
        showFieldErrors(form, { username: 'Esse nome de usuário já está em uso.' });
        return;
      }
      if (needsTerms) await acceptTerms();
      profile = await updateMyProfile(values);
      go(1);
    }, 'onboarding-basics');
  });
  return form;
}

function stepPhoto() {
  const next = h('button', {
    class: 'btn btn--primary btn--block', type: 'button', disabled: !profile.avatar_url, onclick: () => go(2),
  }, 'Continuar');
  const upload = createAvatarUpload({
    currentUrl: profile.avatar_url,
    onProcessed: async (blob) => {
      profile = await uploadMyAvatar(blob);
      next.disabled = false;
      return profile.avatar_url;
    },
    onPhotoSaved: async () => {
      if (profile.avatar_config) profile = await updateMyProfile({ avatar_config: null });
      showToast('Foto salva!', 'success');
    },
    getAvatarState: () => ({ config: profile.avatar_config, shirtNumber: profile.shirt_number, teamColors: null }),
    onAvatarSaved: async (config) => {
      profile = await updateMyProfile({ avatar_config: config, shirt_number: config.number });
      showToast('Avatar salvo!', 'success');
    },
  });
  return h('div', { class: 'stack' },
    h('h2', {}, 'Sua foto'),
    h('p', { class: 'muted' }, 'Envie uma foto de rosto bem iluminada ou crie um avatar. Ele aparece na sua carta e no seu perfil.'),
    upload.el,
    next,
    backButton(0));
}

function stepAttributes() {
  const preview = h('div', { class: 'editor__preview' });
  const form = h('form', { class: 'stack', novalidate: true });
  const refresh = () => {
    preview.replaceChildren(renderPlayerCard({ ...profile, ...readAttributes(form), overall: undefined }, { flippable: false }));
  };
  form.append(
    attributesFieldset(profile, refresh),
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Criar minha carta'),
    backButton(1));
  refresh();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const values = readAttributes(form);
    const errors = validatePositionFoot(values);
    const attrError = validateAttributes(values.position, attrsFromProfile(values));
    if (attrError) errors.attributes = attrError;
    if (!isEmpty(errors)) return showFieldErrors(form, errors);

    await withBusy(form, async () => {
      profile = await updateMyProfile(values);
      await completeOnboarding();
      window.location.replace(nextPath ?? '/app/painel.html?bemvindo=1');
    }, 'onboarding-attributes');
  });

  return h('div', { class: 'editor' }, preview, form);
}

go(0);
