"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getRequestOrigin, isSafeInternalPath } from "@/lib/url";
import { getOrganizationByOwner } from "@/lib/data/organization";
import { getEventForLinking } from "@/lib/data/events";
import { getActivityForManage, getEventForActivityLinking } from "@/lib/data/activities";
import { canAttributeToOrganization, canLinkOpportunityToEvent, canManageActivity, canLinkActivityToOrganization, canLinkActivityToEvent } from "@/lib/authz";
import type { CheckInResult, RedeemResult, ConnectionRpcResult, ConversationRpcResult, MessageRpcResult } from "@/lib/database.types";

export interface ActionState {
  error?: string;
  success?: boolean;
  needsEmailConfirmation?: boolean;
}

export async function signUpAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();
  const username = String(formData.get("username") ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");

  const rawNext = String(formData.get("next") ?? "");
  const next = isSafeInternalPath(rawNext) ? rawNext : null;

  if (!email || !password || !fullName) {
    return { error: "Fill in your name, email, and password to continue." };
  }
  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }

  const supabase = await createClient();
  const origin = await getRequestOrigin();
  const callbackUrl = next ? `${origin}/auth/callback?next=${encodeURIComponent(next)}` : `${origin}/auth/callback`;
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, username: username || undefined },
      emailRedirectTo: callbackUrl,
    },
  });

  if (error) return { error: error.message };

  // If email confirmation is required, signUp succeeds but returns no session —
  // there's nothing to redirect into yet, so tell the user to check their inbox.
  if (!data.session) return { success: true, needsEmailConfirmation: true };

  redirect(next ?? "/onboarding");
}

export async function signInAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const rawNext = String(formData.get("next") ?? "");
  const next = isSafeInternalPath(rawNext) ? rawNext : "/dashboard";

  if (!email || !password) {
    return { error: "Enter your email and password." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Confirm your email first — check your inbox for the link we sent." };
    }
    return { error: "Incorrect email or password." };
  }

  redirect(next);
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function completeOnboardingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired. Please log in again." };

  const city = String(formData.get("city") ?? "Buffalo");
  const state = String(formData.get("state") ?? "NY");
  const bio = String(formData.get("bio") ?? "");
  const skillIds = formData.getAll("skills").map(String);

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ city, state, bio, updated_at: new Date().toISOString() })
    .eq("id", user.id);

  if (profileError) return { error: profileError.message };

  if (skillIds.length > 0) {
    const rows = skillIds.map((skill_id) => ({ profile_id: user.id, skill_id }));
    const { error: skillsError } = await supabase.from("profile_skills").upsert(rows, { onConflict: "profile_id,skill_id" });
    if (skillsError) return { error: skillsError.message };
  }

  redirect("/dashboard");
}

export async function updateProfileAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired. Please log in again." };

  const full_name = String(formData.get("full_name") ?? "");
  const username = String(formData.get("username") ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
  const city = String(formData.get("city") ?? "");
  const state = String(formData.get("state") ?? "");
  const bio = String(formData.get("bio") ?? "");
  const available_now = formData.get("available_now") === "on";

  const { error } = await supabase
    .from("profiles")
    .update({ full_name, username: username || null, city, state, bio, available_now, updated_at: new Date().toISOString() })
    .eq("id", user.id);

  if (error) return { error: error.message.includes("duplicate") ? "That username is taken." : error.message };

  revalidatePath("/settings");
  revalidatePath("/passport");
  revalidatePath("/profile");
  return { success: true };
}

export async function createOrganizationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired. Please log in again." };

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "");
  const city = String(formData.get("city") ?? "Buffalo");
  const state = String(formData.get("state") ?? "NY");

  if (!name) return { error: "Give your business a name." };

  const { error } = await supabase.from("organizations").insert({ owner_id: user.id, name, description, city, state });
  if (error) return { error: error.message };

  revalidatePath("/business");
  return {};
}

const LOCATION_VISIBILITY_VALUES = ["exact", "approximate", "hidden", "remote"] as const;

