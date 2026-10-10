// Único ponto de acesso ao banco. Páginas nunca chamam o Supabase direto.
import { supabase } from './supabase.js';

const PUBLIC_COLUMNS = [
  'id', 'username', 'full_name', 'nickname', 'region_id', 'neighborhood', 'position', 'foot', 'height_cm',
  'bio', 'avatar_url', 'attr_pac', 'attr_sho', 'attr_pas', 'attr_dri', 'attr_def', 'attr_phy',
  'overall', 'xp', 'level', 'created_at',
].join(',');

export const EDITABLE_FIELDS = [
  'username', 'full_name', 'nickname', 'birth_date', 'region_id', 'neighborhood', 'position', 'foot',
  'height_cm', 'bio', 'avatar_url', 'attr_pac', 'attr_sho', 'attr_pas', 'attr_dri', 'attr_def', 'attr_phy',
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
