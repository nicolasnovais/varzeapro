// Único ponto de acesso ao banco. Páginas nunca chamam o Supabase direto.
import { supabase } from './supabase.js';

const PUBLIC_COLUMNS = [
  'id', 'username', 'full_name', 'nickname', 'region_id', 'neighborhood', 'position', 'foot', 'height_cm',
  'bio', 'avatar_url', 'attr_pac', 'attr_sho', 'attr_pas', 'attr_dri', 'attr_def', 'attr_phy',
  'overall', 'xp', 'level', 'shirt_number', 'created_at',
].join(',');

export const EDITABLE_FIELDS = [
  'username', 'full_name', 'nickname', 'birth_date', 'region_id', 'neighborhood', 'position', 'foot',
  'height_cm', 'bio', 'avatar_url', 'attr_pac', 'attr_sho', 'attr_pas', 'attr_dri', 'attr_def', 'attr_phy',
  'email_notifications', 'shirt_number', 'avatar_config',
];

function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

async function myId() {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user?.id;
  if (!id) throw new Error('VP_FORBIDDEN');
  return id;
}

export async function getMyProfile() {
  const id = await myId();
  return unwrap(await supabase.from('profiles').select('*').eq('id', id).single());
}

export async function getProfileByUsername(username) {
  return unwrap(await supabase.from('profiles').select(PUBLIC_COLUMNS).eq('username', username).maybeSingle());
}

export async function isUsernameAvailable(username, ownId) {
  const row = unwrap(await supabase.from('profiles').select('id').eq('username', username).maybeSingle());
  return !row || row.id === ownId;
}

export async function updateMyProfile(fields) {
  const id = await myId();
  const allowed = Object.fromEntries(Object.entries(fields).filter(([key]) => EDITABLE_FIELDS.includes(key)));
  return unwrap(await supabase.from('profiles').update(allowed).eq('id', id).select('*').single());
}

export async function uploadMyAvatar(blob) {
  const id = await myId();
  const path = `${id}/avatar.webp`;
  unwrap(await supabase.storage.from('avatars').upload(path, blob, {
    upsert: true, contentType: blob.type, cacheControl: '3600',
  }));
  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  // ?v= força o navegador a buscar a foto nova.
  return updateMyProfile({ avatar_url: `${data.publicUrl}?v=${Date.now()}` });
}

export async function acceptTerms() {
  unwrap(await supabase.rpc('accept_terms'));
}

export async function completeOnboarding() {
  unwrap(await supabase.rpc('complete_onboarding'));
}

export async function getRegions() {
  return unwrap(await supabase.from('regions').select('id,name,state').eq('active', true).order('name'));
}

export async function getMyRoles() {
  const id = await myId();
  return unwrap(await supabase.from('platform_roles').select('role,region_id').eq('profile_id', id));
}

export async function adminListUsers({ search = '', limit = 50, offset = 0 } = {}) {
  return unwrap(await supabase.rpc('admin_list_users', { p_search: search, p_limit: limit, p_offset: offset }));
}

export async function adminGrantRole(targetId, role, regionId = null) {
  unwrap(await supabase.rpc('admin_grant_role', { p_target: targetId, p_role: role, p_region: regionId }));
}

export async function adminRevokeRole(targetId, role, regionId = null) {
  unwrap(await supabase.rpc('admin_revoke_role', { p_target: targetId, p_role: role, p_region: regionId }));
}

export async function adminSetBanned(targetId, banned) {
  unwrap(await supabase.rpc('admin_set_banned', { p_target: targetId, p_banned: banned }));
}

export async function getAuditLog(limit = 20) {
  return unwrap(await supabase
    .from('audit_log')
    .select('id,action,target_type,target_id,payload,created_at,actor:profiles!audit_log_actor_id_fkey(username)')
    .order('created_at', { ascending: false })
    .limit(limit));
}

// Times
const TEAM_COLUMNS = [
  'id', 'slug', 'name', 'tag', 'modality', 'region_id', 'neighborhood', 'founded_year', 'crest_url',
  'color_primary', 'color_secondary', 'created_at',
].join(',');
const MEMBER_COLUMNS = `id,role,status,joined_at,joined_via,refuse_until,reserved_until,profile:profiles(${PUBLIC_COLUMNS})`;

function teamArgs(values) {
  return {
    p_name: values.name,
    p_tag: values.tag,
    p_region_id: values.region_id,
    p_neighborhood: values.neighborhood || null,
    p_founded_year: values.founded_year ?? null,
    p_color_primary: values.color_primary,
    p_color_secondary: values.color_secondary,
  };
}

export async function listTeams({ regionId = null, modality = null, search = '', limit = 30, offset = 0 } = {}) {
  return unwrap(await supabase.rpc('list_teams', {
    p_region: regionId, p_modality: modality, p_search: search, p_limit: limit, p_offset: offset,
  }));
}

export async function getTeamBySlug(slug) {
  return unwrap(await supabase.from('teams').select(TEAM_COLUMNS).eq('slug', slug).is('dissolved_at', null).maybeSingle());
}

export async function getTeamMembers(teamId) {
  return unwrap(await supabase.from('team_members').select(MEMBER_COLUMNS).eq('team_id', teamId).order('joined_at'));
}