/**
 * Owner-only. Never touches lat/lng itself — this only changes how much of
 * the organization's *existing* coordinates (if any) are shown publicly.
 * `orgs_owner_manage` RLS (auth.uid() = owner_id) independently enforces
 * the same ownership check — defense-in-depth, not the only guard, per
 * this repo's convention. The public read path (organizations_public,
 * supabase/migrations/20260820163442_organization_location_privacy.sql)
 * is what actually redacts lat/lng based on this value.
 */
export async function setOrganizationLocationVisibilityAction(organizationId: string, visibility: (typeof LOCATION_VISIBILITY_VALUES)[number]): Promise<{ error?: string }> {
  if (!LOCATION_VISIBILITY_VALUES.includes(visibility)) return { error: "Choose a valid location setting." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired. Please log in again." };

  const { error } = await supabase.from("organizations").update({ location_visibility: visibility }).eq("id", organizationId).eq("owner_id", user.id);
  if (error) return { error: "Something went wrong. Try again." };

  revalidatePath("/business");
  revalidatePath(`/o/${organizationId}`);
  return {};
}

export async function createOpportunityAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired. Please log in again." };

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "");
  const opportunity_type = String(formData.get("opportunity_type") ?? "gig");
  const city = String(formData.get("city") ?? "Buffalo");
  const state = String(formData.get("state") ?? "NY");
  const location_name = String(formData.get("location_name") ?? "");
  const organization_id = String(formData.get("organization_id") ?? "") || null;
  const slots = Number(formData.get("slots") ?? 1);
  const payDollars = formData.get("pay_dollars");
  const pay_cents = payDollars ? Math.round(Number(payDollars) * 100) : null;
  const starts_at = formData.get("starts_at") ? new Date(String(formData.get("starts_at"))).toISOString() : null;
  const category = String(formData.get("category") ?? "") || null;
  const is_remote = formData.get("is_remote") === "on";
  const instant_book = formData.get("instant_book") === "on";
  const event_id = String(formData.get("event_id") ?? "") || null;

  if (!title) return { error: "Give the opportunity a title." };

  // FLOW-SEC-001: never trust a client-supplied organization_id — a Server
  // Action is directly POST-able regardless of what the rendered form
  // pre-fills. Only the organization's owner may attribute a posting to it
  // (member posting rights are intentionally deferred, not granted here);
  // the `opportunities_creator_manage` RLS policy enforces the identical
  // rule independently, so this is defense-in-depth, not the only guard.
  if (organization_id) {
    const org = await getOrganizationByOwner(user.id);
    if (!canAttributeToOrganization(org?.id ?? null, organization_id)) return { error: "You can only post on behalf of a business you own." };
  }

  // FLOW-SEC-002 (Batch A: Event Team Builder): never trust a
  // client-supplied event_id either, for the same reason as above — a
  // Server Action is directly POST-able regardless of what the rendered
  // form/picker offered. Independently re-fetch the event server-side and
  // re-check organization integrity with canLinkOpportunityToEvent; the UI
  // only ever shows eligible same-organization events, but that's not the
  // enforcement boundary.
  if (event_id) {
    const event = await getEventForLinking(event_id);
    if (!canLinkOpportunityToEvent(event, organization_id, user.id)) {
      return { error: "You can only link an opportunity to an event owned by the same organization." };
    }
  }

  const { error } = await supabase.from("opportunities").insert({
    created_by: user.id,
    organization_id,
    title,
    description,
    opportunity_type,
    city,
    state,
    location_name,
    slots: Number.isFinite(slots) && slots > 0 ? slots : 1,
    pay_cents,
    starts_at,
    status: "open",
    category,
    is_remote,
    instant_book,
    event_id,
  });

  if (error) return { error: error.message };

  revalidatePath("/business");
  redirect("/business");
}

export async function updateOpportunityStatusAction(id: string, status: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase.from("opportunities").update({ status }).eq("id", id).eq("created_by", user.id);
  revalidatePath("/business");
}

export async function togglePassportVisibilityAction(isPublic: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase.from("profiles").update({ public_passport: isPublic }).eq("id", user.id);
  revalidatePath("/passport");
  revalidatePath("/p", "layout");
}

export async function addProfileSkillAction(skillId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !skillId) return;

  await supabase.from("profile_skills").upsert({ profile_id: user.id, skill_id: skillId }, { onConflict: "profile_id,skill_id" });
  await supabase.rpc("evaluate_achievements", { p_profile_id: user.id });
  revalidatePath("/settings");
  revalidatePath("/passport");
}

