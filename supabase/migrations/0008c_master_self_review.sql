-- VarzeaPro · 0008c · Modo Deus, parte 1: o master também revisa os próprios locais.
-- Moderadores regionais continuam sem revisar o próprio local (regra da 0007b).

create or replace function public.vp_require_moderator(p_venue bigint)
returns public.venues language plpgsql security definer set search_path = public
as $$
declare v public.venues;
begin
  perform public.vp_require_player();
  v := public.vp_lock_venue(p_venue);
  if v.owner_id = auth.uid() and not public.is_master() then raise exception 'VP_FORBIDDEN'; end if;
  if not public.can_moderate_region(v.region_id) then raise exception 'VP_FORBIDDEN'; end if;
  return v;
end;
$$;

revoke execute on function public.vp_require_moderator(bigint) from public, anon, authenticated;
