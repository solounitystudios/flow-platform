"use server";

import { revalidatePath } from "next/cache";
import { requireSecureAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";
import { nextStage } from "@/lib/careers";

export async function progressRequest(_state: string, form: FormData) {
  if (process.env.FLOW_CAREER_FULFILLMENT !== "enabled") return "Fulfillment is paused.";
  await requireSecureAdmin();
  const request = String(form.get("request"));
  const stage = String(form.get("stage"));
  const next = String(form.get("next"));
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(request) ||
      !Object.hasOwn(nextStage, stage) ||
      (next !== nextStage[stage as keyof typeof nextStage] && next !== "closed")) {
    return "Refresh your request list and try again.";
  }
  if (next === "closed" && form.get("confirmClose") !== "yes") {
    return "Confirm closure before proceeding.";
  }
  const document = form.get("document");
  if (next === "delivered" && (typeof document !== "string" || !document.trim() ||
      document.length > 100000 || form.get("checked") !== "yes")) {
    return "Check the document and confirm the intended request before delivery.";
  }
  const client = await createClient();
  const { data, error } = await client.rpc("progress_career_request", {
    p_request: request, p_expected: stage, p_next: next,
    ...(next === "delivered" ? { p_document: String(document) } : {}),
  });
  if (error || data !== true) return "No update confirmed. Refresh the queue before retrying.";
  revalidatePath("/admin/careers");
  revalidatePath("/careers");
  return "Request updated.";
}
