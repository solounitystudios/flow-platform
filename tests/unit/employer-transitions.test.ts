import { beforeEach, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { acceptApplicantAction, rejectApplicantAction, markCompletedAction, markNoShowAction } from "@/lib/actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db }));

const db = {
  auth: { getUser: vi.fn() },
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  db.auth.getUser.mockResolvedValue({ data: { user: { id: "employer" } } });
});

const transitions = [
  ["pending", "accepted", acceptApplicantAction],
  ["pending", "rejected", rejectApplicantAction],
  ["accepted", "completed", markCompletedAction],
  ["accepted", "no_show", markNoShowAction],
] as const;

for (const [source, target, action] of transitions) {
  it(`confirms the owner's ${source} to ${target} transition before refreshing`, async () => {
    db.maybeSingle.mockResolvedValueOnce({ data: { id: "gig" } }).mockResolvedValueOnce({ data: { id: "app", status: target } });
    expect(await action("app", "gig")).toEqual({});
    expect(db.from.mock.calls).toEqual([["opportunities"], ["applications"]]);
    expect(db.eq.mock.calls).toEqual([
      ["id", "gig"], ["created_by", "employer"], ["id", "app"], ["opportunity_id", "gig"], ["status", source],
    ]);
    expect(db.update).toHaveBeenCalledWith({ status: target });
    expect(revalidatePath).toHaveBeenCalledWith("/business/opportunities/gig");
    expect(revalidatePath).toHaveBeenCalledWith("/business");
  });
}

it("refuses anonymous decisions before querying opportunities", async () => {
  db.auth.getUser.mockResolvedValue({ data: { user: null } });
  expect((await acceptApplicantAction("app", "gig")).error).toBeTruthy();
  expect(db.from).not.toHaveBeenCalled();
});

it("refuses non-owners before attempting a write", async () => {
  db.maybeSingle.mockResolvedValueOnce({ data: null });
  expect((await rejectApplicantAction("app", "gig")).error).toBeTruthy();
  expect(db.update).not.toHaveBeenCalled();
});

it.each([
  { data: null, error: null },
  { data: null, error: { message: "private provider detail" } },
  { data: { id: "app", status: "withdrawn" }, error: null },
  { data: { id: "other", status: "accepted" }, error: null },
])("rejects an unconfirmed update %# without leaking details", async (response) => {
  db.maybeSingle.mockResolvedValueOnce({ data: { id: "gig" } }).mockResolvedValueOnce(response);
  const result = await acceptApplicantAction("app", "gig");
  expect(result.error).toBeTruthy();
  expect(result.error).not.toContain("private provider detail");
  expect(revalidatePath).not.toHaveBeenCalled();
});
