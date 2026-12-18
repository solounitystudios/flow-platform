import { Button } from "@/components/ui/Button";
import { customerUpdates, packages, stages } from "@/lib/careers";
import { createClient } from "@/lib/supabase/server";
import { Assessment, Intake } from "./forms";

export const metadata = { title: "Free résumé assessment and career services" };

async function Requests() {
  const enabled = process.env.FLOW_CAREER_INTAKE === "enabled";
  if (!enabled && process.env.FLOW_CAREER_HISTORY !== "enabled") return null;
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return enabled ? <Button href="/login?next=/careers">Sign in to request a package</Button> : null;

  const { data, error } = await client.from("career_requests")
    .select("id, package_id, target_role, status, created_at")
    .eq("customer_id", user.id).order("created_at", { ascending: false }).limit(25);
  if (error) return <p>Request history is unavailable. Please check back before submitting.</p>;

  const active = data.some(item => !["delivered", "closed"].includes(item.status));
  return (
    <>
      {data.length > 0 && (
        <section aria-label="Recent requests">
          <h3 className="mb-2 text-lg font-bold">Your recent requests</h3>
          {data.map(item => (
            <article className="mb-3 rounded-xl border border-ink-300 p-4 dark:border-ink-700" key={item.id}>
              <h4 className="break-words font-semibold">{item.target_role}</h4>
              <p>{packages.find(plan => plan.id === item.package_id)?.name} · {item.created_at.slice(0, 10)}</p>
              <p className="font-semibold">{stages[item.status]}</p>
              <p className="mt-1 text-sm">{customerUpdates[item.status]}</p>
              <p className="mt-2 break-all text-xs">Request ID {item.id}</p>
              {item.status === "delivered" && (
                <a href={`/careers/${item.id}/document`} className="inline-block py-3 font-bold underline">
                  Download text document
                </a>
              )}
            </article>
          ))}
        </section>
      )}
      {enabled && !active && <Intake />}
    </>
  );
}

export default function CareersPage() {
  return (
    <section className="mx-auto grid max-w-6xl gap-10 px-5 py-12 text-ink-900 dark:text-white md:grid-cols-2 lg:gap-20 lg:py-20">
      <div className="min-w-0">
        <p className="mb-4 text-sm font-bold uppercase tracking-wider text-flow-700 dark:text-flow-300">FLOW Career Services</p>
        <h1 className="text-4xl font-black tracking-tight lg:text-5xl">Free résumé assessment</h1>
        <p className="my-5 leading-7">Review your résumé in five questions and get a shortlist of edits. Your answers stay in this browser. No upload or account required.</p>
        <Assessment />
      </div>
      <div className="min-w-0 self-start rounded-3xl border border-ink-200 bg-white p-5 shadow-sm dark:border-ink-800 dark:bg-ink-900 sm:p-8">
        <h2 className="text-2xl font-bold">Professional writing services</h2>
        <ul className="my-6 divide-y divide-ink-200 dark:divide-ink-700">
          {packages.map(item => (
            <li key={item.id} className="flex items-center justify-between gap-4 py-4">
              <span>{item.name}</span>
              <span className="text-2xl font-bold">${item.cents / 100}</span>
            </li>
          ))}
        </ul>
        <p className="mb-4 text-sm leading-6">
          {process.env.FLOW_CAREER_INTAKE === "enabled"
            ? "Requests are free. Confirm the scope and availability before ordering. Online payment is unavailable."
            : "Package requests and payments are currently closed. The free assessment is available now."}
        </p>
        <Requests />
      </div>
    </section>
  );
}