export async function removeProfileSkillAction(skillId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase.from("profile_skills").delete().eq("profile_id", user.id).eq("skill_id", skillId);
  revalidatePath("/settings");
  revalidatePath("/passport");
}

export async function toggleAvailableNowAction(available: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase.from("profiles").update({ available_now: available }).eq("id", user.id);
  revalidatePath("/dashboard");
  revalidatePath("/passport");
}

// ── Opportunity lifecycle ──────────────────────────────────────────────
// These map directly onto the applications state machine enforced in the
// database (enforce_application_lifecycle trigger). RLS decides which rows
// you can touch; that trigger decides which transitions are legal — an error
// raised there (e.g. "This opportunity is already full.") comes straight
// back through error.message.

export interface LifecycleResult {
  error?: string;
}

export async function applyToOpportunityAction(opportunityId: string): Promise<{ applicationId: string } | { error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Log in to apply." };

  const { data, error } = await supabase
    .from("applications")
    .insert({ opportunity_id: opportunityId, applicant_id: user.id })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { error: "You've already applied to this opportunity." };
    return { error: "Could not submit your application. Refresh and try again." };
  }

  revalidatePath(`/gigs/${opportunityId}`);
  revalidatePath("/applications");
  return { applicationId: data.id };
}

export async function claimOpportunityAction(opportunityId: string): Promise<LifecycleResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Log in to claim this opportunity." };

  const { error } = await supabase.from("applications").insert({ opportunity_id: opportunityId, applicant_id: user.id, status: "accepted" });
  if (error) {
    if (error.code === "23505") return { error: "You've already applied to this opportunity." };
    return { error: error.message };
  }

  revalidatePath(`/gigs/${opportunityId}`);
  revalidatePath("/work");
  revalidatePath("/applications");
  return {};
}

export async function withdrawApplicationAction(applicationId: string): Promise<LifecycleResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Log in to withdraw your application." };

  const { data, error } = await supabase
    .from("applications")
    .update({ status: "withdrawn" })
    .eq("id", applicationId)
    .eq("applicant_id", user.id)
    .eq("status", "pending")
    .select("opportunity_id")
    .maybeSingle();
  if (error || !data) {
    return { error: "Could not withdraw this application. Refresh to check its status." };
  }

  revalidatePath(`/gigs/${data.opportunity_id}`);
  revalidatePath("/applications");
  return {};
}

// Keep the expected source state in the UPDATE so a concurrent withdrawal
// or another employer decision cannot produce a false success.
async function changeApplicantStatus(
  applicationId: string,
  opportunityId: string,
  next: "accepted" | "rejected" | "completed" | "no_show",
): Promise<LifecycleResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Log in to manage applicants." };

  const { data: owned, error: ownerError } = await supabase
    .from("opportunities")
    .select("id")
    .eq("id", opportunityId)
    .eq("created_by", user.id)
    .maybeSingle();
  if (ownerError || !owned) return { error: "You cannot manage this opportunity." };

  const expected = next === "accepted" || next === "rejected" ? "pending" : "accepted";
  const { data, error } = await supabase
    .from("applications")
    .update({ status: next })
    .eq("id", applicationId)
    .eq("opportunity_id", owned.id)
    .eq("status", expected)
    .select("id, status")
    .maybeSingle();
  if (error || !data || data.id !== applicationId || data.status !== next) {
    return { error: "Could not update this application. Refresh to check its status and available slots." };
  }

  revalidatePath(`/business/opportunities/${owned.id}`);
  revalidatePath("/business");
  return {};
}

export async function acceptApplicantAction(applicationId: string, opportunityId: string): Promise<LifecycleResult> {
  return changeApplicantStatus(applicationId, opportunityId, "accepted");
}

export async function rejectApplicantAction(applicationId: string, opportunityId: string): Promise<LifecycleResult> {
  return changeApplicantStatus(applicationId, opportunityId, "rejected");
}

export async function markCompletedAction(applicationId: string, opportunityId: string): Promise<LifecycleResult> {
  return changeApplicantStatus(applicationId, opportunityId, "completed");
}

