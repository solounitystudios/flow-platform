-- Proposed staging-only slice. No changes to the public passport or storage.
begin;
create function public.flow_dna_scores_v1(items jsonb) returns jsonb
language plpgsql immutable strict set search_path = '' as $$
declare
 work_weight int := 0; work_unknown int := 0; work_evidence int := 0; work_ai numeric := 0;
 rec_weight int := 0; rec_unknown int := 0; rec_evidence int := 0; rec_ai numeric := 0;
 weight int; k text; part jsonb; flag boolean; num numeric; unk int; e int; out jsonb := '{}'::jsonb; label text;
begin
 if jsonb_typeof(items) is distinct from 'object' or pg_column_size(items)>4096 then
   raise exception using errcode='22023',message='Invalid declaration roles';
 end if;
 if (select count(*) from jsonb_object_keys(items))<>8 then
   raise exception using errcode='22023',message='Expected all eight declaration roles';
 end if;
 for k, weight in select * from (values ('composer',20),('lyricist',15),('producer',18),('performer',15),('instruments',10),('recording',8),('mix',10),('master',4)) as v(k,w) loop
   if jsonb_typeof(items->k) is distinct from 'object' then raise exception using errcode='22023',message='Invalid role'; end if;
   if (select count(*) from jsonb_object_keys(items->k))<>2 or jsonb_typeof(items->k->'evidence') is distinct from 'boolean' then
      raise exception using errcode='22023',message='Invalid role evidence';
   end if;
   part := items->k->'input'; flag := (items->k->>'evidence')::boolean;
   if part is null then raise exception using errcode='22023',message='Missing role input'; end if;
   if part='"na"'::jsonb or part='null'::jsonb then
     if flag then raise exception using errcode='22023',message='No declaration for evidence'; end if;
     if part='"na"'::jsonb then continue; end if;
     unk := weight; num:=0;
   elsif jsonb_typeof(part)='number' then
     num := (part #>> '{}')::numeric;
     if num<0 or num>100 then raise exception using errcode='22023',message='Out of range participation'; end if;
     unk:=0;
   else
     raise exception using errcode='22023',message='Invalid participation';
   end if;
   e:=case when flag then weight else 0 end;
   if k in ('composer','lyricist') then
      work_weight:=work_weight+weight; work_unknown:=work_unknown+unk; work_evidence:=work_evidence+e; work_ai:=work_ai+num*weight;
   else
      rec_weight:=rec_weight+weight; rec_unknown:=rec_unknown+unk; rec_evidence:=rec_evidence+e; rec_ai:=rec_ai+num*weight;
   end if;
 end loop;
 for label,weight,unk,e,num in select * from (values
   ('work',work_weight,work_unknown,work_evidence,work_ai),('recording',rec_weight,rec_unknown,rec_evidence,rec_ai),
   ('overall',work_weight+rec_weight,work_unknown+rec_unknown,work_evidence+rec_evidence,work_ai+rec_ai)
 ) as v(l,w,u,e,n) loop
   out:=out||jsonb_build_object(label,case when weight=0 then null else jsonb_build_object(
     'min',num/weight,'max',(num+100*unk)/weight,
     'human',(100*(weight-unk)-num)/weight,'unknown',100.0*unk/weight,
     'declarationCoverage',100.0*(weight-unk)/weight,'evidenceCoverage',100.0*e/weight,
     'point',case when unk=0 then num/weight else null end) end);
 end loop;
 return out;
end $$;
revoke all on function public.flow_dna_scores_v1(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.flow_dna_scores_v1(jsonb) to authenticated;

create table public.flow_dna_recording_drafts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.creative_projects(id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default statement_timestamp(),
  profile_version text not null default 'ai1-dna-aam-reference-2026-09-v1',
  source_status text not null check (source_status='self-declared-private-draft'),
  role_inputs jsonb not null,
  scores jsonb generated always as (public.flow_dna_scores_v1(role_inputs)) stored,
  unique (project_id,owner_id,role_inputs)
);
alter table public.flow_dna_recording_drafts enable row level security;
alter table public.flow_dna_recording_drafts force row level security;
revoke all on public.flow_dna_recording_drafts from public,anon,authenticated,service_role;
grant select on public.flow_dna_recording_drafts to authenticated;
grant insert (project_id,source_status,role_inputs) on public.flow_dna_recording_drafts to authenticated;
create policy flow_dna_owner_read on public.flow_dna_recording_drafts for select to authenticated
using (owner_id=(select auth.uid()) and ((select auth.jwt())->>'is_anonymous') is distinct from 'true'
 and exists (select 1 from public.creative_projects p where p.id=project_id and p.owner_id=(select auth.uid())));
create policy flow_dna_owner_create on public.flow_dna_recording_drafts for insert to authenticated
with check (owner_id=(select auth.uid()) and ((select auth.jwt())->>'is_anonymous') is distinct from 'true'
 and exists (select 1 from public.creative_projects p where p.id=project_id and p.owner_id=(select auth.uid())));

create function public.flow_import_dna_draft_v1(target_project uuid, packet jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare normalized jsonb := '{}'::jsonb; row jsonb; k text; saved uuid;
begin
 if packet is null or jsonb_typeof(packet) is distinct from 'object' or pg_column_size(packet)>16000
  or packet->>'format' is distinct from 'ai1-creator-declaration/1'
  or packet->>'status' is distinct from 'self-declared-private-draft'
  or packet->>'profile' is distinct from 'ai1-dna-aam-reference-2026-09-v1'
  or jsonb_typeof(packet->'roles') is distinct from 'array'
 then raise exception using errcode='22023',message='Unsupported private declaration packet'; end if;
 if jsonb_array_length(packet->'roles')<>8 then raise exception using errcode='22023',message='Expected eight roles'; end if;
 for row in select value from jsonb_array_elements(packet->'roles') loop
  k:=row->>'id';
  if k is null or normalized?k or not (row?'aiParticipationPercent') or not (row?'evidenceNoted') then
    raise exception using errcode='22023',message='Invalid or duplicate role';
  end if;
  normalized := normalized||jsonb_build_object(k,jsonb_build_object('input',row->'aiParticipationPercent','evidence',row->'evidenceNoted'));
 end loop;
 insert into public.flow_dna_recording_drafts (project_id,source_status,role_inputs)
  values (target_project,'self-declared-private-draft',normalized)
  on conflict (project_id,owner_id,role_inputs) do nothing returning id into saved;
 if saved is null then
   select d.id into saved from public.flow_dna_recording_drafts d
     where d.project_id=target_project and d.owner_id=(select auth.uid()) and d.role_inputs=normalized;
 end if;
 if saved is null then raise exception using errcode='42501',message='Draft not accessible'; end if;
 return saved;
end $$;
revoke all on function public.flow_import_dna_draft_v1(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.flow_import_dna_draft_v1(uuid,jsonb) to authenticated;
commit;
