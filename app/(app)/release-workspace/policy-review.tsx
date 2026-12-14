"use client";
import { useState } from "react";
import { evaluateReleasePolicy, type Creation, type Inputs } from "@/lib/release-policy-review";
const checklist = [["distribution","Exact-version distribution rights"],["impersonation","Voice, likeness and identity permissions"],["integrity","Content integrity and accurate metadata"]] as const;
const selectStyle = "block min-h-11 w-full rounded border p-2 dark:bg-ink-900";
export function PolicyReview() {
  const [values, setValues] = useState<Inputs>({ creation: "unknown", distribution: "unknown", impersonation: "unknown", integrity: "unknown" });
  const evaluation = evaluateReleasePolicy(values);
  return <section className="space-y-3 rounded-xl border p-4" aria-label="Platform policy review">
    <h2 className="font-bold">Review this recording against platform policies</h2>
    <p>Draft only. These inputs are separate from Music DNA scores and aren’t saved or sent anywhere. Select only what the evidence supports.</p>
    <label className="block">Creation evidence for this exact recording<select className={selectStyle} value={values.creation} onChange={e=>setValues({...values,creation:e.target.value as Creation})}>
      <option value="unknown">Unknown or not documented</option><option value="wholly-generated">Wholly AI-generated</option><option value="documented-mixed">Documented human-created material and AI elements</option><option value="documented-human-only">Documented human creation, no AI-generated material</option>
    </select></label>
    {checklist.map(([key,label])=><label key={key} className="block">{label}<select className={selectStyle} value={values[key]} onChange={e=>setValues({...values,[key]:e.target.value as Inputs[typeof key]})}><option value="unknown">Not reviewed</option><option value="missing">Missing evidence</option><option value="documented">Documented for review (including documented not applicable)</option></select></label>)}
    <div role="status" className="grid gap-3 sm:grid-cols-2">{([["DistroKid",evaluation.distributor,evaluation.sources.distrokid],["TIDAL",evaluation.tidal,evaluation.sources.tidal]] as const).map(([name,result,source])=><div className="space-y-2 rounded border p-3" key={name}>
      <h3 className="font-semibold">{name}: {result.status}</h3>
      {result.gaps.length ? <ul className="list-disc pl-5">{result.gaps.map(g=><li key={g}>{g}</li>)}</ul> : <p>No self-reported gaps in these fields. Check current policy and actual delivery status.</p>}
      <p><a className="underline" href={source.url}>{source.label}</a> · checked {source.checked}{source.effective ? " · effective "+source.effective : ""}</p>
    </div>)}</div>
    <p className="text-sm">Policy snapshot: {evaluation.format}. Platform acceptance: {evaluation.platformAcceptance}.</p>
  </section>;
}