export async function markNoShowAction(applicationId: string, opportunityId: string): Promise<LifecycleResult> {
  return changeApplicantStatus(applicationId, opportunityId, "no_show");
}

export async function cancelAcceptedApplicationAction(applicationId: string): Promise<LifecycleResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("applications").update({ status: "cancelled" }).eq("id", applicationId);
  if (error) return { error: error.message };

  revalidatePath("/work");
  revalidatePath("/business");
  return {};
}

export async function acknowledgeCompletionAction(applicationId: string): Promise<LifecycleResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("applications").update({ worker_ack_at: new Date().toISOString() }).eq("id", applicationId);
  if (error) return { error: error.message };

  revalidatePath("/work");
  return {};
}

export async function leaveRecommendationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired. Please log in again." };

  const recipient_id = String(formData.get("recipient_id") ?? "");
  const opportunity_id = String(formData.get("opportunity_id") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  const ratingRaw = String(formData.get("rating") ?? "");
  const rating = ratingRaw ? Number(ratingRaw) : null;
  const skills_demonstrated = formData.getAll("skills_demonstrated").map(String).filter(Boolean);

  if (!body || body.length < 10) return { error: "Write at least a sentence or two." };

  const { error } = await supabase.from("recommendations").insert({
    author_id: user.id,
    recipient_id,
    opportunity_id,
    body,
    rating,
    skills_demonstrated: skills_demonstrated.length > 0 ? skills_demonstrated : null,
  });

  if (error) {
    if (error.code === "42501" || error.message.toLowerCase().includes("row-level security")) {
      return { error: "You can only recommend someone you've actually hired and marked as completed." };
    }
    return { error: error.message };
  }

  revalidatePath(`/business/opportunities/${opportunity_id}`);
  return { success: true };
}

export async function markNotificationReadAction(notificationId: string) {
  const supabase = await createClient();
  await supabase.from("notifications").update({ read: true }).eq("id", notificationId);
  revalidatePath("/notifications");
}

export async function markAllNotificationsReadAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase.from("notifications").update({ read: true }).eq("profile_id", user.id).eq("read", false);
  revalidatePath("/notifications");
}

// ── Events & tickets ────────────────────────────────────────────────────

export interface RegisterResult extends LifecycleResult {
  attendanceId?: string;
}

/**
 * Registers for an event, or reactivates a previously cancelled
 * registration for the same event — exactly one event_attendance row can
 * ever exist per (event_id, profile_id), so this upserts on that key
 * instead of inserting. checkin_code below is a placeholder only, required
 * by the column's NOT NULL constraint on a fresh insert; it is never the
 * value actually stored. enforce_attendance_lifecycle (the BEFORE INSERT/
 * UPDATE trigger) fully owns checkin_code/price_cents on every accepted
 * transition, and its same-status no-op branch returns OLD unchanged, so
 * an idempotent repeat tap can't leak this placeholder into a real row.
 */
export async function registerForEventAction(eventId: string): Promise<RegisterResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Log in to register for this event." };

  const { data, error } = await supabase
    .from("event_attendance")
    .upsert({ event_id: eventId, profile_id: user.id, status: "registered", checkin_code: "" }, { onConflict: "event_id,profile_id" })
    .select("id")
    .single();

  if (error) return { error: sanitizeDbError("events", error) };

  revalidatePath(`/events/${eventId}`);
  revalidatePath("/tickets");
  return { attendanceId: data.id };
}

export async function cancelEventRegistrationAction(attendanceId: string): Promise<LifecycleResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("event_attendance").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", attendanceId);
  if (error) return { error: sanitizeDbError("events", error) };

  revalidatePath("/tickets");
  return {};
}

export interface CheckInActionResult {
  error?: string;
  result?: CheckInResult;
}

export async function checkInByCodeAction(eventId: string, code: string): Promise<CheckInActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_in_ticket", { p_event_id: eventId, p_checkin_code: code, p_method: "code" });
  if (error) return { error: sanitizeDbError("events", error) };

  revalidatePath(`/business/events/${eventId}`);
  return { result: data as unknown as CheckInResult };
}

