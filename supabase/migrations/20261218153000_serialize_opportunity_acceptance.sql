-- Serialize competing admissions before trg_enforce_application_lifecycle
-- counts accepted and completed rows. Keep its authorization checks intact.
begin;
create function public.lock_opportunity_admission()
returns trigger
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  current_status text;
begin
  if tg_op = 'UPDATE' then
    if new.opportunity_id is distinct from old.opportunity_id
       or new.applicant_id is distinct from old.applicant_id then
      raise exception 'Application participants cannot be changed.';
    end if;
    if old.status = new.status then return new; end if;
  end if;
  if new.status is distinct from 'accepted' then return new; end if;
  -- A repeatable-read snapshot cannot see intervening admissions after waiting.
  if current_setting('transaction_isolation') = 'repeatable read' then
    raise exception 'Use read committed for admissions.';
  end if;
  select status into current_status from public.opportunities
    where id = new.opportunity_id for no key update;
  if current_status is distinct from 'open' then
    raise exception 'This opportunity is no longer open.';
  end if;
  return new;
end;
$$;
revoke execute on function public.lock_opportunity_admission() from public, anon, authenticated;
create trigger trg_admission_lock before insert or update on public.applications
  for each row execute function public.lock_opportunity_admission();
commit;
