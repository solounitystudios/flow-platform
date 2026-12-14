import type { Metadata } from "next";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import ProspectImportForm from "./prospect-import-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "SplitProof / Control" },
  robots: { index: false, follow: false },
};

type Owner = { user_id: string; created_at: string };
type Prospect = {
  owner_id: string; prospect_id: string; organization: string;
  organization_key: string; stage: string; created_at: string;
};
// Narrow temporary schema contract for this review candidate. Regenerate
// database types after the migration has been approved and applied.
type CommercialDatabase = {
  public: {
    Tables: {
      splitproof_commercial_owners: { Row: Owner; Insert: never; Update: never; Relationships: [] };
      splitproof_commercial_prospects: { Row: Prospect; Insert: never; Update: never; Relationships: [] };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#0e1715] px-4 py-10 text-[#e3eee9] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 border-b border-white/15 pb-6">
          <p className="text-xs font-semibold tracking-[0.24em] text-emerald-300">SPLITPROOF / CONTROL</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Commercial operations</h1>
          <p className="mt-2 text-sm text-slate-300">Creative Trust Infrastructure · Owner workspace</p>
        </header>
        {children}
      </div>
    </main>
  );
}

export default async function CommercialControlPage() {
  // Same cookie-bound session as FLOW, never a service-role client.
  const client = (await createClient()) as unknown as SupabaseClient<CommercialDatabase>;
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user || auth.user.is_anonymous) {
    return <Shell><p>Sign in with an authorized owner account to continue.</p></Shell>;
  }
  const { data: owner, error: ownerError } = await client
    .from("splitproof_commercial_owners").select("user_id")
    .eq("user_id", auth.user.id).maybeSingle();
  if (ownerError) {
    return <Shell><p role="status">The workspace is unavailable. Contact your administrator.</p></Shell>;
  }
  if (!owner) {
    return <Shell><p>Access is restricted to authorized SplitProof owners.</p></Shell>;
  }

  const { data, count, error } = await client.from("splitproof_commercial_prospects")
    .select("prospect_id, organization, stage, created_at", { count: "exact" })
    .eq("owner_id", auth.user.id)
    .order("created_at", { ascending: false }).order("prospect_id").limit(100);
  if (error || !data || count === null) {
    return <Shell><p role="status">Prospect records are unavailable. No metrics can be displayed.</p></Shell>;
  }
  return (
    <Shell>
      <section aria-label="Pipeline overview" className="mb-8 grid gap-3 sm:grid-cols-3">
        {[
          ["Total prospect records", String(count)],
          ["Records displayed", String(data.length)],
          ["Outreach controls", "Read only"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-white/15 bg-white/5 p-5">
            <p className="text-sm text-slate-300">{label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </section>
      <section aria-label="Prospect records" className="rounded-xl border border-white/15 bg-white/5 p-4 sm:p-6">
        <h2 className="text-xl font-semibold">Prospect pipeline</h2>
        <p className="mt-1 text-sm text-slate-300">Showing up to 100 most recent records in your workspace.</p>
        {data.length === 0 ? (
          <p className="mt-6 rounded-lg border border-dashed border-white/20 p-5 text-slate-300">
            No prospects have been imported into this workspace.
          </p>
        ) : (
          <div className="mt-5 divide-y divide-white/10">
            {data.map((row) => (
              <div key={row.prospect_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="break-words font-medium">{row.organization}</p>
                  <p className="break-all text-xs text-slate-300">{row.prospect_id}</p>
                </div>
                <span className="rounded-md border border-white/20 px-2 py-1 text-sm">{row.stage}</span>
              </div>
            ))}
          </div>
        )}
      </section>
      <ProspectImportForm />
      <p className="mt-6 text-sm text-slate-300">
        Outreach approvals, messaging, billing and agent execution are not enabled in this foundation.
      </p>
    </Shell>
  );
}
