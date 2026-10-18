import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getMissions, missionProgress, showCompleteBadge, BADGE_DAYS } from '../assets/js/lib/missions.js';

const empty = { avatar_url: null, shirt_number: null, bio: null, neighborhood: null };
const full = { avatar_url: 'https://x/a.webp', shirt_number: 9, bio: 'Camisa 9', neighborhood: 'Vila Galvão' };
const ctx = (profile, extra = {}) => ({ profile, membership: null, isStandalone: false, ...extra });
const doneMap = (list) => Object.fromEntries(list.map((m) => [m.id, m.done]));

test('ordem e campos das missões', () => {
  const list = getMissions(ctx(empty));
  assert.deepEqual(list.map((m) => m.id), ['photo', 'shirt', 'about', 'team', 'install']);
  for (const m of list) {
    assert.equal(typeof m.title, 'string');
    assert.ok(m.title.length > 0);
    assert.ok(!/xp/i.test(m.title), 'missão não promete XP');
  }
  assert.equal(list.find((m) => m.id === 'photo').href, '/app/perfil.html#foto');
  assert.equal(list.find((m) => m.id === 'shirt').href, '/app/perfil.html#profile-form');
  assert.equal(list.find((m) => m.id === 'about').href, '/app/perfil.html#profile-form');
  assert.equal(list.find((m) => m.id === 'team').href, '/app/times.html');
  assert.equal(list.find((m) => m.id === 'install').href, null);
});

test('perfil vazio: nada feito', () => {
  assert.deepEqual(doneMap(getMissions(ctx(empty))),
    { photo: false, shirt: false, about: false, team: false, install: false });
});

test('perfil completo, com time e instalado: tudo feito', () => {
  const list = getMissions(ctx(full, { membership: { role: 'player', team: { slug: 'uv' } }, isStandalone: true }));
  assert.deepEqual(doneMap(list), { photo: true, shirt: true, about: true, team: true, install: true });
});

test('bio ou bairro só com espaços não contam', () => {
  assert.equal(doneMap(getMissions(ctx({ ...full, bio: '   ' }))).about, false);
  assert.equal(doneMap(getMissions(ctx({ ...full, neighborhood: '\n' }))).about, false);
});

test('número da camisa conta qualquer valor não nulo', () => {
  assert.equal(doneMap(getMissions(ctx({ ...empty, shirt_number: 1 }))).shirt, true);
});

test('membership sem time não conta', () => {
  assert.equal(doneMap(getMissions(ctx(full, { membership: { role: 'player', team: null } }))).team, false);
});

test('missionProgress', () => {
  const list = getMissions(ctx(full));
  assert.deepEqual(missionProgress(list), { done: 3, total: 5, complete: false });
  const all = list.map((m) => ({ ...m, done: true }));
  assert.deepEqual(missionProgress(all), { done: 5, total: 5, complete: true });
});

test('selo de carta completa dura BADGE_DAYS dias', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.UTC(2026, 9, 18);
  assert.equal(BADGE_DAYS, 7);
  assert.equal(showCompleteBadge(null, now), true, 'sem data ainda: mostra');
  assert.equal(showCompleteBadge(now - 6 * day, now), true);
  assert.equal(showCompleteBadge(now - 7 * day, now), false);
});
