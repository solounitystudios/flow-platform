import { createClient } from "@/lib/supabase/server";
import type { PassportSummary, Tables } from "@/lib/database.types";

export type ApplicantRow = Pick<Tables<"applications">, "id" | "status" | "created_at" | "applicant_id"> & {
  applicant: Pick<Tables<"profiles">, "username" | "avatar_url" | "full_name" | "city" | "state"> | null;
  passport: PassportSummary | null;
};

export async function getApplicantsForOpportunity(opportunityId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("applications")
    .select("id, status, created_at, applicant_id, applicant:profiles!applications_applicant_id_fkey(username, avatar_url, full_name, city, state)")
    .eq("opportunity_id", opportunityId)
    .order("created_at", { ascending: true });

  // A blocked profile can be hidden by RLS even when its application is visible.
  const rows = (data ?? []) as Omit<ApplicantRow, "passport">[];
  const visibleIds = rows.filter((r) => r.applicant).map((r) => r.applicant_id);
  const passports = visibleIds.length
    ? (await supabase.from("passport_summary").select("*").in("id", visibleIds)).data
    : [];
  const byId = new Map((passports ?? []).map((p) => [p.id, p]));

  return rows.map((r): ApplicantRow => {
    // Client props must not contain a hidden profile's ID or Passport.
    if (!r.applicant) return { ...r, applicant_id: "", applicant: null, passport: null };
    return { ...r, passport: byId.get(r.applicant_id) ?? null };
  });
}

export type MyApplicationRow = Tables<"applications"> & {
  opportunity: Tables<"opportunities"> & { organization: Pick<Tables<"organizations">, "id" | "name" | "verified"> | null };
};

export async function getMyApplications(applicantId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("applications")
    .select("*, opportunity:opportunities(*, organization:organizations(id, name, verified))")
    .eq("applicant_id", applicantId)
    .order("created_at", { ascending: false });

  return (data ?? []) as MyApplicationRow[];
}

export async function getMyWork(applicantId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("applications")
    .select("*, opportunity:opportunities(*, organization:organizations(id, name, verified))")
    .eq("applicant_id", applicantId)
    .in("status", ["accepted", "completed", "no_show", "cancelled"])
    .order("created_at", { ascending: false });

  return (data ?? []) as MyApplicationRow[];
}

export async function getApplicationForRecommendation(opportunityId: string, recipientId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("applications")
    .select("*")
    .eq("opportunity_id", opportunityId)
    .eq("applicant_id", recipientId)
    .eq("status", "completed")
    .maybeSingle();
  return data;
}

export async function getRecommendationForHire(opportunityId: string, recipientId: string, authorId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("recommendations")
    .select("*")
    .eq("opportunity_id", opportunityId)
    .eq("recipient_id", recipientId)
    .eq("author_id", authorId)
    .maybeSingle();
  return data;
}

export async function getApplicantCounts(opportunityIds: string[]) {
  if (opportunityIds.length === 0) return new Map<string, number>();
  const supabase = await createClient();
  const { data } = await supabase.from("applications").select("opportunity_id").in("opportunity_id", opportunityIds);
  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    counts.set(row.opportunity_id, (counts.get(row.opportunity_id) ?? 0) + 1);
  }
  return counts;
}

export async function getRecommendedRecipientIds(opportunityId: string, authorId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("recommendations").select("recipient_id").eq("opportunity_id", opportunityId).eq("author_id", authorId);
  return new Set((data ?? []).map((r) => r.recipient_id));
}
