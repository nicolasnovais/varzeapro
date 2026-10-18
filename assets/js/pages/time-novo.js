import { boot } from '../components/boot.js';
import { h } from '../components/dom.js';
import { requireAuth, requireOnboarding } from '../core/guard.js';
import { getMyRoles, getRegions, getMyMembership, createTeam, uploadTeamCrest } from '../core/api.js';
import { mountAppShell } from '../components/app-shell.js';
import { renderTeamCrest } from '../components/team-crest.js';
import { teamFieldset, readTeam } from '../components/team-form.js';
import { createCrestPicker } from '../components/crest-upload.js';
import { notifyError } from '../components/toast.js';
import { clearFieldErrors, showFieldErrors, withBusy } from '../components/form-utils.js';
import { validateTeam, isEmpty } from '../lib/validate.js';
import { teamHref } from '../lib/url.js';

boot();
const shell = mountAppShell();

const { profile } = await requireAuth();
await requireOnboarding(profile);
const [roles, regions, membership] = await Promise.all([getMyRoles(), getRegions(), getMyMembership()]);
shell.setUser({ profile, roles, membership });

const content = document.querySelector('#content');

if (membership?.role === 'captain') {
  content.replaceChildren(h('div', { class: 'panel stack' },
    h('p', {}, `Você já é capitão do ${membership.team.name}. Para criar outro time, transfira a capitania ou dissolva o time atual.`),
    h('a', { class: 'btn btn--secondary', href: teamHref(membership.team.slug) }, 'Ir para o meu time')));
} else {
  const form = document.querySelector('#team-form');
  const preview = document.querySelector('#crest-preview');
  let crestBlob = null;
  let crestUrl = null;

  function refresh() {
    const values = readTeam(form);
    preview.replaceChildren(
      renderTeamCrest({ ...values, name: values.name || 'seu time', crest_url: crestUrl }, { size: 'lg' }),
      h('strong', {}, values.name || 'Nome do time'));
  }

  form.append(
    teamFieldset(null, regions),
    membership ? h('p', { class: 'field-hint' }, `Ao criar o time, você sai do ${membership.team.name}.`) : null,
    h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Criar time'));

  document.querySelector('#crest-slot').append(createCrestPicker({
    onReady: (blob) => {
      crestBlob = blob;
      if (crestUrl) URL.revokeObjectURL(crestUrl);
      crestUrl = URL.createObjectURL(blob);
      refresh();
    },
    onClear: () => {
      crestBlob = null;
      if (crestUrl) URL.revokeObjectURL(crestUrl);
      crestUrl = null;
      refresh();
    },
  }));

  form.addEventListener('input', refresh);
  refresh();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const values = readTeam(form);
    const errors = validateTeam(values);
    if (!isEmpty(errors)) return showFieldErrors(form, errors);

    await withBusy(form, async () => {
      const team = await createTeam(values);
      if (crestBlob) {
        try {
          await uploadTeamCrest(team.id, crestBlob);
        } catch (err) {
          notifyError(err, 'crest-upload');
        }
      }
      window.location.replace(`${teamHref(team.slug)}&novo=1`);
    }, 'team-create');
  });
}
