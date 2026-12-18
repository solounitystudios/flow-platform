"use client";

import { useActionState, useState, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { requestService } from "@/lib/career-actions";
import { packages, recommendations, checks } from "@/lib/careers";

export function Assessment() {
  const checklist = useRef<HTMLFieldSetElement>(null);
  const [tips, setTips] = useState<string[] | null>(null);

  return (
    <div>
      <fieldset ref={checklist} onChange={() => setTips(null)}>
        <legend className="font-semibold">Check each statement that applies.</legend>
        <div className="my-4 divide-y divide-ink-200 dark:divide-ink-700">
          {checks.map(([question], index) => (
            <label key={question} className="flex cursor-pointer items-start gap-3 py-3">
              <input className="mt-0.5 h-5 w-5 shrink-0 accent-flow-600" type="checkbox" name={String(index)} value="yes" />
              {question}
            </label>
          ))}
        </div>
      </fieldset>
      <Button type="button" fullWidth onClick={() => {
        const answers = new FormData();
        checklist.current?.querySelectorAll<HTMLInputElement>("input:checked").forEach(input => {
          answers.set(input.name, input.value);
        });
        setTips(recommendations(answers));
      }}>Show my next steps</Button>
      <div aria-live="polite">
        {tips && (
          <div className="mt-5 rounded-xl bg-flow-50 p-4 dark:bg-flow-950">
            <p className="font-bold">{checks.length - tips.length} of {checks.length} checks complete</p>
            {tips.length ? (
              <ul className="mt-2 list-disc space-y-2 pl-5">
                {tips.map(tip => <li key={tip}>{tip}</li>)}
              </ul>
            ) : <p>Read your résumé aloud and save a final copy before applying.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function Intake() {
  const [message, action, pending] = useActionState(requestService, "");
  const field = "mt-2 block min-h-12 w-full rounded-xl border border-ink-300 bg-white px-3 text-base dark:border-ink-600 dark:bg-ink-900";
  return (
    <form action={action} className="mt-6 space-y-4">
      <label className="block">Package
        <select className={field} name="package" required defaultValue="">
          <option value="" disabled>Select a package</option>
          {packages.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label className="block">Target job title
        <input className={field} name="role" minLength={2} maxLength={80} required placeholder="Event coordinator" />
        <span className="text-sm">Leave out contact details and résumé text.</span>
      </label>
      <label className="flex items-start gap-3">
        <input className="mt-1 h-5 w-5 shrink-0 accent-flow-600" name="consent" type="checkbox" value="yes" required />
        I agree to save this request to my FLOW account for service follow-up.
      </label>
      <Button type="submit" disabled={pending} fullWidth>{pending ? "Submitting…" : "Request availability"}</Button>
      <p role="status">{message}</p>
    </form>
  );
}
