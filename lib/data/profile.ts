import { createClient } from "@/lib/supabase/server";
import type { PassportSummary, Tables } from "@/lib/database.types";

export interface FullProfile {
  profile: Tables<"profiles">;
  passport: PassportSummary;
  skills: (Tables<"profile_skills"> & { skill: Tables<"skills"> })[];
  recommendations: (Tables<"recommendations"> & { author: Tables<"profiles"> })[];
  credentials: Tables<"profile_credentials">[];
}

export async function getCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function getFullProfile(profileId: string): Promise<FullProfile | null> {
  const supabase = await createClient();

  const [{ data: profile }, { data: passport }, { data: skills }, { data: recommendations }, { data: credentials }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", profileId).maybeSingle(),
    supabase.from("passport_summary").select("*").eq("id", profileId).maybeSingle(),
    supabase.from("profile_skills").select("*, skill:skills(*)").eq("profile_id", profileId),
    supabase
      .from("recommendations")
      .select("*, author:profiles!recommendations_author_id_fkey(*)")
      .eq("recipient_id", profileId)
      .order("created_at", { ascending: false }),
    supabase.from("profile_credentials").select("*").eq("profile_id", profileId).is("revoked_at", null).order("granted_at", { ascending: false }),
  ]);

  if (!profile) return null;

  return {
    profile,
    passport: passport ?? {
      id: profile.id,
      full_name: profile.full_name,
      username: profile.username,
      city: profile.city,
      state: profile.state,
      available_now: profile.available_now,
      reliability_score: profile.reliability_score,
      flow_points: profile.flow_points,
      gigs_completed: 0,
      skills_verified: 0,
      events_attended: 0,
      recommendations: 0,
      earned_cents: 0,
    },
    skills: (skills ?? []) as FullProfile["skills"],
    recommendations: (recommendations ?? []) as FullProfile["recommendations"],
    credentials: credentials ?? [],
  };
}

export async function getPublicPassportByUsername(username: string) {
  const supabase = await createClient();
  const { data: profile, error } = await supabase.from("profiles")
    .select("id,username,full_name,avatar_url,city,state,created_at,available_now,bio")
    .eq("username", username).eq("public_passport", true).maybeSingle();
  if (error) throw error;
  if (!profile) return null;

  const [summary, skills, recommendations] = await Promise.all([
    supabase.from("passport_summary")
      .select("reliability_score,flow_points,gigs_completed,skills_verified,events_attended,recommendations")
      .eq("id", profile.id).maybeSingle(),
    supabase.from("profile_skills").select("*, skill:skills(*)").eq("profile_id", profile.id),
    supabase.from("recommendations")
      .select("*, author:profiles!recommendations_author_id_fkey(id,full_name,avatar_url)")
      .eq("recipient_id", profile.id).order("created_at", { ascending: false }),
  ]);
  if (summary.error) throw summary.error;
  // A visibility change between reads must never render the previously fetched profile.
  if (!summary.data) return null;
  return { profile, passport: summary.data, skills: skills.data ?? [], recommendations: recommendations.data ?? [] };
}

export async function getAllSkills() {
  const supabase = await createClient();
  const { data } = await supabase.from("skills").select("*").order("category").order("name");
  return data ?? [];
}
