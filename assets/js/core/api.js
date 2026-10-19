// Único ponto de acesso ao banco. Páginas nunca chamam o Supabase direto.
import { supabase } from './supabase.js';
import { processAvatar } from '../lib/image.js';

const PUBLIC_COLUMNS = [
  'id', 'username', 'full_name', 'nickname', 'region_id', 'neighborhood', 'position', 'foot', 'height_cm',
  'bio', 'avatar_url', 'attr_pac', 'attr_sho', 'attr_pas', 'attr_dri', 'attr_def', 'attr_phy',
  'overall', 'xp', 'level', 'shirt_number', 'banned', 'created_at',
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

export async function isGodProfile(profileId) {
  return Boolean(unwrap(await supabase.rpc('is_god_profile', { p_profile: profileId })));
}

export async function adminUpdateProfile({ profileId, nickname, shirtNumber, position }) {
  unwrap(await supabase.rpc('admin_update_profile', {
    p_profile: profileId, p_nickname: nickname, p_shirt_number: shirtNumber, p_position: position,
  }));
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

// Locais e quadras (Fase 3A)
const VENUE_COLUMNS = [
  'id', 'slug', 'name', 'owner_id', 'region_id', 'cep', 'street', 'number', 'complement', 'neighborhood', 'city',
  'state', 'lat', 'lng', 'phone', 'description', 'status', 'review_note', 'reviewed_at', 'submitted_at', 'created_at',
].join(',');
const COURT_COLUMNS = 'id,name,modality,active,hours:court_hours(weekday,opens,closes),peaks:court_peaks(weekday,starts,ends),'
  + 'prices:court_prices(minutes,price_cents,peak_price_cents),extras:court_extra_windows(id,day,starts,ends),'
  + 'blocks:court_blocks(id,starts_at,ends_at,reason)';
const VENUE_FULL = `${VENUE_COLUMNS},photos:venue_photos(id,url,kind,position),courts(${COURT_COLUMNS}),`
  + `operators:venue_operators(profile:profiles!venue_operators_profile_id_fkey(${PUBLIC_COLUMNS}))`;

function sortVenue(venue) {
  if (!venue) return venue;
  venue.photos?.sort((a, b) => a.position - b.position);
  venue.courts?.sort((a, b) => a.id - b.id);
  return venue;
}

export async function listVenues({ regionId = null, modality = null, search = '', limit = 30, offset = 0 } = {}) {
  let query = supabase.from('venues')
    .select(`${VENUE_COLUMNS},photos:venue_photos(url,kind,position),courts!inner(id,name,modality,active)`)
    .eq('status', 'approved').eq('courts.active', true)
    .order('name').range(offset, offset + limit - 1);
  if (regionId) query = query.eq('region_id', regionId);
  if (modality) query = query.eq('courts.modality', modality);
  const term = search.trim().replace(/[%,()]/g, '');
  if (term) query = query.or(`name.ilike.%${term}%,neighborhood.ilike.%${term}%`);
  return unwrap(await query).map(sortVenue);
}

export async function getVenueBySlug(slug) {
  return sortVenue(unwrap(await supabase.from('venues').select(VENUE_FULL).eq('slug', slug).maybeSingle()));
}

export async function getVenueById(id) {
  return sortVenue(unwrap(await supabase.from('venues').select(VENUE_FULL).eq('id', id).maybeSingle()));
}

export async function getMyVenues() {
  return unwrap(await supabase.from('venues').select(VENUE_COLUMNS).eq('owner_id', await myId()).order('created_at'));
}

export async function getVenuePrivate(id) {
  const rows = unwrap(await supabase.rpc('venue_private', { p_venue: id }));
  return rows?.[0] ?? null;
}

export async function getVenuesByStatus(status) {
  return unwrap(await supabase.from('venues')
    .select(`${VENUE_COLUMNS},photos:venue_photos(url,kind,position),owner:profiles!venues_owner_id_fkey(username)`)
    .eq('status', status).order('submitted_at')).map(sortVenue);
}

export const getPendingVenues = () => getVenuesByStatus('pending');

export async function createVenue(name, regionId) {
  const rows = unwrap(await supabase.rpc('create_venue', { p_name: name, p_region_id: regionId }));
  return rows[0];
}

export async function updateVenue(id, v) {
  unwrap(await supabase.rpc('update_venue', {
    p_venue: id, p_name: v.name, p_region_id: v.region_id, p_cep: v.cep, p_street: v.street, p_number: v.number,
    p_complement: v.complement, p_neighborhood: v.neighborhood, p_city: v.city, p_state: v.state,
    p_lat: v.lat, p_lng: v.lng, p_phone: v.phone, p_description: v.description,
  }));
}

export async function setVenuePix(id, type, key) {
  unwrap(await supabase.rpc('set_venue_pix', { p_venue: id, p_type: type, p_key: key }));
}

export async function uploadVenuePhoto(venueId, file, kind) {
  const blob = await processAvatar(file);
  const path = `${venueId}/${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
  unwrap(await supabase.storage.from('venues').upload(path, blob, { contentType: blob.type, cacheControl: '3600' }));
  const { data } = supabase.storage.from('venues').getPublicUrl(path);
  const id = unwrap(await supabase.rpc('add_venue_photo', { p_venue: venueId, p_url: data.publicUrl, p_kind: kind }));
  return { id, url: data.publicUrl };
}

export async function removeVenuePhoto(photo) {
  unwrap(await supabase.rpc('remove_venue_photo', { p_photo: photo.id }));
  const path = photo.url.split('/storage/v1/object/public/venues/')[1];
  // O registro já saiu; se o arquivo não for apagado, ele só ocupa espaço.
  if (path) await supabase.storage.from('venues').remove([path]);
}

export async function submitVenue(id) {
  unwrap(await supabase.rpc('submit_venue', { p_venue: id }));
}

export async function venuesNear(lat, lng, excludeId = null) {
  return unwrap(await supabase.rpc('venues_near', { p_lat: lat, p_lng: lng, p_meters: 100, p_exclude: excludeId }));
}

export async function reviewVenue(id, approve, note) {
  unwrap(await supabase.rpc('review_venue', { p_venue: id, p_approve: approve, p_note: note ?? null }));
}

export async function setVenueStatus(id, status, note) {
  unwrap(await supabase.rpc('set_venue_status', { p_venue: id, p_status: status, p_note: note ?? null }));
}

export async function addVenueOperator(id, username) {
  unwrap(await supabase.rpc('add_venue_operator', { p_venue: id, p_username: username }));
}

export async function removeVenueOperator(id, profileId) {
  unwrap(await supabase.rpc('remove_venue_operator', { p_venue: id, p_profile: profileId }));
}

export async function saveCourt(venueId, court) {
  return unwrap(await supabase.rpc('save_court', {
    p_venue: venueId, p_court: court.id ?? null, p_name: court.name, p_modality: court.modality, p_active: court.active ?? true,
  }));
}

export async function setCourtHours(courtId, list) {
  unwrap(await supabase.rpc('set_court_hours', { p_court: courtId, p_hours: list }));
}

export async function setCourtPeaks(courtId, list) {
  unwrap(await supabase.rpc('set_court_peaks', { p_court: courtId, p_peaks: list }));
}

export async function setCourtPrices(courtId, list) {
  unwrap(await supabase.rpc('set_court_prices', { p_court: courtId, p_prices: list }));
}

export async function addCourtExtra(courtId, { day, starts, ends }) {
  return unwrap(await supabase.rpc('add_court_extra_window', { p_court: courtId, p_day: day, p_starts: starts, p_ends: ends }));
}

export async function removeCourtExtra(id) {
  unwrap(await supabase.rpc('remove_court_extra_window', { p_id: id }));
}

export async function addCourtBlock(courtId, { startsAt, endsAt, reason }) {
  return unwrap(await supabase.rpc('add_court_block', { p_court: courtId, p_starts: startsAt, p_ends: endsAt, p_reason: reason ?? null }));
}

export async function removeCourtBlock(id) {
  unwrap(await supabase.rpc('remove_court_block', { p_id: id }));
}

export async function getCourtBusy(courtId, fromIso, toIso) {
  return unwrap(await supabase.rpc('court_busy', { p_court: courtId, p_from: fromIso, p_to: toIso }));
}

// Reservas (Fase 3B)
const RESERVATION_FULL = 'id,team_id,starts_at,ends_at,minutes,price_cents,is_peak,payment_mode,status,status_reason,'
  + 'answered_at,cancelled_at,created_at,'
  + 'court:courts(id,name,modality,venue:venues(id,name,slug,owner_id,street,number,neighborhood,city,state,phone)),'
  + 'team:teams(id,name,slug,tag,crest_url,color_primary,color_secondary)';

export async function requestReservation({ courtId, startsAt, minutes, paymentMode }) {
  return unwrap(await supabase.rpc('request_reservation', {
    p_court: courtId, p_starts: startsAt, p_minutes: minutes, p_payment_mode: paymentMode,
  }));
}

export async function requestReservationAs({ teamId, courtId, startsAt, minutes, paymentMode }) {
  return unwrap(await supabase.rpc('request_reservation_as', {
    p_team: teamId, p_court: courtId, p_starts: startsAt, p_minutes: minutes, p_payment_mode: paymentMode,
  }));
}

export async function answerReservation(id, accept, reason) {
  unwrap(await supabase.rpc('answer_reservation', { p_res: id, p_accept: accept, p_reason: reason ?? null }));
}

export async function cancelReservation(id, reason) {
  unwrap(await supabase.rpc('cancel_reservation', { p_res: id, p_reason: reason ?? null }));
}

export async function addReservationGuest(id, username) {
  unwrap(await supabase.rpc('add_reservation_guest', { p_res: id, p_username: username }));
}

export async function removeReservationGuest(id, profileId) {
  unwrap(await supabase.rpc('remove_reservation_guest', { p_res: id, p_profile: profileId }));
}

export async function getReservation(id) {
  return unwrap(await supabase.from('reservations').select(RESERVATION_FULL).eq('id', id).maybeSingle());
}

export async function getReservationRoster(id) {
  return unwrap(await supabase.rpc('reservation_roster', { p_res: id }));
}

export async function getTeamReservationStats(teamId) {
  const rows = unwrap(await supabase.rpc('team_reservation_stats', { p_team: teamId }));
  return rows?.[0] ?? { completed: 0, no_show: 0 };
}

export async function getMyUpcomingReservations() {
  return unwrap(await supabase.rpc('my_upcoming_reservations'));
}

export async function getVenueReservations(venueId, fromIso, toIso) {
  return unwrap(await supabase.from('reservations')
    .select('id,starts_at,ends_at,minutes,status,payment_mode,price_cents,court:courts!inner(id,name,venue_id),team:teams(name,tag,slug)')
    .eq('court.venue_id', venueId)
    .gte('starts_at', fromIso).lt('starts_at', toIso)
    .order('starts_at'));
}

export async function getLatestRelease() {
  return unwrap(await supabase.from('app_releases').select('*').order('published_at', { ascending: false }).limit(1).maybeSingle());
}

export async function listReleases() {
  return unwrap(await supabase.from('app_releases').select('*').order('published_at', { ascending: false }));
}

export async function ackRelease(version) {
  unwrap(await supabase.rpc('ack_release', { p_version: version }));
}

export async function sendContactMessage({ subject, body }) {
  return unwrap(await supabase.rpc('send_contact_message', { p_subject: subject, p_body: body }));
}

export async function getFounderCard() {
  const rows = unwrap(await supabase.rpc('founder_card'));
  return rows?.[0] ?? null;
}

export async function listContactMessages(limit = 20) {
  return unwrap(await supabase.from('contact_messages')
    .select('id,subject,body,created_at,profile:profiles(username,nickname)')
    .order('created_at', { ascending: false }).limit(limit));
}

export async function searchPlayers(query, limit = 6) {
  return unwrap(await supabase.rpc('search_players', { p_query: query, p_limit: limit })) ?? [];
}