export async function checkInByProfileAction(eventId: string, profileId: string): Promise<CheckInActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_in_ticket", { p_event_id: eventId, p_profile_id: profileId, p_method: "manual" });
  if (error) return { error: sanitizeDbError("events", error) };

  revalidatePath(`/business/events/${eventId}`);
  return { result: data as unknown as CheckInResult };
}

export async function markNoShowEventAction(eventId: string, profileId: string): Promise<CheckInActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mark_no_show", { p_event_id: eventId, p_profile_id: profileId });
  if (error) return { error: sanitizeDbError("events", error) };

  revalidatePath(`/business/events/${eventId}`);
  return { result: data as unknown as CheckInResult };
}

export async function createEventAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired. Please log in again." };

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "");
  const category = String(formData.get("category") ?? "") || null;
  const organization_id = String(formData.get("organization_id") ?? "") || null;
  const venue = String(formData.get("venue") ?? "") || null;
  const address = String(formData.get("address") ?? "") || null;
  const city = String(formData.get("city") ?? "Buffalo");
  const state = String(formData.get("state") ?? "NY");
  const capacityRaw = formData.get("capacity");
  const capacity = capacityRaw ? Number(capacityRaw) : null;
  const priceDollars = formData.get("ticket_price_dollars");
  const ticket_price_cents = priceDollars ? Math.round(Number(priceDollars) * 100) : 0;
  const starts_at = formData.get("starts_at") ? new Date(String(formData.get("starts_at"))).toISOString() : null;
  const ends_at = formData.get("ends_at") ? new Date(String(formData.get("ends_at"))).toISOString() : null;

  if (!title) return { error: "Give the event a title." };
  if (!starts_at) return { error: "Set a start date and time." };

  // FLOW-SEC-001: same rule and same reasoning as createOpportunityAction
  // above — never trust a client-supplied organization_id; only the
  // organization's owner may attribute an event to it. The
  // `events_creator_manage` RLS policy enforces this independently.
  if (organization_id) {
    const org = await getOrganizationByOwner(user.id);
    if (!canAttributeToOrganization(org?.id ?? null, organization_id)) return { error: "You can only host an event on behalf of a business you own." };
  }

  const { error } = await supabase.from("events").insert({
    created_by: user.id,
    organization_id,
    title,
    description,
    category,
    venue,
    address,
    city,
    state,
    capacity: capacity && capacity > 0 ? capacity : null,
    ticket_price_cents,
    is_paid: ticket_price_cents > 0,
    starts_at,
    ends_at,
    status: "published",
  });

  if (error) return { error: sanitizeDbError("events", error) };

  revalidatePath("/business");
  revalidatePath("/events");
  redirect("/business");
}

export async function updateEventStatusAction(id: string, status: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase.from("events").update({ status }).eq("id", id).eq("created_by", user.id);
  revalidatePath("/business");
  revalidatePath(`/business/events/${id}`);
  revalidatePath("/events");
}

// ── Activities ──────────────────────────────────────────────────────────
// Activities V1, PR A (foundation). Owned by activities-participation — see
// .claude/agents/activities-participation.md and
// supabase/migrations/20260826020000_activities_foundation.sql.

