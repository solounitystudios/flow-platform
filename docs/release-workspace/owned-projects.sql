-- Isolated Release Workspace staging only. Runs after readiness.sql.
-- Apply transactionally; no grants on the creative_projects base table.
begin;
create schema flow_release_private;
revoke all on schema flow_release_private from public, anon, authenticated, service_role;
grant usage on schema flow_release_private to authenticated;

-- No caller-controlled owner ID. This schema is not a Data API exposed schema.
create function flow_release_private.owned_projects(p_id uuid default null)
returns table (id uuid, title text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.title
  from public.creative_projects p
  where p.owner_id = (select auth.uid())
    and ((select auth.jwt())->>'is_anonymous') is distinct from 'true'
    and (p_id is null or p.id = p_id)
  order by p.created_at desc, p.id
  limit 100
$$;
revoke all on function flow_release_private.owned_projects(uuid) from public, anon, authenticated, service_role;
grant execute on function flow_release_private.owned_projects(uuid) to authenticated;

-- Public schema is exposed; the public wrapper runs as the caller.
create function public.flow_list_release_projects_v1()
returns table (id uuid, title text)
language sql stable security invoker set search_path = ''
as $$ select p.id, p.title from flow_release_private.owned_projects() p $$;
revoke all on function public.flow_list_release_projects_v1() from public, anon, authenticated, service_role;
grant execute on function public.flow_list_release_projects_v1() to authenticated;

alter policy flow_dna_owner_read on public.flow_dna_recording_drafts
using (
  owner_id = (select auth.uid())
  and ((select auth.jwt())->>'is_anonymous') is distinct from 'true'
  and exists (select 1 from flow_release_private.owned_projects(project_id))
);
alter policy flow_dna_owner_create on public.flow_dna_recording_drafts
with check (
  owner_id = (select auth.uid())
  and ((select auth.jwt())->>'is_anonymous') is distinct from 'true'
  and exists (select 1 from flow_release_private.owned_projects(project_id))
);
commit;
