import { notFound } from "next/navigation";
import { requireSecureAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";
import { packages, stages } from "@/lib/careers";
import { Rehearsal } from "./rehearsal";
import { Fulfill } from "./fulfill";

export default async function CareerQueue() {
  if (process.env.FLOW_CAREER_FULFILLMENT !== "enabled") notFound();
  await requireSecureAdmin();
  const client = await createClient();
  const { data, error } = await client.rpc("career_queue", {});
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-bold">Assigned career requests</h1>
      {process.env.FLOW_CAREER_REHEARSAL === "enabled" && process.env.VERCEL_ENV !== "production" && <Rehearsal />}
      {error ? <p role="alert">The queue is unavailable.</p> : !data.length ? (
        <p>No assigned work is visible.</p>
      ) : data.map(row => (
        <article key={row.request_id} className="space-y-2 rounded-xl border border-ink-300 p-4">
          <p className="break-all font-mono text-xs">{row.request_id}</p>
          <h2 className="break-words text-lg font-bold">{row.target_role}</h2>
          <p>{packages.find(plan => plan.id === row.package_id)?.name} · {stages[row.stage]}</p>
          <Fulfill key={row.stage} request={row.request_id} stage={row.stage} />
        </article>
      ))}
    </section>
  );
}