export async function createActivityAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired. Please log in again." };

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "");
  const activity_type = String(formData.get("activity_type") ?? "workshop");
  const organization_id = String(formData.get("organization_id") ?? "") || null;
  const event_id = String(formData.get("event_id") ?? "") || null;
  const venue = String(formData.get("venue") ?? "") || null;
  const address = String(formData.get("address") ?? "") || null;
  const city = String(formData.get("city") ?? "Buffalo");
  const state = String(formData.get("state") ?? "NY");
  const capacityRaw = formData.get("capacity");
  const capacity = capacityRaw ? Number(capacityRaw) : null;
  const starts_at = formData.get("starts_at") ? new Date(String(formData.get("starts_at"))).toISOString() : null;
  const ends_at = formData.get("ends_at") ? new Date(String(formData.get("ends_at"))).toISOString() : null;

  if (!title) return { error: "Give the activity a title." };

  // Mirrors createOpportunityAction/createEventAction's FLOW-SEC-001 check
  // exactly (lib/authz.ts canLinkActivityToOrganization is
  // canAttributeToOrganization under an Activities-specific name) — never
  // trust a client-supplied organization_id; only the organization's owner
  // may attribute an activity to it. activities_creator_manage's RLS
  // WITH CHECK enforces this identical rule independently.
  if (organization_id) {
    const org = await getOrganizationByOwner(user.id);
    if (!canLinkActivityToOrganization(org?.id ?? null, organization_id)) {
      return { error: "You can only host an activity on behalf of a business you own." };
    }
  }

  // Mirrors createOpportunityAction's FLOW-SEC-002 check exactly — never
  // trust a client-supplied event_id, independently re-fetch the target
  // event server-side and re-check organization integrity.
  if (event_id) {
    const event = await getEventForActivityLinking(event_id);
    if (!canLinkActivityToEvent(event, organization_id, user.id)) {
      return { error: "You can only link an activity to an event owned by the same organization." };
    }
  }

  const { error } = await supabase.from("activities").insert({
    created_by: user.id,
    organization_id,
    event_id,
    title,
    description,
    activity_type,
    venue,
    address,
    city,
    state,
    capacity: capacity && capacity > 0 ? capacity : null,
    starts_at,
    ends_at,
    status: "published",
  });

  if (error) return { error: sanitizeDbError("activities", error) };

  revalidatePath("/business");
  revalidatePath("/activities");
  if (event_id) revalidatePath(`/business/events/${event_id}`);
  redirect("/activities");
}

export async function updateActivityStatusAction(id: string, status: string): Promise<LifecycleResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired. Please log in again." };

  // Explicit predicate check (rather than relying only on the implicit
  // `activities_creator_manage` RLS no-op-on-mismatch) so a non-owner gets
  // a real error message instead of a silent, unexplained no-op — same
  // reasoning canSubmitApplicationEvidence's callers use.
  const activity = await getActivityForManage(id);
  if (!canManageActivity(activity, user.id)) return { error: "Only the activity's host can change its status." };

  const { error } = await supabase.from("activities").update({ status }).eq("id", id);
  if (error) return { error: sanitizeDbError("activities", error) };

  revalidatePath("/business");
  revalidatePath(`/activities/${id}`);
  revalidatePath("/activities");
  return {};
}

export interface JoinActivityResult extends LifecycleResult {
  participantId?: string;
}

/** Joins an activity, or reactivates a previously cancelled participation
 * for the same activity — exactly one activity_participants row can ever
 * exist per (activity_id, profile_id), so this upserts on that key instead
 * of inserting, same convention as registerForEventAction.
 * enforce_activity_participation_lifecycle (the BEFORE INSERT/UPDATE
 * trigger) fully owns status/timestamps on every accepted transition, and
 * its cancelled -> registered reactivation branch re-checks the same
 * eligibility rules as a brand-new join. */
export async function joinActivityAction(activityId: string): Promise<JoinActivityResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Log in to join this activity." };

  const { data, error } = await supabase
    .from("activity_participants")
    .upsert({ activity_id: activityId, profile_id: user.id, status: "registered" }, { onConflict: "activity_id,profile_id" })
    .select("id")
    .single();

  if (error) return { error: sanitizeDbError("activities", error) };

  revalidatePath(`/activities/${activityId}`);
  return { participantId: data.id };
}

export async function cancelActivityParticipationAction(participantId: string): Promise<LifecycleResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("activity_participants")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("id", participantId);
  if (error) return { error: sanitizeDbError("activities", error) };

  revalidatePath("/activities");
  return {};
}

export interface ActivityCheckInActionResult {
  error?: string;
  result?: { ok: boolean; reason?: string; checked_in_at?: string };
}

/** Host-only check-in — goes through check_in_activity_participant
 * (SECURITY DEFINER RPC), never a raw client-side status update, per
 * events.md's hard rule for this exact kind of state transition (mirrors
 * checkInByProfileAction exactly; Activities have no QR-pass/checkin_code
 * concept in this PR, so there is no code-based check-in equivalent yet). */
export async function checkInActivityParticipantAction(activityId: string, profileId: string): Promise<ActivityCheckInActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_in_activity_participant", { p_activity_id: activityId, p_profile_id: profileId });
  if (error) return { error: sanitizeDbError("activities", error) };

  revalidatePath(`/activities/${activityId}`);
  return { result: data as unknown as { ok: boolean; reason?: string; checked_in_at?: string } };
}

