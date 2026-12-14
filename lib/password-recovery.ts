import { createClient } from "@supabase/supabase-js";

export const RECOVERY_ROUTE = "/account-recovery";
export const RECOVERY_NOTICE = "If an eligible FLOW account matches, a code will arrive by email. Check spam if you don’t see it.";
export const CODE_INVALID = "That code is invalid or expired. Request a new one and use the latest email.";
export const UPDATE_FAILED = "The password couldn’t be changed. Request a fresh code and try a different password.";

export function recoveryEnabled() {
  return process.env.FLOW_RECOVERY_ENABLED === "1";
}

export function normalizeRecoveryEmail(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function validNewPassword(password: unknown, confirmation: unknown): password is string {
  return typeof password === "string" && password === confirmation &&
    Array.from(password).length >= 12 && new TextEncoder().encode(password).length <= 72;
}

// Independent, in-memory auth client for one request. Never read or write FLOW's normal session.
export function createRecoveryClient(url: string, key: string, fetcher?: typeof fetch) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: "implicit" },
    ...(fetcher && { global: { fetch: fetcher } }),
  });
}

export async function completeRecovery(
  auth: ReturnType<typeof createRecoveryClient>["auth"], email: string, token: string, password: string,
): Promise<"updated" | "invalid" | "failed"> {
  const { data, error } = await auth.verifyOtp({ email, token, type: "recovery" });
  if (error || !data.session || data.user?.email?.toLowerCase() !== email ||
      data.session.user.id !== data.user?.id) return "invalid";
  try {
    const result = await auth.updateUser({ password });
    return !result.error && result.data.user?.id === data.user.id ? "updated" : "failed";
  } finally {
    // End the temporary recovery session. Never mint a normal login cookie.
    await auth.signOut({ scope: "local" }).catch(() => undefined);
  }
}
