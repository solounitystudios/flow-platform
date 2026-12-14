"use client";
import {useState} from "react";
import {calculate,CHECKS,readiness,ROLES,type Check} from "@/lib/release-workspace";
import {saveReleaseDraft} from "./actions";
import {SplitReview} from "./split-review";
const percent=(x:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(x)+"%";
export function Worksheet({projects}:{projects:{id:string;title:string}[]}){
 const [v,setV]=useState<string[]>(Array(8).fill(""));
 const [c,setC]=useState<Check[]>(Array(8).fill("unknown"));
 const values=v.map(x=>x.trim()===""||!Number.isFinite(Number(x))||Number(x)<0||Number(x)>100?null:Number(x));
 return <><form action={saveReleaseDraft} className="space-y-6">
  <label className="block">Save to an existing project<select className="block min-h-11 w-full border p-2 dark:bg-ink-900" name="project" required defaultValue=""><option value="" disabled>Choose an owned project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
  <div className="grid gap-3 sm:grid-cols-2">{[["Composition",0,2],["Recording",2,8]].map(([label,start,end])=>{
   const s=calculate(values,Number(start),Number(end));
   return <section key={label} className="rounded-xl border p-4"><h2 className="font-semibold">{label}</h2><p className="text-xl">{s.point===null?percent(s.min)+" – "+percent(s.max):percent(s.point)} AI {s.point===null?"possible range":"declared"}</p><p>Human declared {percent(s.human)} · Unknown {percent(s.unknown)}</p></section>;
  })}</div>
  <p className="text-sm">Self-declarations, not an audio detector. Leave blanks for unknown; a number does not establish rights or credits.</p>
  <div className="grid gap-3 sm:grid-cols-2">{ROLES.map(([id,label,weight],i)=><label key={id}>{label} · reference weight {weight}<input className="block min-h-11 w-full border p-2 dark:bg-ink-900" name={id} type="number" min="0" max="100" step="0.0001" placeholder="Unknown" value={v[i]} onChange={e=>{const x=e.target.value;setV(a=>a.map((y,j)=>i===j?x:y));}} /></label>)}</div>
  <h2 className="font-bold">Release readiness</h2><p role="status">{readiness(c)}</p>
  <div className="grid gap-3 sm:grid-cols-2">{CHECKS.map(([id,label],i)=><label key={id}>{label}<select className="block min-h-11 w-full border p-2 dark:bg-ink-900" name={"check-"+id} value={c[i]} onChange={e=>{const x=e.target.value as Check;setC(a=>a.map((y,j)=>i===j?x:y));}}><option value="unknown">Unknown</option><option value="pass">Self-confirmed</option><option value="fail">Outstanding</option></select></label>)}</div>
  <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="consent" value="yes" required/> Save these self-declarations as an owner-only draft.</label>
  <button className="min-h-11 rounded-lg bg-emerald-400 px-4 py-2 font-bold text-black" disabled={!projects.length}>Save private draft</button>
 </form><SplitReview /></>;
}
