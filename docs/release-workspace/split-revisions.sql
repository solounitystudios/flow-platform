-- Apply only to the already isolated Release Workspace staging project, after readiness.sql.
begin;
create function public.flow_split_rows_valid_v1(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare lane text; item jsonb;
begin
  if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>22000 then return false; end if;
  if (select count(*) from jsonb_object_keys(p))<>2 then return false; end if;
  foreach lane in array array['composition','master'] loop
    if jsonb_typeof(p->lane) is distinct from 'array' then return false; end if;
    if jsonb_array_length(p->lane)>20 then return false; end if;
    for item in select value from jsonb_array_elements(p->lane) loop
      if jsonb_typeof(item) is distinct from 'object' then return false; end if;
      if (select count(*) from jsonb_object_keys(item))<>3
        or jsonb_typeof(item->'party') is distinct from 'string'
        or jsonb_typeof(item->'share') is distinct from 'string'
        or jsonb_typeof(item->'reference') is distinct from 'string'
        or char_length(item->>'party')>120 or char_length(item->>'share')>6
        or char_length(item->>'reference')>120
        or (item->>'reference' <> '' and item->>'reference' !~* '^[a-z][a-z0-9]{0,11}-[0-9]{1,12}$')
        or item->>'party' ~ '[[:cntrl:]]'
        or item->>'share' !~ '^[0-9.]*$'
        or btrim((item->>'party') || (item->>'share') || (item->>'reference'))='' then return false; end if;
    end loop;
  end loop;
  return jsonb_array_length(p->'composition')+jsonb_array_length(p->'master')>0;
end $$;
revoke all on function public.flow_split_rows_valid_v1(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.flow_split_rows_valid_v1(jsonb) to authenticated;
create table public.flow_release_split_revisions (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.flow_release_workspace_drafts(id) on delete cascade,
  owner_id uuid not null default auth.uid(),
  created_at timestamptz not null default statement_timestamp(),
  rows jsonb not null check(public.flow_split_rows_valid_v1(rows))
);
create index flow_release_split_revisions_owner_history on public.flow_release_split_revisions(owner_id,created_at desc,id);
create index flow_release_split_revisions_draft on public.flow_release_split_revisions(draft_id);
alter table public.flow_release_split_revisions enable row level security;
alter table public.flow_release_split_revisions force row level security;
revoke all on public.flow_release_split_revisions from public,anon,authenticated,service_role;
grant select on public.flow_release_split_revisions to authenticated;
grant insert(draft_id,rows) on public.flow_release_split_revisions to authenticated;
create policy flow_split_owner_read on public.flow_release_split_revisions for select to authenticated
using (owner_id=(select auth.uid()) and exists (
  select 1 from public.flow_release_workspace_drafts d where d.id=draft_id and d.owner_id=(select auth.uid())
));
create policy flow_split_owner_append on public.flow_release_split_revisions for insert to authenticated
with check (owner_id=(select auth.uid()) and exists (
  select 1 from public.flow_release_workspace_drafts d where d.id=draft_id and d.owner_id=(select auth.uid())
));
commit;
