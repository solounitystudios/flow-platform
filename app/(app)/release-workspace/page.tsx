import Link from "next/link";
import {redirect,notFound} from "next/navigation";
import {BRAND,GUIDES,readiness} from "@/lib/release-workspace";
import {workspaceOpen,workspaceSession,type Draft} from "@/lib/release-workspace-server";
import {Worksheet} from "./worksheet";
export const dynamic="force-dynamic";
export const metadata={title:BRAND,robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{status?:string;saved?:string}>}){
 if(!workspaceOpen())notFound();
 const s=await workspaceSession();
 if(!s)redirect("/login");
 const {status,saved:savedId}=await searchParams;
 const [owned,records]=await Promise.all([
  s.client.rpc("flow_list_release_projects_v1"),
  s.client.from("flow_release_workspace_drafts").select("id,dna_id,checks,created_at").eq("owner_id",s.user.id).order("created_at",{ascending:false}).limit(20),
 ]);
 const projects=(owned.data??[]) as {id:string;title:string}[];
 const saved=(records.data??[]) as Draft[];
 return <article className="mx-auto max-w-3xl space-y-7 py-4">
  <header><p className="text-sm font-semibold uppercase tracking-widest">Private staging · FLOW</p><h1 className="mt-2 text-3xl font-bold">{BRAND}</h1><p>Document Music DNA and capture a release-readiness draft. Nothing here submits music, grants rights, or publishes to a Passport.</p></header>
  {saved.some(d=>d.id===savedId)&&!records.error&&<p role="status">Save request completed. Open your private report below.</p>}
  {status==="invalid"&&<p role="alert">Check your inputs and confirm private save.</p>}
  {(status==="not-saved"||records.error)&&<p role="alert">Draft storage was unavailable or access was denied. Nothing new is confirmed saved.</p>}
  {owned.error&&<p role="alert">Your project list is temporarily unavailable. Draft saving is disabled.</p>}
  {!owned.error&&!projects.length&&<p><Link className="underline" href="/creative-projects">Create your own FLOW creative project</Link> before saving a draft.</p>}
  <Worksheet projects={projects.map(({id,title})=>({id,title}))}/>
  <section className="space-y-2"><h2 className="font-bold">Recent private reports</h2>{!saved.length&&!records.error&&<p>No saved drafts.</p>}
  <ul className="space-y-2">{saved.map(d=><li key={d.id}><a className="underline" href={"/api/release-workspace/report/"+d.id}>Download draft report · {new Date(d.created_at).toISOString().slice(0,10)} · {readiness(Object.values(d.checks))}</a></li>)}</ul></section>
  <section className="space-y-3"><h2 className="font-bold">Resolve a release issue</h2><p>Keep the original notice and exact version privately. Use the distributor’s official route. These guides do not predict approvals.</p>
  {GUIDES.map(g=><details className="rounded-lg border p-3" key={g.name}><summary>{g.name}: {g.title}</summary><p className="my-2">{g.detail}</p><div className="flex gap-3"><a className="underline" href={g.href}>Official guide</a><a className="underline" href={g.policy}>Policy source</a></div></details>)}</section>
  <p><Link className="underline" href="/passport">Back to your FLOW Passport</Link>. Drafts are not included on your public Passport.</p>
 </article>;
}
