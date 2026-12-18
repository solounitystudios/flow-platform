import { afterEach, expect, it, vi } from "vitest";
import { packages, parseIntake, recommendations } from "@/lib/careers";
import { requestService } from "@/lib/career-actions";
import { GET } from "@/app/(marketing)/careers/[id]/document/route";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db }));

const db = {
  auth: { getUser: vi.fn() },
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  insert: vi.fn(),
  eq: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn(),
};
const id = "00000000-0000-4000-8000-000000000001";
const download = () => GET(new Request("https://example.invalid"), { params: Promise.resolve({ id }) });
function form() {
  const body = new FormData();
  body.set("role", "Sales manager");
  body.set("package", "resume");
  body.set("consent", "yes");
  body.set("price_cents", "1");
  body.set("customer_id", "someone-else");
  return body;
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it("provides only the missing checklist recommendations", () => {
  const answers = new FormData();
  const all = recommendations(answers);
  expect(all).toHaveLength(5);
  answers.set("0", "yes");
  expect(recommendations(answers)).toEqual(all.slice(1));
});

it("locks package prices and rejects unrecognized offers or missing consent", () => {
  expect(packages.map(plan => plan.cents)).toEqual([4900, 7900, 14900]);
  const body = form();
  body.delete("consent");
  expect(parseIntake(body)).toBeNull();
  body.set("consent", "yes");
  body.set("package", "other");
  expect(parseIntake(body)).toBeNull();
});

it("keeps submission and download disabled by default", async () => {
  vi.stubEnv("FLOW_CAREER_INTAKE", "");
  vi.stubEnv("FLOW_CAREER_HISTORY", "");
  expect(await requestService("", form())).toMatch(/paused/);
  expect((await download()).status).toBe(404);
  expect(db.auth.getUser).not.toHaveBeenCalled();
});

it("uses server identity and pricing, never caller overrides", async () => {
  vi.stubEnv("FLOW_CAREER_INTAKE", "enabled");
  db.auth.getUser.mockResolvedValue({ data: { user: { id: "member" } } });
  db.insert.mockResolvedValue({ error: null });
  await requestService("", form());
  expect(db.insert).toHaveBeenCalledWith({ consent_given: true, target_role: "Sales manager", package_id: "resume", price_cents: 4900, customer_id: "member" });
});

it("does not disclose documents or accept requests anonymously", async () => {
  vi.stubEnv("FLOW_CAREER_INTAKE", "enabled");
  db.auth.getUser.mockResolvedValue({ data: { user: null } });
  expect((await download()).status).toBe(404);
  expect(await requestService("", form())).toMatch(/sign in/i);
  expect(db.from).not.toHaveBeenCalled();
});

it("returns a private attachment for delivered records belonging to the user", async () => {
  vi.stubEnv("FLOW_CAREER_HISTORY", "enabled");
  db.auth.getUser.mockResolvedValue({ data: { user: { id: "member" } } });
  db.maybeSingle.mockResolvedValueOnce({ data: null }).mockResolvedValueOnce({ data: { document_text: "Synthetic" } });
  expect((await download()).status).toBe(404);
  const result = await download();
  expect(db.eq).toHaveBeenCalledWith("customer_id", "member");
  expect(db.eq).toHaveBeenCalledWith("status", "delivered");
  expect(db.eq).toHaveBeenCalledWith("id", id);
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect(result.headers.get("content-disposition")).toContain("attachment");
  expect(await result.text()).toBe("Synthetic");
});
