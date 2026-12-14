import { describe, expect, it, vi } from "vitest";
import { createRecoveryClient, completeRecovery, normalizeRecoveryEmail, validNewPassword } from "@/lib/password-recovery";

const email = "fixture@example.invalid";
const user = { id: "fixture-user", email, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01" };
const password = "long-fixture-passphrase";
const key = "sb_publishable_testonly";
const auth = (fn: typeof fetch) => createRecoveryClient("https://fixture.supabase.co", key, fn).auth;
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {status, headers: {"Content-Type": "application/json"}});
const session = { user, access_token: "synthetic-access", refresh_token: "synthetic-refresh", expires_in: 3600, token_type: "bearer" };

describe("FLOW recovery", () => {
  it("validates inputs without altering passwords", () => {
    expect(normalizeRecoveryEmail("  Fixture@EXAMPLE.INVALID ")).toBe(email);
    expect(normalizeRecoveryEmail("wrong")).toBeNull();
    expect(validNewPassword(password, password)).toBe(true);
    expect(validNewPassword(password, password + " ")).toBe(false);
    expect(validNewPassword("💿".repeat(19), "💿".repeat(19))).toBe(false);
  });

  it("asks Supabase for a provider recovery code without a browser redirect", async () => {
    const fn = vi.fn<typeof fetch>(async () => json({}));
    await expect(auth(fn).resetPasswordForEmail(email)).resolves.toMatchObject({error: null});
    const [url, req] = fn.mock.calls[0];
    expect(new URL(String(url)).pathname).toBe("/auth/v1/recover");
    expect(new URL(String(url)).search).toBe("");
    expect(JSON.parse(String(req?.body))).toMatchObject({email});
  });

  it("uses a recovery-only OTP then updates and signs out the temporary session", async () => {
    const paths: string[] = [];
    const fn = vi.fn<typeof fetch>(async (input, req) => {
      const path = new URL(String(input)).pathname;
      paths.push(path);
      if (path.endsWith("/verify")) {
        expect(JSON.parse(String(req?.body))).toMatchObject({email, token:"345678", type:"recovery"});
        return json(session);
      }
      if (path.endsWith("/user")) {
        expect(new Headers(req?.headers).get("authorization")).toBe("Bearer synthetic-access");
        expect(JSON.parse(String(req?.body))).toMatchObject({password});
        return json(user);
      }
      return new Response(null, {status:204});
    });
    const client = auth(fn);
    await expect(completeRecovery(client,email,"345678",password)).resolves.toBe("updated");
    expect(paths).toEqual(["/auth/v1/verify","/auth/v1/user","/auth/v1/logout"]);
    await expect(client.getSession()).resolves.toMatchObject({data:{session:null}});
  });

  it("does not update when the code is invalid", async () => {
    const fn = vi.fn<typeof fetch>(async () => json({code:"otp_expired",msg:"expired"},403));
    await expect(completeRecovery(auth(fn),email,"345678",password)).resolves.toBe("invalid");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
