"use client";
import {useState} from "react";
import {createLineageDraft,dispositions,origins,type LineageEntry} from "@/lib/splitproof-lineage";
type Entry=Omit<LineageEntry,"basis">;
const blank=():Entry=>({subject:"",stage:"source",origin:"unknown",disposition:"unknown",reference:""});
const field="block min-h-11 w-full rounded border p-2 dark:bg-ink-900";
export function LineageReview(){
 const [rows,setRows]=useState<Entry[]>([blank()]);
 const [error,setError]=useState("");
 const set=<K extends keyof Entry>(i:number,k:K,v:Entry[K])=>{setError("");setRows(prev=>prev.map((r,j)=>j===i?{...r,[k]:v}:r));};
 function download(){
  try {
   const p=createLineageDraft(rows.filter(r=>r.subject||r.reference));
   const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:"application/json"}));
   const a=document.createElement("a");a.href=url;a.download="splitproof-private-lineage.json";
   document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
   setError("");
  }catch(e){setError(e instanceof Error ? e.message : "Draft unavailable.");}
 }
 return <section className="space-y-4 rounded-xl border p-4" aria-label="Private source lineage">
  <h2 className="font-bold">What made it into the release?</h2>
  <p>Separate retained contributions from source-only inputs, discarded drafts, and unresolved material. This worksheet stays in this tab until you download it. It does not verify permission or authenticate evidence.</p>
  {rows.map((r,i)=><fieldset key={i} className="grid gap-3 sm:grid-cols-2">
   <legend className="font-semibold">Evidence row {i+1}</legend>
   <label>Component label<input className={field} maxLength={100} value={r.subject} onChange={e=>set(i,"subject",e.target.value)} placeholder="e.g., Early vocal reference"/></label>
   <label>Scope<select className={field} value={r.stage} onChange={e=>set(i,"stage",e.target.value as Entry["stage"])}>{(["source","composition","recording"] as const).map(x=><option key={x}>{x}</option>)}</select></label>
   <label>Declared origin<select className={field} value={r.origin} onChange={e=>set(i,"origin",e.target.value as Entry["origin"])}>{origins.map(x=><option key={x} value={x}>{x.replaceAll("-"," ")}</option>)}</select></label>
   <label>Final use<select className={field} value={r.disposition} onChange={e=>set(i,"disposition",e.target.value as Entry["disposition"])}>{dispositions.map(x=><option key={x} value={x}>{x==="source-only"?"Source only (not on release)":x}</option>)}</select></label>
   <label>Private reference (optional)<input className={field} maxLength={64} value={r.reference} onChange={e=>set(i,"reference",e.target.value)} placeholder="E-01"/></label>
   {rows.length>1&&<button type="button" className="min-h-11 underline" onClick={()=>setRows(prev=>prev.filter((_,j)=>j!==i))}>Remove row {i+1}</button>}
  </fieldset>)}
  {error&&<p role="alert">{error}</p>}
  <div className="flex flex-wrap gap-3">
   <button type="button" className="min-h-11 rounded border px-3" disabled={rows.length>=40} onClick={()=>setRows(prev=>[...prev,blank()])}>Add evidence row</button>
   <button type="button" className="min-h-11 rounded border px-3 font-bold" onClick={download}>Download private lineage draft</button>
  </div>
 </section>;
}
