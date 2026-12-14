"use server";
import {redirect,notFound} from "next/navigation";
import {parseForm} from "@/lib/release-workspace";
import {workspaceOpen,workspaceSession} from "@/lib/release-workspace-server";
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
