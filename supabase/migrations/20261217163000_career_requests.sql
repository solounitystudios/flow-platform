-- Customer interest only. No payment, storage bucket or external messaging.
begin;
create table public.career_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id),
  package_id text not null,
  price_cents integer not null,
  consent_given boolean not null check (consent_given is true),
  target_role text not null check (char_length(btrim(target_role)) between 2 and 80 and target_role !~ '[[:cntrl:]@]'),
  created_at timestamptz not null default now(),
  status text not null default 'requested'
    check (status in ('requested','reviewing','preparing','delivered','closed')),
  document_text text check (char_length(document_text) between 1 and 100000),
  check ((status = 'delivered') = (document_text is not null)),
  check ((package_id,price_cents) in (('resume',4900),('letter',7900),('complete',14900)))
);
create unique index career_one_open on public.career_requests(customer_id)
  where status in ('requested','reviewing','preparing');
create index career_customer_history on public.career_requests(customer_id,created_at desc);

alter table public.career_requests enable row level security;
revoke all on public.career_requests from anon, authenticated, public;
-- Insert grant is intentionally deferred until a separate launch decision.
grant select
  on public.career_requests to authenticated;
create policy career_read_own on public.career_requests for select to authenticated
  using (customer_id = (select auth.uid()));
create policy career_request_own on public.career_requests for insert to authenticated
  with check (customer_id = (select auth.uid()) and status = 'requested' and document_text is null);
commit;
