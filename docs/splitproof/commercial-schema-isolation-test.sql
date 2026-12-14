\set ON_ERROR_STOP on
-- Execute ONLY against a fresh disposable PostgreSQL database, not FLOW.
-- Minimal Supabase auth-role contract for testing CRM SQL in isolation.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;
grant usage on schema auth to anon, authenticated;
\ir commercial-schema-candidate.sql

insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003');
insert into public.splitproof_commercial_owners(user_id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002');

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"is_anonymous":false}',true);
insert into public.splitproof_commercial_prospects(owner_id,prospect_id,organization)
values ('00000000-0000-4000-8000-000000000001','SP-1','Example');
do $test$
begin
 if (select count(*) from public.splitproof_commercial_owners) <> 1 then raise exception 'owner isolation failed'; end if;
 if (select count(*) from public.splitproof_commercial_prospects where stage='Research') <> 1 then raise exception 'initial stage failed'; end if;
 begin
   insert into public.splitproof_commercial_prospects(owner_id,prospect_id,organization)
   values ('00000000-0000-4000-8000-000000000002','SP-2','Other');
   raise exception 'cross-owner insert allowed';
 exception when insufficient_privilege then null; end;
 begin
   insert into public.splitproof_commercial_prospects(owner_id,prospect_id,organization)
   values ('00000000-0000-4000-8000-000000000001','SP-2','  EXAMPLE  ');
   raise exception 'duplicate allowed';
 exception when unique_violation then null; end;
 begin
   update public.splitproof_commercial_prospects set stage='Approved';
   raise exception 'unauthorized update allowed';
 exception when insufficient_privilege then null; end;
 begin
   insert into public.splitproof_commercial_prospects(owner_id,prospect_id,organization,stage)
   values ('00000000-0000-4000-8000-000000000001','SP-3','Test','Approved');
   raise exception 'unauthorized stage insert allowed';
 exception when insufficient_privilege then null; end;
end $test$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $test$
begin
 if (select count(*) from public.splitproof_commercial_prospects) <> 0 then raise exception 'cross-owner read allowed'; end if;
end $test$;
insert into public.splitproof_commercial_prospects(owner_id,prospect_id,organization)
values ('00000000-0000-4000-8000-000000000002','SP-1','Example');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
do $test$
begin
 if (select count(*) from public.splitproof_commercial_prospects) <> 0 then raise exception 'non-owner read allowed'; end if;
 begin
   insert into public.splitproof_commercial_prospects(owner_id,prospect_id,organization)
   values ('00000000-0000-4000-8000-000000000003','SP-3','Test');
   raise exception 'non-owner insert allowed';
 exception when insufficient_privilege then null; end;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"is_anonymous":true}',true);
do $test$
begin
 if (select count(*) from public.splitproof_commercial_prospects) <> 0 then raise exception 'anonymous session read allowed'; end if;
end $test$;
set local role anon;
do $test$
begin
 begin
   perform * from public.splitproof_commercial_prospects;
   raise exception 'anon read allowed';
 exception when insufficient_privilege then null; end;
end $test$;
rollback;
select 'CRM isolation assertions passed' as result;
