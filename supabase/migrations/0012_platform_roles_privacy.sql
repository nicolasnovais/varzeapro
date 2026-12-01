-- VarzeaPro · 0012 · Papéis da plataforma deixam de ser públicos.
--
-- Antes: qualquer visitante (anon) lia todas as linhas de platform_roles e
-- descobria quais perfis são master ou moderador.
-- Agora: cada usuário logado lê só os próprios papéis; a equipe (master e
-- moderador) continua lendo todos. As funções que precisam de papéis de
-- outros perfis (has_role, is_staff, is_god_profile, founder_card,
-- admin_list_users) são security definer e não dependem desta política.

drop policy if exists platform_roles_read on public.platform_roles;

create policy platform_roles_read on public.platform_roles
  for select to authenticated
  using (profile_id = auth.uid() or public.is_staff());

revoke select on public.platform_roles from anon;
