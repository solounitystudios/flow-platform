-- Stage-only, after private-recording-draft.sql. No public Passport changes.
begin;
create function public.flow_release_checks_valid_v1(c jsonb) returns boolean
language sql immutable set search_path = '' as $$
select case when jsonb_typeof(c) is distinct from 'object' or pg_column_size(c)>2048 then false
else (select count(*) from jsonb_each_text(c))=8
  and not exists (
     select 1 from jsonb_each_text(c)
     where key not in ('metadata','audio','disclosure','composition','master','permissions','artwork','policy')
       or value is null or value not in ('unknown','pass','fail')
  ) end
$$;
revoke all on function public.flow_release_checks_valid_v1(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.flow_release_checks_valid_v1(jsonb) to authenticated;

create table public.flow_release_workspace_drafts (
  id uuid primary key default gen_random_uuid(),
  dna_id uuid not null references public.flow_dna_recording_drafts(id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default statement_timestamp(),
  checks jsonb not null check (public.flow_release_checks_valid_v1(checks)),
  unique(dna_id, owner_id, checks)
);
alter table public.flow_release_workspace_drafts enable row level security;
alter table public.flow_release_workspace_drafts force row level security;
revoke all on public.flow_release_workspace_drafts from public,anon,authenticated,service_role;
grant select on public.flow_release_workspace_drafts to authenticated;
grant insert(dna_id,checks) on public.flow_release_workspace_drafts to authenticated;
create policy flow_release_owner_read on public.flow_release_workspace_drafts for select to authenticated
 using (owner_id=(select auth.uid()) and exists (
   select 1 from public.flow_dna_recording_drafts d where d.id=dna_id and d.owner_id=(select auth.uid())));
create policy flow_release_owner_insert on public.flow_release_workspace_drafts for insert to authenticated
 with check (owner_id=(select auth.uid()) and exists (
   select 1 from public.flow_dna_recording_drafts d where d.id=dna_id and d.owner_id=(select auth.uid())));
create function public.flow_save_release_draft_v1(p_project uuid, p_packet jsonb, p_checks jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare source_id uuid; result_id uuid;
begin
  if not public.flow_release_checks_valid_v1(p_checks) then raise exception using errcode='22023',message='Invalid release checklist'; end if;
  source_id := public.flow_import_dna_draft_v1(p_project,p_packet);
  insert into public.flow_release_workspace_drafts(dna_id,checks) values (source_id,p_checks)
    on conflict(dna_id,owner_id,checks) do nothing returning id into result_id;
  if result_id is null then
    select id into result_id from public.flow_release_workspace_drafts
    where dna_id=source_id and owner_id=(select auth.uid()) and checks=p_checks;
  end if;
  if result_id is null then raise exception using errcode='42501',message='Draft unavailable'; end if;
  return result_id;
end $$;
revoke all on function public.flow_save_release_draft_v1(uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.flow_save_release_draft_v1(uuid,jsonb,jsonb) to authenticated;
commit;
