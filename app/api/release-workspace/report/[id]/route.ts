import {BRAND,UUID,readiness} from "@/lib/release-workspace";
import {workspaceOpen,workspaceSession,type Draft,type DNA} from "@/lib/release-workspace-server";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
 if(!workspaceOpen())return new Response(null,{status:404,headers});
 const {id}=await params;
 if(!UUID.test(id))return new Response(null,{status:404,headers});
 const s=await workspaceSession();
 if(!s)return new Response(null,{status:401,headers});
 const draft=await s.client.from("flow_release_workspace_drafts").select("id,dna_id,created_at,checks").eq("owner_id",s.user.id).eq("id",id).maybeSingle<Draft>();
 if(draft.error)return new Response(null,{status:503,headers});
 if(!draft.data)return new Response(null,{status:404,headers});
 const dna=await s.client.from("flow_dna_recording_drafts").select("profile_version,scores,role_inputs").eq("owner_id",s.user.id).eq("id",draft.data.dna_id).maybeSingle<DNA>();
 if(dna.error)return new Response(null,{status:503,headers});
 if(!dna.data)return new Response(null,{status:404,headers});
 return Response.json({product:BRAND,status:"private self-declared draft",createdAt:draft.data.created_at,
   profile:dna.data.profile_version,roles:dna.data.role_inputs,scores:dna.data.scores,checklist:draft.data.checks,
   readiness:readiness(Object.values(draft.data.checks)),publicApproval:false,rightsClearance:"not assessed"},
   {headers:{...headers,"Content-Disposition":"attachment; filename=flow-release-draft.json"}});
}
