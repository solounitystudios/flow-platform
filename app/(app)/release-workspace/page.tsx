import Link from "next/link";
import {redirect,notFound} from "next/navigation";
import {BRAND,GUIDES,readiness} from "@/lib/release-workspace";
import {releaseWorkspaceUuid,workspaceOpen,workspaceSession,type Draft} from "@/lib/release-workspace-server";
import {parseSplitDraft,type SplitInput} from "@/lib/release-split-evidence";
import {SplitReview} from "./split-review";
import {Worksheet} from "./worksheet";
import {LineageReview} from "./lineage-review";
import {PolicyReview} from "./policy-review";
export const dynamic="force-dynamic";
export const metadata={title:BRAND,robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{status?:string;saved?:string;revision?:string;split?:string}>}){
 if(!workspaceOpen())notFound();
 const s=await workspaceSession();
 if(!s)redirect("/login");
 const {status,saved:savedId,revision,split}=await searchParams;
 const [owned,records,history,selected]=await Promise.all([
  s.client.rpc("flow_list_release_projects_v1"),
  s.client.from("flow_release_workspace_drafts").select("id,dna_id,checks,created_at").eq("owner_id",s.user.id).order("created_at",{ascending:false}).limit(20),
  s.client.from("flow_release_split_revisions").select("id,draft_id,created_at").eq("owner_id",s.user.id).order("created_at",{ascending:false}).order("id").limit(20),
  revision && releaseWorkspaceUuid.test(revision) ? s.client.from("flow_release_split_revisions").select("id,draft_id,rows").eq("owner_id",s.user.id).eq("id",revision).maybeSingle() : Promise.resolve({data:null}),
 ]);
 const projects=(owned.data??[]) as {id:string;title:string}[];
 const saved=(records.data??[]) as Draft[];
 const current=selected.data;
 let initial:SplitInput|undefined;
 try {if(current) initial=parseSplitDraft(JSON.stringify(current.rows));} catch { /* fail closed on corrupt archive */ }
 const options=saved.map((d,i)=>({id:d.id,label:new Date(d.created_at).toISOString()+" · Draft "+(i+1)}));
 if(initial && current && !options.some(d=>d.id===current.draft_id)) options.push({id:current.draft_id,label:"Readiness draft for selected revision"});
 return <article className="mx-auto max-w-3xl space-y-7 py-4">
  <header><p className="text-sm font-semibold uppercase tracking-widest">Private staging · FLOW</p><h1 className="mt-2 text-3xl font-bold">{BRAND}</h1><p>Document Music DNA and capture a release-readiness draft. Nothing here submits music, grants rights, or publishes to a Passport.</p></header>
  {saved.some(d=>d.id===savedId)&&!records.error&&<p role="status">Save request completed. Open your private report below.</p>}
  {status==="invalid"&&<p role="alert">Check your inputs and confirm private save.</p>}
  {(status==="not-saved"||records.error)&&<p role="alert">Draft storage was unavailable or access was denied. Nothing new is confirmed saved.</p>}
  {owned.error&&<p role="alert">Your project list is temporarily unavailable. Draft saving is disabled.</p>}
  {!owned.error&&!projects.length&&<p><Link className="underline" href="/creative-projects">Create your own FLOW creative project</Link> before saving a draft.</p>}
  <Worksheet projects={projects.map(({id,title})=>({id,title}))}/>
  <LineageReview/>
  <PolicyReview/>
  {split==="saved"&&initial&&<p role="status">Private split revision saved and reloaded.</p>}
  {(split==="not-saved"||split==="invalid"||(revision&&!initial))&&<p role="alert">Split revision could not be saved or opened. Check your inputs and draft access.</p>}
  <SplitReview key={initial?revision:"new"} initial={initial} initialDraft={initial?current?.draft_id:savedId} drafts={options} available={!history.error&&!records.error}/>
  {!history.error&&!!history.data?.length&&<section className="space-y-2"><h2 className="font-bold">Recent private split revisions</h2><ul>
  {history.data.map((r,i)=><li key={r.id}><Link className="underline" href={"/release-workspace?revision="+r.id+"#split-review"}>Open revision · {new Date(r.created_at).toISOString()} · {i+1}</Link></li>)}</ul></section>}
  <section className="space-y-2"><h2 className="font-bold">Recent private reports</h2>{!saved.length&&!records.error&&<p>No saved drafts.</p>}
  <ul className="space-y-2">{saved.map(d=><li key={d.id}><a className="underline" href={"/api/release-workspace/report/"+d.id}>Download draft report · {new Date(d.created_at).toISOString().slice(0,10)} · {readiness(Object.values(d.checks))}</a></li>)}</ul></section>
  <section className="space-y-3"><h2 className="font-bold">Resolve a release issue</h2><p>Keep the original notice and exact version privately. Use the distributor’s official route. These guides do not predict approvals.</p>
  {GUIDES.map(g=><details className="rounded-lg border p-3" key={g.name}><summary>{g.name}: {g.title}</summary><p className="my-2">{g.detail}</p><div className="flex gap-3"><a className="underline" href={g.href}>Official guide</a><a className="underline" href={g.policy}>Policy source</a></div></details>)}</section>
  <p><Link className="underline" href="/passport">Back to your FLOW Passport</Link>. Drafts are not included on your public Passport.</p>
 </article>;
}