export async function markActivityNoShowAction(activityId: string, profileId: string): Promise<ActivityCheckInActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mark_activity_no_show", { p_activity_id: activityId, p_profile_id: profileId });
  if (error) return { error: sanitizeDbError("activities", error) };

  revalidatePath(`/activities/${activityId}`);
  return { result: data as unknown as { ok: boolean; reason?: string } };
}

/** Host-only completion, mirroring the same RPC pattern — the participant
 * must already be 'attended' (complete_activity_participant enforces this
 * itself, and enforce_activity_participation_lifecycle's
 * attended -> completed branch re-enforces it independently). */
export async function completeActivityParticipantAction(activityId: string, profileId: string): Promise<ActivityCheckInActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("complete_activity_participant", { p_activity_id: activityId, p_profile_id: profileId });
  if (error) return { error: sanitizeDbError("activities", error) };

  revalidatePath(`/activities/${activityId}`);
  return { result: data as unknown as { ok: boolean; reason?: string } };
}

// ── Rewards ─────────────────────────────────────────────────────────────

export interface RedeemActionResult {
  error?: string;
  result?: RedeemResult;
}

export async function redeemRewardAction(rewardId: string): Promise<RedeemActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Log in to redeem rewards." };

  const { data, error } = await supabase.rpc("redeem_reward", { p_reward_id: rewardId });
  if (error) return { error: sanitizeDbError("rewards", error) };

  revalidatePath("/rewards");
  return { result: data as unknown as RedeemResult };
}

// ── Connections ─────────────────────────────────────────────────────────
// Every mutation goes through a SECURITY DEFINER RPC (see the harden_connections
// migration) — the client never writes to the connections table directly, so
// the state machine and race-condition handling live in one place, in the DB.

export interface ConnectionActionResult {
  error?: string;
  status?: string;
  connectionId?: string;
  autoAccepted?: boolean;
}

const CONNECTION_ERROR_TEXT: Record<string, string> = {
  not_authenticated: "Log in to manage connections.",
  self: "You can't do that with your own profile.",
  not_found: "That profile or request couldn't be found.",
  blocked: "You can't connect with this member.",
  already_connected: "You're already connected with this person.",
  already_pending: "You already have a pending request with this person.",
  not_authorized: "You're not able to do that.",
  not_pending: "That request has already been handled.",
  not_connected: "You're not connected with this person.",
  not_blocked: "This member isn't blocked.",
  invalid_action: "That action isn't supported.",
  missing_reason: "Choose a reason before submitting your report.",
  unknown_state: "Something went wrong. Try again.",
};

/**
 * Logs the real error server-side (visible in server/function logs) and
 * returns a generic message safe to show a user — raw Postgres/PostgREST
 * errors (constraint names, column names, internal detail) should never
 * reach the client directly.
 */
function sanitizeDbError(context: string, error: { message: string }): string {
  console.error(`[${context}]`, error.message);
  return "Something went wrong. Try again.";
}

function toConnectionResult(data: unknown, error: { message: string } | null): ConnectionActionResult {
  if (error) return { error: sanitizeDbError("connections", error) };

  const result = data as unknown as ConnectionRpcResult;
  if (!result.ok) return { error: CONNECTION_ERROR_TEXT[result.reason ?? ""] ?? "Something went wrong. Try again." };

  revalidatePath("/connections");
  revalidatePath("/discover");
  revalidatePath("/p", "layout");
  return { status: result.status, connectionId: result.connection_id, autoAccepted: result.auto_accepted };
}

export async function sendConnectionRequestAction(recipientId: string): Promise<ConnectionActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("send_connection_request", { p_recipient_id: recipientId });
  return toConnectionResult(data, error);
}

export async function acceptConnectionRequestAction(connectionId: string): Promise<ConnectionActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("respond_to_connection_request", { p_connection_id: connectionId, p_action: "accept" });
  return toConnectionResult(data, error);
}

export async function declineConnectionRequestAction(connectionId: string): Promise<ConnectionActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("respond_to_connection_request", { p_connection_id: connectionId, p_action: "decline" });
  return toConnectionResult(data, error);
}

export async function cancelConnectionRequestAction(connectionId: string): Promise<ConnectionActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cancel_connection_request", { p_connection_id: connectionId });
  return toConnectionResult(data, error);
}

