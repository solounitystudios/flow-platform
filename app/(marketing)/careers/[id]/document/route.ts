import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const missing = () => new Response(null, { status: 404, headers });
  if (process.env.FLOW_CAREER_INTAKE !== "enabled" && process.env.FLOW_CAREER_HISTORY !== "enabled") return missing();
  const { id } = await params;
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return missing();
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return missing();
  const { data, error } = await client.from("career_requests").select("document_text")
    .eq("customer_id", user.id).eq("id", id).eq("status", "delivered").maybeSingle();
  if (error || !data?.document_text) return missing();
  return new Response(data.document_text, { headers: {
    ...headers,
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Disposition": 'attachment; filename="FLOW-career.txt"',
  } });
}
