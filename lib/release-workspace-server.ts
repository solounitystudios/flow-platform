import { createClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Check } from "@/lib/release-workspace";
export const releaseWorkspaceUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const workspaceOpen = () => {
  if(process.env.FLOW_RELEASE_WORKSPACE_ENABLED !== "true" || process.env.VERCEL_ENV === "production") return false;
  const actual = process.env.NEXT_PUBLIC_SUPABASE_URL, isolated = process.env.FLOW_RELEASE_WORKSPACE_STAGE_URL;
  if(!actual || !isolated) return false;
  try {
    const a=new URL(actual), b=new URL(isolated);
    if(a.origin!==b.origin || a.username || a.password || b.username || b.password) return false;
    if(a.hostname==="mmwgedzsdhabygcrvqdm.supabase.co") return false;
    if(process.env.VERCEL_ENV==="preview" && a.origin!=="https://hwnxmsxvvtmadjwizyna.supabase.co") return false;
    return a.protocol==="https:" || (process.env.VERCEL_ENV!=="preview" && a.protocol==="http:" && ["localhost","127.0.0.1"].includes(a.hostname));
  } catch { return false; }
};
export type Draft = { id:string; dna_id:string; created_at:string; checks:Record<string,Check> };
export type DNA = { profile_version:string; scores:unknown; role_inputs:unknown };
export async function workspaceSession(){
  const client = await createClient();
  const {data:{user}} = await client.auth.getUser();
  if(!user||user.is_anonymous)return null;
  // The proposed staging schema isn't part of production-generated types.
  // Use the same per-request cookie client; never use an admin credential.
  return {user,client:client as unknown as SupabaseClient};
}
