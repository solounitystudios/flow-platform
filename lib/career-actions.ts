"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseIntake } from "@/lib/careers";

export async function requestService(_previous: string, form: FormData) {
  if (process.env.FLOW_CAREER_INTAKE !== "enabled") return "Requests are paused.";
  const input = parseIntake(form);
  if (!input) return "Select a package, confirm your consent and enter a job title without contact details.";
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return "Please sign in again to submit a request.";
  const { error } = await client.from("career_requests").insert({ ...input, customer_id: user.id });
  if (error) {
    return error.code === "23505" ? "You already have a request in progress." : "Unable to confirm your request. Check your history before retrying.";
  }
  revalidatePath("/careers");
  return "Request received. No payment was taken.";
}
