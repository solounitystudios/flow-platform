"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { planProspectImport } from "@/lib/splitproof/commercial-workflow";

type Owner = { user_id: string; created_at: string };
type Prospect = { owner_id: string; prospect_id: string; organization: string; organization_key: string; stage: string; created_at: string };
type CommercialDatabase = { public: {
  Tables: {
    splitproof_commercial_owners: { Row: Owner; Insert: never; Update: never; Relationships: [] };
    splitproof_commercial_prospects: { Row: Prospect; Insert: Pick<Prospect, "owner_id" | "prospect_id" | "organization">; Update: never; Relationships: [] };
  };
  Views: Record<string, never>;
  Functions: Record<string, never>;
} };
export type ImportState = { message: string; inserted: number; skipped: number; conflicts: number; invalid: number };
const result = (message: string, counts: Partial<Omit<ImportState, "message">> = {}): ImportState =>
  ({ message, inserted: 0, skipped: 0, conflicts: 0, invalid: 0, ...counts });

export async function stageProspects(_previous: ImportState, form: FormData): Promise<ImportState> {
  const client = (await createClient()) as unknown as SupabaseClient<CommercialDatabase>;
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user || auth.user.is_anonymous) return result("Sign in as an authorized owner.");
  const ownerId = auth.user.id;
  const { data: owner, error: ownerError } = await client.from("splitproof_commercial_owners")
    .select("user_id").eq("user_id", ownerId).maybeSingle();
  if (ownerError || !owner) return result("The authorized workspace is unavailable.");

  const file = form.get("prospects");
  if (!file || typeof file === "string" || file.size === 0 || file.size > 256 * 1024)
    return result("Select a JSON file up to 256 KiB.");
  let input: unknown;
  try { input = JSON.parse(await file.text()); }
  catch { return result("The file is not valid JSON."); }

  // Limit the amount of private data read. DB uniqueness remains authoritative.
  // Retrieve in stable order so a full page cannot silently hide existing IDs.
  const existing: { id: string; organization: string }[] = [];
  for (let offset = 0; offset < 5000; offset += 500) {
    const { data, error } = await client.from("splitproof_commercial_prospects")
      .select("prospect_id, organization").eq("owner_id", ownerId)
      .order("prospect_id").range(offset, offset + 499);
    if (error || !data) return result("Existing records could not be checked. Nothing imported.");
    existing.push(...data.map(row => ({ id: row.prospect_id, organization: row.organization })));
    if (data.length < 500) break;
    if (offset === 4500) return result("Workspace exceeds this import tool's review limit. Nothing imported.");
  }

  let plan;
  try { plan = planProspectImport(input, existing); }
  catch { return result("Provide an array of at most 500 prospect records."); }
  const counts = { skipped: plan.skipped.length, conflicts: plan.conflicts.length, invalid: plan.invalid.length };
  if (counts.conflicts || counts.invalid) return result("Resolve invalid or conflicting records before importing. Nothing imported.", counts);
  if (!plan.create.length) return result("No new records to import.", counts);

  // Single bulk insert: no upsert, no stage or owner from input.
  // A concurrent duplicate causes the entire statement to fail; safe to retry.
  const { error } = await client.from("splitproof_commercial_prospects").insert(
    plan.create.map(row => ({ owner_id: ownerId, prospect_id: row.id, organization: row.organization }))
  );
  if (error) return result("Import could not be committed. Recheck the file and retry; no successful insert was confirmed.", counts);
  revalidatePath("/splitproof/control");
  return result("Prospect identities staged in Research. No outreach sent.", { ...counts, inserted: plan.create.length });
}
