-- REVIEW CANDIDATE ONLY. Do not apply to production or move into migrations
-- until the FLOW baseline and preview migration history are reconciled.
begin;

create table public.splitproof_commercial_owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.splitproof_commercial_prospects (
  owner_id uuid not null references public.splitproof_commercial_owners(user_id) on delete cascade,
  prospect_id text not null check (prospect_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$'),
  organization text not null check (char_length(btrim(organization)) between 1 and 200),
  organization_key text generated always as (lower(btrim(regexp_replace(normalize(organization, NFKC), '[[:space:]]+', ' ', 'g')))) stored,
  stage text not null default 'Research' check (stage in (
    'Research','Contact verified','Draft ready','Awaiting approval','Approved','Sent',
    'Replied','Discovery','Pilot','Customer','Declined','Do not contact','Archived'
  )),
  created_at timestamptz not null default now(),
  primary key (owner_id, prospect_id),
  unique (owner_id, organization_key)
);

alter table public.splitproof_commercial_owners enable row level security;
alter table public.splitproof_commercial_prospects enable row level security;

revoke all on public.splitproof_commercial_owners from public, anon, authenticated;
revoke all on public.splitproof_commercial_prospects from public, anon, authenticated;
grant select on public.splitproof_commercial_owners to authenticated;
grant select on public.splitproof_commercial_prospects to authenticated;
-- Only staging fields are writable. No client can approve, send, update or delete.
grant insert (owner_id, prospect_id, organization) on public.splitproof_commercial_prospects to authenticated;

create policy splitproof_owner_read on public.splitproof_commercial_owners
  for select to authenticated
  using ((select auth.uid()) = user_id and coalesce((select auth.jwt()->>'is_anonymous'), 'true') = 'false');

create policy splitproof_prospect_read on public.splitproof_commercial_prospects
  for select to authenticated
  using ((select auth.uid()) = owner_id and coalesce((select auth.jwt()->>'is_anonymous'), 'true') = 'false' and exists (
    select 1 from public.splitproof_commercial_owners o where o.user_id = owner_id
  ));

create policy splitproof_prospect_stage on public.splitproof_commercial_prospects
  for insert to authenticated
  with check ((select auth.uid()) = owner_id and coalesce((select auth.jwt()->>'is_anonymous'), 'true') = 'false' and stage = 'Research' and exists (
    select 1 from public.splitproof_commercial_owners o where o.user_id = owner_id
  ));

-- Owner provisioning is an explicit trusted database-admin operation.
-- No owner is provisioned by this candidate. No seed data is included.
commit;
