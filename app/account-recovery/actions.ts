"use server";

import {
  completeRecovery, createRecoveryClient, normalizeRecoveryEmail, recoveryEnabled,
  validNewPassword, CODE_INVALID, RECOVERY_NOTICE, UPDATE_FAILED,
} from "@/lib/password-recovery";

export type RecoveryState = { notice?: string; error?: string };

function recoveryClient() {
  return createRecoveryClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}

export async function requestCode(_: RecoveryState, form: FormData): Promise<RecoveryState> {
  if (!recoveryEnabled()) return { error: "Password recovery is unavailable." };
  const email = normalizeRecoveryEmail(form.get("email"));
  if (!email) return { error: "Enter a valid email address." };

  // Supabase controls expiry and throttling. Give every valid email the same response.
  await recoveryClient().auth.resetPasswordForEmail(email).catch(() => undefined);
  return { notice: RECOVERY_NOTICE };
}

export async function setNewPassword(_: RecoveryState, form: FormData): Promise<RecoveryState> {
  if (!recoveryEnabled()) return { error: "Password recovery is unavailable." };
  const email = normalizeRecoveryEmail(form.get("email"));
  const token = form.get("code");
  const password = form.get("password");
  if (!email || typeof token !== "string" || !/^\d{6,10}$/.test(token.trim())) {
    return { error: "Enter your FLOW email and the code from the latest email." };
  }
  if (!validNewPassword(password, form.get("confirmation"))) {
    return { error: "Use a matching password of at least 12 characters and no more than 72 bytes." };
  }

  const outcome = await completeRecovery(recoveryClient().auth, email, token.trim(), password)
    .catch(() => "failed");
  if (outcome === "invalid") return { error: CODE_INVALID };
  if (outcome !== "updated") return { error: UPDATE_FAILED };
  return { notice: "Your password was updated. Go back to log in with the new password." };
}
