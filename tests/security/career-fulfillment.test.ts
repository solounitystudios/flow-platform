import { afterEach, expect, it, vi } from "vitest";
import { requireSecureAdmin } from "@/lib/admin/auth";
import { progressRequest } from "@/lib/career-fulfillment";
import { rehearseCheckout, packages } from "@/lib/careers";
import { revalidatePath } from "next/cache";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/admin/auth", () => ({ requireSecureAdmin: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db }));
const db = { rpc: vi.fn() };
const request = "00000000-0000-4000-8000-000000000001";

function delivery() {
  const body = new FormData();
  body.set("request",request);
  body.set("stage","preparing");
  body.set("next","delivered");
  body.set("checked","yes");
  body.set("document","Synthetic only");
  body.set("customer_id","another-member");
  return body;
}
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it("keeps the queue disabled by default", async () => {
  vi.stubEnv("FLOW_CAREER_FULFILLMENT","");
  expect(await progressRequest("",delivery())).toMatch(/paused/);
  expect(requireSecureAdmin).not.toHaveBeenCalled();
  expect(db.rpc).not.toHaveBeenCalled();
});

it("checks admin authentication before any mutation", async () => {
  vi.stubEnv("FLOW_CAREER_FULFILLMENT","enabled");
  vi.mocked(requireSecureAdmin).mockRejectedValueOnce(new Error("MFA required"));
  await expect(progressRequest("",delivery())).rejects.toThrow("MFA required");
  expect(db.rpc).not.toHaveBeenCalled();
});

it("does not skip review or accept unchecked documents", async () => {
  vi.stubEnv("FLOW_CAREER_FULFILLMENT","enabled");
  const body = delivery();
  body.set("stage","requested");
  expect(await progressRequest("",body)).toMatch(/Refresh/);
  body.set("stage","preparing");
  body.delete("checked");
  expect(await progressRequest("",body)).toMatch(/Check/);
  expect(db.rpc).not.toHaveBeenCalled();
});

it("ignores supplied identities and requires a confirmed transition", async () => {
  vi.stubEnv("FLOW_CAREER_FULFILLMENT","enabled");
  db.rpc.mockResolvedValueOnce({ data:false, error:null }).mockResolvedValueOnce({ data:true, error:null });
  expect(await progressRequest("",delivery())).toMatch(/No update/);
  expect(revalidatePath).not.toHaveBeenCalled();
  expect(await progressRequest("",delivery())).toMatch(/updated/);
  expect(db.rpc).toHaveBeenCalledWith("progress_career_request", {
    p_request: request, p_expected:"preparing", p_next:"delivered", p_document:"Synthetic only",
  });
  expect(revalidatePath).toHaveBeenCalledWith("/careers");
});

it("never counts simulated decisions as payments", () => {
  for (const plan of packages) {
    for (const scenario of ["approved","declined","cancelled"] as const) {
      const receipt = rehearseCheckout(plan.id,scenario);
      expect(receipt).toEqual({ simulation:true, scenario, packageId:plan.id, amountCents:plan.cents, chargedCents:0 });
    }
  }
  expect(() => rehearseCheckout("unknown","approved")).toThrow();
  expect(db.rpc).not.toHaveBeenCalled();
});

it("requires explicit closure and never sends draft text to the closure RPC", async () => {
  vi.stubEnv("FLOW_CAREER_FULFILLMENT", "enabled");
  const body = delivery();
  body.set("next", "closed");
  expect(await progressRequest("", body)).toMatch(/Confirm closure/);
  expect(db.rpc).not.toHaveBeenCalled();
  body.set("confirmClose", "yes");
  db.rpc.mockResolvedValueOnce({ data: true, error: null });
  expect(await progressRequest("", body)).toMatch(/updated/);
  expect(db.rpc).toHaveBeenCalledWith("progress_career_request", {
    p_request: request, p_expected: "preparing", p_next: "closed",
  });
});
