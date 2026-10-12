-- VarzeaPro · 0006 · Número da camisa e ajustes do avatar gerado (Fase 2.5).

alter table public.profiles
  add column if not exists shirt_number smallint,
  add column if not exists avatar_config jsonb;

-- Gatilho próprio para não reescrever profiles_before_write (Fase 1).
create or replace function public.profiles_check_avatar()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.shirt_number is not null and (new.shirt_number < 1 or new.shirt_number > 99) then
    raise exception 'VP_SHIRT_NUMBER';
  end if;
  if new.avatar_config is not null
     and (jsonb_typeof(new.avatar_config) <> 'object' or octet_length(new.avatar_config::text) > 2048) then
    raise exception 'VP_AVATAR_CONFIG';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_check_avatar on public.profiles;
create trigger profiles_check_avatar
  before insert or update of shirt_number, avatar_config on public.profiles
  for each row execute function public.profiles_check_avatar();
