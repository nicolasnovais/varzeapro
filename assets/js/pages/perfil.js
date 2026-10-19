import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { updatePassword } from '../core/auth.js';
import { getMyRoles, getRegions, updateMyProfile, uploadMyAvatar, isUsernameAvailable, getMyMembership } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { renderPlayerCard } from '../components/player-card.js';
import { createAvatarUpload } from '../components/avatar-upload.js';
import { basicsFieldset, readBasics, attributesFieldset, readAttributes } from '../components/profile-fields.js';
import { showToast, notifyError } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { attachPasswordHelper } from '../components/password-helper.js';
import {
  validateBasics, validatePositionFoot, validateAttributes, validatePassword, isEmpty,
} from '../lib/validate.js';
import { isGod } from '../lib/god.js';
import { attrsFromProfile } from '../lib/overall.js';

boot();
const shell = mountAppShell();

let { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions, membership] = await Promise.all([getMyRoles(), getRegions(), getMyMembership()]);
shell.setUser({ profile, roles, membership });
const god = isGod(roles, profile);

const preview = document.querySelector('#preview');
const form = document.querySelector('#profile-form');

const draft = () => ({ ...profile, ...readBasics(form), ...readAttributes(form), overall: undefined });
const refresh = () => preview.replaceChildren(renderPlayerCard(draft(), { size: 'lg', team: membership?.team, mine: true, god }));

const teamColors = membership?.team
  ? { primary: membership.team.color_primary, secondary: membership.team.color_secondary }
  : null;

const upload = createAvatarUpload({
  currentUrl: profile.avatar_url,
  onProcessed: async (blob) => {
    profile = await uploadMyAvatar(blob);
    return profile.avatar_url;
  },
  onPhotoSaved: async () => {
    if (profile.avatar_config) profile = await updateMyProfile({ avatar_config: null });
    refresh();
    showToast('Foto atualizada!', 'success');
  },
  getAvatarState: () => ({ config: profile.avatar_config, shirtNumber: profile.shirt_number, teamColors }),
  onAvatarSaved: async (config) => {
    profile = await updateMyProfile({ avatar_config: config, shirt_number: config.number });
    form.elements.namedItem('shirt_number').value = profile.shirt_number ?? '';
    refresh();
    showToast('Avatar atualizado!', 'success');
  },
});
document.querySelector('#avatar-slot').append(upload.el);

form.append(
  basicsFieldset(profile, regions),
  attributesFieldset(profile),
  h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Salvar alterações'));
form.addEventListener('input', refresh);
refresh();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(form);
  const basics = readBasics(form);
  const attributes = readAttributes(form);
  const errors = { ...validateBasics(basics), ...validatePositionFoot(attributes) };
  const attrError = validateAttributes(attributes.position, attrsFromProfile(attributes));
  if (attrError) errors.attributes = attrError;
  if (!isEmpty(errors)) return showFieldErrors(form, errors);

  await withBusy(form, async () => {
    if (basics.username !== profile.username && !(await isUsernameAvailable(basics.username, profile.id))) {
      showFieldErrors(form, { username: 'Esse nome de usuário já está em uso.' });
      return;
    }
    profile = await updateMyProfile({ ...basics, ...attributes });
    refresh();
    showToast('Perfil atualizado!', 'success');
  }, 'profile-save');
});

const passwordForm = document.querySelector('#password-form');
const passwordHelper = attachPasswordHelper({ input: passwordForm.password, confirmInput: passwordForm.password2 });
passwordForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(passwordForm);
  const password = passwordForm.password.value;
  const errors = {};
  const passwordError = validatePassword(password);
  if (passwordError) errors.password = passwordError;
  if (passwordForm.password2.value !== password) errors.password2 = 'As senhas não conferem.';
  if (!isEmpty(errors)) return showFieldErrors(passwordForm, errors);

  await withBusy(passwordForm, async () => {
    await updatePassword(password);
    passwordForm.reset();
    passwordHelper.reset();
    showToast('Senha alterada!', 'success');
  }, 'password-change');
});

const emailToggle = document.querySelector('#f-email-notif');
emailToggle.checked = profile.email_notifications !== false;
emailToggle.addEventListener('change', async () => {
  emailToggle.disabled = true;
  try {
    profile = await updateMyProfile({ email_notifications: emailToggle.checked });
    showToast(emailToggle.checked ? 'E-mails de aviso ligados.' : 'E-mails de aviso desligados.', 'success');
  } catch (err) {
    emailToggle.checked = !emailToggle.checked;
    notifyError(err, 'email-notifications');
  } finally {
    emailToggle.disabled = false;
  }
});
