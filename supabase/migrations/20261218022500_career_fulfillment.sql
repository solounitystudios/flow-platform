-- Apply only after career_requests. No operator assignments or activation here.
begin;
create table public.career_assignments (
  request_id uuid primary key references public.career_requests(id),
  operator_id uuid not null references auth.users(id)
);
create index career_by_operator on public.career_assignments(operator_id);
create table public.career_events (
  request_id uuid not null references public.career_requests(id),
  operator_id uuid not null,
  stage text not null,
  changed_at timestamptz not null default now(),
  primary key(request_id, stage)
);
alter table public.career_assignments enable row level security;
alter table public.career_events enable row level security;
revoke all on public.career_assignments, public.career_events from public, anon, authenticated;

-- No customer ID, contact details or delivered text in the operator queue.
create function public.career_queue()
returns table(request_id uuid, package_id text, target_role text, stage text)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.package_id, r.target_role, r.status
  from public.career_requests r
  join public.career_assignments a on a.request_id=r.id
  where public.is_flow_admin(true) and a.operator_id=auth.uid()
    and r.customer_id<>auth.uid() and r.status in ('requested','reviewing','preparing')
  order by r.created_at, r.id limit 50;
$$;

create function public.progress_career_request(
  p_request uuid, p_expected text, p_next text, p_document text default null
) returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if public.is_flow_admin(true) is not true then return false; end if;
  if (p_expected,p_next) not in (
    ('requested','reviewing'),('reviewing','preparing'),('preparing','delivered'),
    ('requested','closed'),('reviewing','closed'),('preparing','closed')
  ) or p_expected is null or p_next is null then return false; end if;
  if p_next='delivered' then
    if p_document is null or p_document !~ '[^[:space:]]'
       or length(p_document)>100000 then return false; end if;
  elsif p_document is not null then return false;
  end if;

  perform 1 from public.career_assignments
    where request_id=p_request and operator_id=auth.uid() for update;
  if not found then return false; end if;
  update public.career_requests set status=p_next, document_text=p_document
    where id=p_request and status=p_expected and customer_id<>auth.uid() and consent_given;
  if not found then return false; end if;
  insert into public.career_events(request_id,operator_id,stage) values(p_request,auth.uid(),p_next);
  return true;
end;
$$;

-- Grant execution only in a reviewed environment. UI flags do not authorize RPCs.
revoke all on function public.career_queue() from public,anon,authenticated;
revoke all on function public.progress_career_request(uuid,text,text,text) from public,anon,authenticated;
commit;
