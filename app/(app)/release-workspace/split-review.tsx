"use client";
import { useState } from "react";
import { splitReviewPacket, type SplitInput, type SplitLine } from "@/lib/release-split-evidence";

const blank = (): SplitLine => ({ party: "", share: "", reference: "" });
export function SplitReview() {
  const [input, setInput] = useState<SplitInput>({ composition: [blank()], master: [blank()] });
  const packet = splitReviewPacket(input);
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "flow-private-split-review.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="my-6 space-y-4 rounded-xl border p-4" aria-label="Private split review">
    <h2 className="font-bold">Separate rights splits</h2>
    <p>Review draft allocations and download them on this device. They are not uploaded or saved to FLOW. Use short private evidence references, not document contents or access links. A complete draft is not an agreement, proof of rights, or a contributor confirmation.</p>
    {packet.ledgers.map(({ lane, totalBasisPoints, issues }) => <fieldset key={lane} className="space-y-3"><legend className="font-semibold">{lane === "master" ? "Master recording ownership" : "Composition ownership"}</legend>
      {input[lane].map((line, idx) => <div key={idx} className="grid gap-2 sm:grid-cols-3">
        {(["party","share","reference"] as const).map((field) => <label key={field}>{field === "party" ? "Party" : field === "share" ? "Share (%)" : "Evidence reference"} {idx + 1}
          <input className="block min-h-11 w-full border p-2 dark:bg-ink-900" inputMode={field === "share" ? "decimal" : undefined} value={line[field]} maxLength={field === "share" ? 6 : 120} onChange={e => {
            const value = e.target.value;
            setInput(p => ({ ...p, [lane]: p[lane].map((row, i) => i === idx ? { ...row, [field]: value } : row) }));
          }}/></label>)}
      </div>)}
      <button type="button" className="min-h-11 underline" disabled={input[lane].length >= 20} onClick={() => setInput(p => ({ ...p, [lane]: [...p[lane], blank()] }))}>Add {lane} row</button>
      <p role="status">{totalBasisPoints / 100}% entered. {issues.length ? issues.join("; ") : "Arithmetic and evidence references complete; confirmations not verified."}</p>
    </fieldset>)}
    <button type="button" className="min-h-11 rounded-lg border px-4 py-2 font-bold" onClick={download}>Download unsigned split review</button>
  </section>;
}
