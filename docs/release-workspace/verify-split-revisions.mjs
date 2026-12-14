// Local only: set PGLITE_MODULE to an installed PGlite dist/index.js file.
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
if (!process.env.PGLITE_MODULE) throw new Error("Set PGLITE_MODULE to your local PGlite module");
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href);
const db=new PGlite();
const a="00000000-0000-4000-8000-000000000001", b="00000000-0000-4000-8000-000000000002";
const ad="10000000-0000-4000-8000-000000000001", bd="10000000-0000-4000-8000-000000000002";
try {
  await db.exec(`
  create role authenticated; create role anon; create role service_role;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
  $$;
  grant usage on schema auth to authenticated;
  create table public.flow_release_workspace_drafts(id uuid primary key,owner_id uuid not null);
  alter table public.flow_release_workspace_drafts enable row level security;
  create policy owner_read on public.flow_release_workspace_drafts for select to authenticated
    using(owner_id=(select auth.uid()));
  grant select on public.flow_release_workspace_drafts to authenticated;
  insert into public.flow_release_workspace_drafts values ('${ad}','${a}'),('${bd}','${b}');
  `);
  await db.exec(await readFile(new URL("./split-revisions.sql",import.meta.url),"utf8"));
  const query=(q,v=[])=>db.query(q,v);
  const role=async (id)=>{await db.exec("set role authenticated");await query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
  const save=(draft,rows)=>query("insert into public.flow_release_split_revisions(draft_id,rows) values ($1,$2::jsonb) returning id",[draft,JSON.stringify(rows)]);
  const count=async()=>Number((await query("select count(*) as count from public.flow_release_split_revisions")).rows[0].count);
  const data={composition:[{party:"Synthetic Writer",share:"50",reference:"E-01"}],master:[]};
  await role(a);
  const first=await save(ad,data);
  const second=await save(ad,{...data,master:[{party:"Synthetic Label",share:"100",reference:"E-02"}]});
  assert.notEqual(first.rows[0].id,second.rows[0].id);
  assert.equal(await count(),2);
  assert.deepEqual((await query("select rows from public.flow_release_split_revisions where id=$1",[first.rows[0].id])).rows[0].rows,data);
  await assert.rejects(save(bd,data),{code:"42501"});
  await assert.rejects(save(ad,{...data,master:[{...data.composition[0],reference:"https://example.invalid"}]}),{code:"23514"});
  await assert.rejects(save(ad,{...data,master:[{...data.composition[0],confirmation:"verified"}]}),{code:"23514"});
  await assert.rejects(query("update public.flow_release_split_revisions set rows=rows"),{code:"42501"});
  await assert.rejects(query("delete from public.flow_release_split_revisions"),{code:"42501"});
  await role(b);
  assert.equal(await count(),0);
  await assert.rejects(save(ad,data),{code:"42501"});
  await save(bd,data);
  assert.equal(await count(),1);
  await db.exec("set role anon");
  await assert.rejects(query("select id from public.flow_release_split_revisions"),{code:"42501"});
  await db.exec("set role service_role");
  await assert.rejects(query("select id from public.flow_release_split_revisions"),{code:"42501"});
  console.log("Passed: append, reload, previous revision, isolation, validation, no update/delete, and no anon or service access.");
} finally { await db.close(); }
