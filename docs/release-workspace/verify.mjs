import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(process.env.PGLITE_MODULE?pathToFileURL(process.env.PGLITE_MODULE):'@electric-sql/pglite');
const db=new PGlite();
const a='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const pa='11111111-1111-4111-8111-111111111111';
const roles=Object.entries({composer:50,lyricist:50,producer:0,performer:100,instruments:50,recording:0,mix:50,master:0})
 .map(([id,aiParticipationPercent])=>({id,aiParticipationPercent,evidenceNoted:false}));
const sample={format:'ai1-creator-declaration/1',status:'reference-example',profile:'ai1-dna-aam-reference-2026-09-v1',roles};
const madeUp={...sample,status:'self-declared-private-draft',roles:roles.map(r=>({...r,aiParticipationPercent:r.id==='mix'?null:r.aiParticipationPercent})),
 estimates:{work:{point:999}}, owner_id:b, publicDisplayApproved:true, rightsClearance:'cleared', attestation:'fabricated'};
async function use(role,uid='',anonymous=false){
 await db.exec('reset role; set role '+role);
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.is_anonymous',$2,false)",[uid,String(anonymous)]);
}
const add=(payload,project=pa)=>db.query('select public.flow_import_dna_draft_v1($1,$2::jsonb) as id',[project,JSON.stringify(payload)]);
const read=()=>db.query('select * from public.flow_dna_recording_drafts');
try{
 await db.exec(`
 create role authenticated; create role anon; create role service_role bypassrls;
 create schema auth; grant usage on schema auth to anon,authenticated,service_role;
 create function auth.uid() returns uuid language sql stable as \$\$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid \$\$;
 create function auth.jwt() returns jsonb language sql stable as \$\$select jsonb_build_object('is_anonymous',current_setting('request.jwt.claim.is_anonymous',true)) \$\$;
 create table public.profiles (id uuid primary key);
 create table public.creative_projects (id uuid primary key, owner_id uuid references public.profiles(id));
 -- Intentionally broad read in the harness: model an invited collaborator who can already see the project.
 grant select on public.creative_projects to authenticated;
 insert into public.profiles values ('${a}'),('${b}');
 insert into public.creative_projects values ('${pa}','${a}');
 `);
 await db.exec(readFileSync(new URL('./private-recording-draft.sql',import.meta.url),'utf8'));
 await use('anon');
 await assert.rejects(()=>read(),{code:'42501'});
 await assert.rejects(()=>add(madeUp),{code:'42501'});
 await use('authenticated');
 assert.equal((await read()).rows.length,0);
 await assert.rejects(()=>add(madeUp),{code:'42501'});
 await use('authenticated',a,true);
 await assert.rejects(()=>add(madeUp),{code:'42501'});
 await use('authenticated',a);
 await assert.rejects(()=>add(sample),{code:'22023'});
 for(const bad of [ {...madeUp,profile:'unrecognized'}, {...madeUp,roles:roles.slice(0,7)}, {...madeUp,roles:[roles[1],...roles.slice(1)]}, {...madeUp,roles:[{...roles[0],aiParticipationPercent:101},...roles.slice(1)]}, {...madeUp,roles:[{...roles[0],aiParticipationPercent:null,evidenceNoted:true},...roles.slice(1)]}]){
   await assert.rejects(()=>add(bad),{code:'22023'});
 }
 const first=(await add(madeUp)).rows[0].id;
 assert.equal((await add(madeUp)).rows[0].id,first);
 const snap=(await read()).rows[0];
 assert.equal(snap.owner_id,a); assert.equal(snap.scores.work.point,50); assert.equal(snap.scores.recording.point,null);
 assert.ok(Math.abs(snap.scores.recording.min-(20/65*100))<1e-9);
 assert.ok(Math.abs(snap.scores.recording.max-(30/65*100))<1e-9);
 assert.equal(snap.scores.overall.unknown,10);assert.equal(snap.source_status,'self-declared-private-draft');
 assert.equal(Object.hasOwn(snap,'rightsClearance'),false);assert.equal(Object.hasOwn(snap,'publicDisplayApproved'),false);
 await assert.rejects(()=>db.query('update public.flow_dna_recording_drafts set source_status=source_status'),{code:'42501'});
 await assert.rejects(()=>db.query('delete from public.flow_dna_recording_drafts'),{code:'42501'});
 const revision=(await add({...madeUp,roles})).rows[0].id; assert.notEqual(first,revision);
 const snapshots=(await read()).rows;assert.equal(snapshots.length,2);
 const full=snapshots.find(q=>q.id===revision).scores;assert.equal(full.overall.point,42.5);
 assert.ok(Math.abs(full.recording.point-(25/65*100))<1e-9);
 await use('authenticated',b);
 assert.equal((await read()).rows.length,0);await assert.rejects(()=>add(madeUp),{code:'42501'});
 await use('authenticated',a,true);
 assert.equal((await read()).rows.length,0);
 await use('service_role');await assert.rejects(()=>read(),{code:'42501'});
 console.log('PASS: isolated Postgres import, independent domain math, duplicate idempotence, append-only versions, reference rejection, spoofed result ignored, signed-out and cross-account denial.');
} finally {await db.close();}