export async function removeConnectionAction(connectionId: string): Promise<ConnectionActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("remove_connection", { p_connection_id: connectionId });
  return toConnectionResult(data, error);
}

export async function blockProfileAction(targetId: string): Promise<ConnectionActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("block_profile", { p_target_id: targetId });
  return toConnectionResult(data, error);
}

export async function unblockProfileAction(targetId: string): Promise<ConnectionActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("unblock_profile", { p_target_id: targetId });
  return toConnectionResult(data, error);
}

export async function reportProfileAction(targetId: string, reason: string, details?: string): Promise<ConnectionActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_profile", { p_target_id: targetId, p_reason: reason, p_details: details ?? undefined });
  return toConnectionResult(data, error);
}

// ── Messages ────────────────────────────────────────────────────────────
// Same pattern as Connections: every mutation is a SECURITY DEFINER RPC that
// enforces eligibility (accepted connection / registered attendee / applicant
// or employer), blocking, and rate limiting server-side.

export interface ConversationActionResult {
  error?: string;
  conversationId?: string;
}

const CONVERSATION_ERROR_TEXT: Record<string, string> = {
  not_authenticated: "Log in to send messages.",
  self: "You can't message yourself.",
  blocked: "You can't message this member.",
  not_connected: "You can only message members you're connected with.",
  event_not_found: "That event could not be found.",
  not_authorized: "You're not able to do that.",
  opportunity_not_found: "That opportunity could not be found.",
  applicant_required: "Choose which applicant to message.",
  not_an_applicant: "That person hasn't applied to this opportunity.",
};

function toConversationResult(data: unknown, error: { message: string } | null): ConversationActionResult {
  if (error) return { error: sanitizeDbError("conversations", error) };
  const result = data as unknown as ConversationRpcResult;
  if (!result.ok) return { error: CONVERSATION_ERROR_TEXT[result.reason ?? ""] ?? "Something went wrong. Try again." };
  return { conversationId: result.conversation_id };
}

export async function startDirectConversationAction(otherId: string): Promise<ConversationActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_or_create_direct_conversation", { p_other_id: otherId });
  return toConversationResult(data, error);
}

export async function startEventConversationAction(eventId: string): Promise<ConversationActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_or_create_event_conversation", { p_event_id: eventId });
  return toConversationResult(data, error);
}

export async function startOpportunityConversationAction(opportunityId: string, applicantId?: string): Promise<ConversationActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_or_create_opportunity_conversation", { p_opportunity_id: opportunityId, p_applicant_id: applicantId });
  return toConversationResult(data, error);
}

export interface MessageActionResult {
  error?: string;
  messageId?: string;
}

const MESSAGE_ERROR_TEXT: Record<string, string> = {
  not_authenticated: "Log in to send messages.",
  empty: "Write something before sending.",
  too_long: "That message is too long.",
  not_a_member: "You're not part of this conversation.",
  blocked: "You can't message this member.",
  rate_limited: "You're sending messages too quickly. Wait a moment and try again.",
  not_found: "That message couldn't be found.",
  not_authorized: "You can only delete your own messages.",
};

export async function sendMessageAction(conversationId: string, body: string): Promise<MessageActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("send_message", { p_conversation_id: conversationId, p_body: body });
  if (error) return { error: sanitizeDbError("messages", error) };

  const result = data as unknown as MessageRpcResult;
  if (!result.ok) return { error: MESSAGE_ERROR_TEXT[result.reason ?? ""] ?? "Couldn't send that message." };

  revalidatePath("/messages");
  return { messageId: result.message_id };
}

export async function markConversationReadAction(conversationId: string) {
  const supabase = await createClient();
  await supabase.rpc("mark_conversation_read", { p_conversation_id: conversationId });
  revalidatePath("/messages");
}

export async function deleteMessageAction(messageId: string): Promise<MessageActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_message", { p_message_id: messageId });
  if (error) return { error: sanitizeDbError("messages", error) };

  const result = data as unknown as MessageRpcResult;
  if (!result.ok) return { error: MESSAGE_ERROR_TEXT[result.reason ?? ""] ?? "Couldn't delete that message." };
  return {};
}
