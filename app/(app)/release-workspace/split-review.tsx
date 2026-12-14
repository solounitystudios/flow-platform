"use client";
import { useActionState, useState } from "react";
import { saveSplitRevision } from "./actions";
import { parseSplitDraft, splitReviewPacket, type SplitInput, type SplitLine } from "@/lib/release-split-evidence";

const blank = (): SplitLine => ({ party: "", share: "", reference: "" });
export function SplitReview({initial,drafts,initialDraft,available}:{initial?:SplitInput;drafts:{id:string;label:string}[];initialDraft?:string;available:boolean}) {
  const [input, setInput] = useState<SplitInput>(()=>({ composition: initial?.composition.length ? initial.composition : [blank()], master: initial?.master.length ? initial.master : [blank()] }));
  const [state, save, saving] = useActionState(saveSplitRevision, {error:null});
  const [draft,setDraft] = useState(initialDraft && drafts.some(d=>d.id===initialDraft) ? initialDraft : "");
  const [downloadError,setDownloadError]=useState("");
  const packet = splitReviewPacket(input);
  function download() {
    let safe;
    try {safe=splitReviewPacket(parseSplitDraft(JSON.stringify(input)));} catch {setDownloadError("Enter at least one row and use short evidence IDs such as E-01. No file was exported.");return;}
    setDownloadError("");
    const url = URL.createObjectURL(new Blob([JSON.stringify(safe, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "flow-private-split-review.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section id="split-review" className="my-6 space-y-4 rounded-xl border p-4" aria-label="Private split review">
    <h2 className="font-bold">Separate rights splits</h2>
    <p>Review draft allocations, then save a private revision against an existing readiness draft or download a copy. Use short private evidence IDs such as E-01, not document contents or access links. A complete draft is not an agreement, proof of rights, or a contributor confirmation.</p>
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
    {available && drafts.length>0 ? <form action={save} className="space-y-3">
      <label>Private readiness draft
        <select name="draft" required value={draft} onChange={e=>setDraft(e.target.value)} className="block w-full min-h-11 border p-2 dark:bg-ink-900">
          <option value="" disabled>Choose a draft</option>{drafts.map(d=><option value={d.id} key={d.id}>{d.label}</option>)}
        </select>
      </label>
      <input type="hidden" name="rows" value={JSON.stringify(input)}/>
      <button type="submit" disabled={saving} className="min-h-11 rounded-lg border px-4 py-2 font-bold">{saving ? "Saving…" : "Save private split revision"}</button>
      {state.error&&<p role="alert">{state.error}</p>}
    </form> : <p>{available ? "Save a readiness draft first to enable split history." : "Private split saving is unavailable. Download still works."}</p>}
    {downloadError&&<p role="alert">{downloadError}</p>}
    <button type="button" className="min-h-11 rounded-lg border px-4 py-2 font-bold" onClick={download}>Download unsigned split review</button>
  </section>;
}
