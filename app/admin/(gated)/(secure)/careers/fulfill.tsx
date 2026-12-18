"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { progressRequest } from "@/lib/career-fulfillment";
import { nextStage } from "@/lib/careers";

export function Fulfill({ request, stage }: { request: string; stage: keyof typeof nextStage }) {
  const [message, action, pending] = useActionState(progressRequest, "");
  const next = nextStage[stage];
  return (
    <div className="space-y-3">
      <form action={action} className="space-y-3">
        <input type="hidden" name="request" value={request} />
        <input type="hidden" name="stage" value={stage} />
        {next === "delivered" && (
          <>
            <label className="block">
              Final plain-text package
              <textarea required name="document" rows={8} maxLength={100000}
                className="mt-2 block w-full rounded-lg border bg-transparent p-3 text-base" />
            </label>
            <label className="block py-2">
              <input type="checkbox" name="checked" value="yes" required className="size-5 align-middle" /> I checked the request ID, scope and final text.
            </label>
          </>
        )}
        <Button type="submit" name="next" value={next} disabled={pending}>
          {next === "reviewing" ? "Review request" : next === "preparing" ? "Start writing" : "Deliver privately"}
        </Button>
      </form>
      <details>
        <summary className="cursor-pointer py-3">Close without delivery</summary>
        <form action={action} className="space-y-3">
          <input type="hidden" name="request" value={request} />
          <input type="hidden" name="stage" value={stage} />
          <input type="hidden" name="next" value="closed" />
          <label className="block py-2">
            <input type="checkbox" name="confirmClose" value="yes" required className="size-5 align-middle" /> I verified the request ID and the decision to close. This cannot be undone.
          </label>
          <Button type="submit" variant="outline" disabled={pending}>Confirm closure</Button>
        </form>
      </details>
      <p role="status">{message}</p>
    </div>
  );
}
