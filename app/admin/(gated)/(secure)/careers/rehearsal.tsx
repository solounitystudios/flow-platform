"use client";

import { useState } from "react";
import { packages, rehearseCheckout } from "@/lib/careers";
import { Button } from "@/components/ui/Button";

export function Rehearsal() {
  const [selection, setSelection] = useState<string>(packages[0].id);
  const [result, setResult] = useState<ReturnType<typeof rehearseCheckout> | null>(null);
  return (
    <details className="rounded-xl border border-dashed border-ink-400 p-4">
      <summary className="cursor-pointer py-2 font-semibold">Simulated checkout</summary>
      <p>No card details, charges or request changes. Reload to clear.</p>
      <label className="my-4 block">
        Test package
        <select className="mt-2 block min-h-12 min-w-0 w-full max-w-full rounded-xl border bg-transparent text-base"
          value={selection} onChange={event => { setResult(null); setSelection(event.target.value); }}>
          {packages.map(plan => <option key={plan.id} value={plan.id}>{plan.name} · ${plan.cents / 100}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-3">
        {(["approved", "declined", "cancelled"] as const).map(outcome => (
          <Button key={outcome} type="button" variant="outline"
            onClick={() => setResult(rehearseCheckout(selection, outcome))}>
            Simulate {outcome}
          </Button>
        ))}
      </div>
      <p className="mt-3" role="status">
        {result && `Simulation ${result.scenario} · $${result.amountCents / 100} package · $0 charged`}
      </p>
    </details>
  );
}