export async function getMembershipOf(profileId) {
  return unwrap(await supabase
    .from('team_members')
    .select(`role,refuse_until,team:teams(${TEAM_COLUMNS})`)
    .eq('profile_id', profileId)
    .eq('status', 'active')
    .maybeSingle());
}

export async function getMyMembership() {
  return getMembershipOf(await myId());
}

// Vaga guardada do próprio usuário (existe só durante o prazo de recusa de uma inclusão).
export async function getMyReservation() {
  return unwrap(await supabase
    .from('team_members')
    .select('reserved_until,team:teams(id,slug,name)')
    .eq('profile_id', await myId())
    .eq('status', 'reserved')
    .maybeSingle());
}

export async function createTeam(values) {
  const rows = unwrap(await supabase.rpc('create_team', { ...teamArgs(values), p_modality: values.modality }));
  return rows[0];
}

export async function updateTeam(teamId, values) {
  unwrap(await supabase.rpc('update_team', { p_team: teamId, ...teamArgs(values) }));
}

export async function uploadTeamCrest(teamId, blob) {
  const path = `${teamId}/crest.webp`;
  unwrap(await supabase.storage.from('crests').upload(path, blob, {
    upsert: true, contentType: blob.type, cacheControl: '3600',
  }));
  const { data } = supabase.storage.from('crests').getPublicUrl(path);
  // ?v= força o navegador a buscar o escudo novo.
  const url = `${data.publicUrl}?v=${Date.now()}`;
  unwrap(await supabase.rpc('set_team_crest', { p_team: teamId, p_url: url }));
  return url;
}

export async function clearTeamCrest(teamId) {
  unwrap(await supabase.rpc('set_team_crest', { p_team: teamId, p_url: null }));
}

export async function dissolveTeam(teamId) {
  unwrap(await supabase.rpc('dissolve_team', { p_team: teamId }));
}

export async function includePlayer(teamId, username) {
  unwrap(await supabase.rpc('include_player', { p_team: teamId, p_username: username }));
}

export async function respondInclusion(teamId, accept) {
  return unwrap(await supabase.rpc('respond_inclusion', { p_team: teamId, p_accept: accept }));
}

export async function releaseReservation(teamId, profileId) {
  unwrap(await supabase.rpc('release_reservation', { p_team: teamId, p_profile: profileId }));
}

export async function removePlayer(teamId, profileId) {
  unwrap(await supabase.rpc('remove_player', { p_team: teamId, p_profile: profileId }));
}

export async function leaveTeam(teamId) {
  unwrap(await supabase.rpc('leave_team', { p_team: teamId }));
}

export async function setVice(teamId, profileId, isVice) {
  unwrap(await supabase.rpc('set_vice', { p_team: teamId, p_profile: profileId, p_is_vice: isVice }));
}

export async function transferCaptaincy(teamId, profileId) {
  unwrap(await supabase.rpc('transfer_captaincy', { p_team: teamId, p_profile: profileId }));
}

// Pedidos e convites
export async function requestJoin(teamId) {
  return unwrap(await supabase.rpc('request_join', { p_team: teamId }));
}

export async function answerRequest(requestId, approve) {
  unwrap(await supabase.rpc('answer_request', { p_request: requestId, p_approve: approve }));
}

export async function cancelRequest(requestId) {
  unwrap(await supabase.rpc('cancel_request', { p_request: requestId }));
}

export async function getTeamRequests(teamId) {
  return unwrap(await supabase
    .from('requests')
    .select(`id,created_at,requester:profiles!requests_requester_id_fkey(${PUBLIC_COLUMNS})`)
    .eq('team_id', teamId)
    .eq('status', 'pending')
    .order('created_at'));
}

export async function getMyPendingRequest(teamId) {
  const id = await myId();
  return unwrap(await supabase
    .from('requests')
    .select('id,created_at')
    .eq('team_id', teamId)
    .eq('requester_id', id)
    .eq('status', 'pending')
    .maybeSingle());
}

export async function createInvite(teamId) {
  return unwrap(await supabase.rpc('create_invite', { p_team: teamId }));
}

export async function revokeInvite(code) {
  unwrap(await supabase.rpc('revoke_invite', { p_code: code }));
}

export async function getTeamInvites(teamId) {
  return unwrap(await supabase
    .from('team_invites')
    .select('code,expires_at,uses')
    .eq('team_id', teamId)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false }));
}

export async function invitePreview(code) {
  const rows = unwrap(await supabase.rpc('invite_preview', { p_code: code }));
  return rows[0] ?? null;
}

export async function joinByInvite(code) {
  return unwrap(await supabase.rpc('join_by_invite', { p_code: code }));
}

// Notificações
export async function getNotifications({ limit = 10, offset = 0 } = {}) {
  return unwrap(await supabase
    .from('notifications')
    .select('id,type,payload,read_at,created_at')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1));
}

export async function countUnreadNotifications() {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

export async function markNotificationsRead(ids = null) {
  unwrap(await supabase.rpc('mark_notifications_read', { p_ids: ids }));
}

export function subscribeNotifications(profileId, onInsert) {
  const channel = supabase
    .channel(`notifications:${profileId}`)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `profile_id=eq.${profileId}` },
      (change) => onInsert(change.new))
    .subscribe();
  return () => supabase.removeChannel(channel);
}
