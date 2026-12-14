export const BRAND = "FLOW Release Workspace";
export const DNA_PROFILE = "ai1-dna-aam-reference-2026-09-v1";
export const ROLES = [
  ["composer","Composition",20], ["lyricist","Lyrics",15], ["producer","Production",18],
  ["performer","Lead performance / vocals",15], ["instruments","Instrumentation",10],
  ["recording","Recording",8], ["mix","Mixing",10], ["master","Mastering",4],
] as const;
export const CHECKS = [
  ["metadata","Metadata"], ["audio","Audio"], ["disclosure","AI disclosure"],
  ["composition","Composition rights"], ["master","Master rights"], ["permissions","Voice and sample permissions"],
  ["artwork","Artwork permissions"], ["policy","Distributor requirements"],
] as const;
export type Check = "unknown" | "pass" | "fail";
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function calculate(values:(number|null)[],start=0,end=8){
  if(values.length!==8 || values.some(x=>x!==null&&(!Number.isFinite(x)||x<0||x>100))) throw Error("Invalid declaration");
  let weight=0,ai=0,unknown=0;
  for(let i=start;i<end;i++){const w=ROLES[i][2],v=values[i];weight+=w;if(v===null)unknown+=w;else ai+=w*v;}
  return {min:ai/weight,max:(ai+100*unknown)/weight,point:unknown?null:ai/weight,
          human:(100*(weight-unknown)-ai)/weight,unknown:100*unknown/weight};
}
export function readiness(checks:Check[]){
  return checks.includes("fail")?"Action needed":checks.includes("unknown")?"Review needed":"Self-check complete (not clearance)";
}
export function parseForm(form:FormData){
  const pick=(k:string)=>{const entries=form.getAll(k);if(entries.length!==1||typeof entries[0]!=="string")throw Error("Invalid field");return entries[0];};
  const project=pick("project");
  if(!UUID.test(project)||pick("consent")!=="yes")throw Error("Confirm private draft.");
  const roles=ROLES.map(([id])=>{
    const value=pick(id);
    if(value!==""&&!/^(?:100(?:\.0{1,4})?|(?:\d|[1-9]\d)(?:\.\d{1,4})?)$/.test(value))throw Error("Choose a percentage between 0 and 100.");
    return {id,aiParticipationPercent:value===""?null:Number(value),evidenceNoted:false};
  });
  const checks=Object.fromEntries(CHECKS.map(([id])=>{
    const value=pick("check-"+id);
    if(value!=="unknown"&&value!=="pass"&&value!=="fail")throw Error("Invalid checklist");
    return [id,value as Check];
  }));
  return {project,packet:{format:"ai1-creator-declaration/1",status:"self-declared-private-draft",profile:DNA_PROFILE,roles},checks};
}
export const GUIDES=[
 {name:"DistroKid",title:"AI disclosures and permissions",detail:"Use the exact rejection notice. Verify that you have all rights to distribute and any required voice, sample and likeness permissions. Correct actual deficiencies, or appeal a factual error through the official channel. Don’t bypass a restriction or keep resubmitting unchanged.",href:"https://support.distrokid.com/hc/en-us/articles/10405555881619-Handling-a-Rejected-DistroKid-Release",policy:"https://support.distrokid.com/hc/en-us/articles/41182362733715-Can-I-Upload-Music-Made-With-AI-Tools-to-DistroKid"},
 {name:"Apple Music",title:"Delivery, identity and presentation",detail:"Check exact artist identity, spelling, metadata, art and audio against the current style and delivery guides. Work the delivery ticket through your distributor; a documentation change is not an approval.",href:"https://help.apple.com/itc/musicstyleguide/en.lproj/static.html",policy:"https://help.apple.com/itc/musicspec/en.lproj/static.html"},
 {name:"Spotify",title:"Voice authorization and metadata",detail:"Get documented permission for any replicated voice and disclose applicable uses accurately via your distributor. Use the right official channel for a profile mismatch versus a rights or content issue.",href:"https://artists.spotify.com/en/trusted-platform",policy:"https://artists.spotify.com/en/trusted-platform"},
 {name:"YouTube",title:"Disclosure is separate from monetization",detail:"Use Studio’s altered or synthetic content disclosure when applicable to AI-generated music. Music-partner delivery is a separate route. Monetization eligibility is not a clearance result.",href:"https://support.google.com/youtube/answer/14328491",policy:"https://support.google.com/youtube/answer/17124251"},
] as const;
