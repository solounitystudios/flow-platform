-- New profiles begin private. This deliberately does not update existing rows.
alter table public.profiles alter column public_passport set default false;

-- Preserve the view/column contract for existing consumers while withholding
-- earnings from every non-owner, including signed-out callers and admins.
-- Keep the established owner/public/admin and blocked-pair visibility rules.
create or replace view public.passport_summary as
select p.id,
 p.username,
 p.full_name,
 p.city,
 p.state,
 p.available_now,
 p.reliability_score,
 p.flow_points,
 (select count(*) from public.applications a where a.applicant_id=p.id and a.status='completed') as gigs_completed,
 (select count(*) from public.profile_skills ps where ps.profile_id=p.id and ps.verified=true) as skills_verified,
 (select count(*) from public.event_attendance ea where ea.profile_id=p.id and ea.status='attended') as events_attended,
 (select count(*) from public.recommendations r where r.recipient_id=p.id) as recommendations,
 case when p.id = (select auth.uid()) then coalesce((
   select sum(l.amount_cents) from public.flow_ledger l
   where l.profile_id = p.id and l.entry_type = 'earning'
 ), 0) else null end as earned_cents
from public.profiles p
where (
  p.public_passport = true
  or p.id = (select auth.uid())
  or public.is_flow_admin(false)
)
and not public.is_blocked_between(p.id, (select auth.uid()));

comment on view public.passport_summary is
 'Passport stats with explicit row visibility and block checks. Earnings are populated only for the Passport owner.';
