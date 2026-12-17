-- Preserve the optimized identity lookup and the original symmetric block rule.
-- PostgreSQL applies restrictive policies in addition to the public read policy.
-- Fail closed if this policy cannot be created. No changes to rows or grants.
begin;
drop policy if exists profiles_block_restrict on public.profiles;
create policy profiles_block_restrict on public.profiles as restrictive for select
  using ((select auth.uid()) = id or not public.is_blocked_between((select auth.uid()), id));
commit;
