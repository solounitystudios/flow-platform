import { beforeEach, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { applyToOpportunityAction, withdrawApplicationAction } from "@/lib/actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db }));

const db = {
  auth: { getUser: vi.fn() },
  from: vi.fn().mockReturnThis(),
  insert: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  single: vi.fn(),
  maybeSingle: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  db.auth.getUser.mockResolvedValue({ data: { user: { id: "applicant" } } });
});

it("returns the new ID and withdraws only the applicant's pending row", async () => {
  db.single.mockResolvedValue({ data: { id: "new-id" }, error: null });
  db.maybeSingle.mockResolvedValue({ data: { opportunity_id: "gig" }, error: null });
  const result = await applyToOpportunityAction("gig");
  expect(result).toEqual({ applicationId: "new-id" });
  expect(db.select).toHaveBeenCalledWith("id");
  if ("error" in result) throw new Error(result.error);
  expect(await withdrawApplicationAction(result.applicationId)).toEqual({});
  expect(db.update).toHaveBeenCalledWith({ status: "withdrawn" });
  expect(db.eq.mock.calls).toEqual([["id", "new-id"], ["applicant_id", "applicant"], ["status", "pending"]]);
  expect(revalidatePath).toHaveBeenCalledTimes(4);
  expect(revalidatePath).toHaveBeenLastCalledWith("/applications");
});

it("does not report success for a stale or inaccessible application", async () => {
  db.maybeSingle.mockResolvedValue({ data: null, error: null });
  expect((await withdrawApplicationAction("stale")).error).toBeTruthy();
  expect(revalidatePath).not.toHaveBeenCalled();
});

it("requires a session for withdrawal", async () => {
  db.auth.getUser.mockResolvedValue({ data: { user: null } });
  expect((await withdrawApplicationAction("id")).error).toBeTruthy();
  expect(db.from).not.toHaveBeenCalled();
});

it("does not expose provider errors or return an ID for a failed insert", async () => {
  db.single.mockResolvedValue({ data: null, error: { message: "internal detail" } });
  const result = await applyToOpportunityAction("gig");
  expect(result).toEqual({ error: expect.any(String) });
  expect(JSON.stringify(result)).not.toContain("internal detail");
  expect(revalidatePath).not.toHaveBeenCalled();
});
