-- Remove qualquer dado de teste que tenha sobrado.
reset role;
delete from public.teams where name like 'VPT %';
delete from public.venues where name like 'VPT %';
delete from public.audit_log where actor_id::text like '00000000-0000-4000-a000-%' or target_id like '00000000-0000-4000-a000-%';
delete from auth.users where id::text like '00000000-0000-4000-a000-%';
delete from public.regions where slug like 'vpt-%';
drop schema if exists vp_test cascade;
select 'OK: limpeza concluída' as resultado;
