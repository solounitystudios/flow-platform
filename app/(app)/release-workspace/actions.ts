"use server";
import {redirect,notFound} from "next/navigation";
import {parseForm} from "@/lib/release-workspace";
import {parseSplitDraft} from "@/lib/release-split-evidence";
import {releaseWorkspaceUuid,workspaceOpen,workspaceSession} from "@/lib/release-workspace-server";
export async function saveReleaseDraft(data:FormData){
  if(!workspaceOpen())notFound();
  const s=await workspaceSession();
  if(!s)redirect("/login");
  let draft;
  try {draft=parseForm(data);} catch {redirect("/release-workspace?status=invalid");}
  const {data:id,error}=await s.client.rpc("flow_save_release_draft_v1",{
    p_project:draft.project,p_packet:draft.packet,p_checks:draft.checks,
  });
  if(error||typeof id!=="string")redirect("/release-workspace?status=not-saved");
  redirect("/release-workspace?saved="+encodeURIComponent(id));
}

export async function saveSplitRevision(_previous:{error:string|null},data:FormData):Promise<{error:string|null}>{
  if(!workspaceOpen())notFound();
  const s=await workspaceSession();
  if(!s)redirect("/login");
  const draft=data.get("draft"), raw=data.get("rows");
  if(typeof draft!=="string" || !releaseWorkspaceUuid.test(draft) || data.getAll("draft").length!==1 || data.getAll("rows").length!==1 || typeof raw!=="string") return {error:"Check the draft selection and split fields. Nothing saved."};
  let rows;
  try {rows=parseSplitDraft(raw);} catch {return {error:"Check the draft selection and split fields. Nothing saved."};}
  const {data:result,error}=await s.client.from("flow_release_split_revisions").insert({draft_id:draft,rows}).select("id").single();
  if(error || !result || typeof result.id!=="string") return {error:"Split could not be saved. Your entries are still here; try again or download them."};
  redirect("/release-workspace?revision="+encodeURIComponent(result.id)+"&split=saved#split-review");
}
