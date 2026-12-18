import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { ApplicantCard } from "@/components/business/ApplicantCard";
import { getApplicantsForOpportunity } from "@/lib/data/applications";

vi.mock("@/lib/actions", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db }));

const db = {
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  order: vi.fn(),
  in: vi.fn(),
};

const hidden = { id: "app", applicant_id: "hidden-id", status: "accepted", applicant: null };
beforeEach(() => vi.clearAllMocks());

it("keeps unavailable applications visible without exposing identity, Passport or contact actions", async () => {
  db.order.mockResolvedValue({ data: [hidden] });
  const [row] = await getApplicantsForOpportunity("gig");
  expect(db.from).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(row)).not.toContain("hidden-id");
  const html = renderToStaticMarkup(createElement(ApplicantCard, { row, opportunityId: "gig", hasRecommendation: false }));
  expect(html).toContain("Applicant profile unavailable");
  expect(html).toContain("accepted");
  expect(html).not.toMatch(/href=|<button|hidden-id|Reliable/);
});

it("restricts the Passport lookup to visible profiles in mixed lists", async () => {
  const visible = { id: "app2", applicant_id: "visible", applicant: { full_name: "Example" } };
  db.order.mockResolvedValue({ data: [hidden, visible] });
  db.in.mockResolvedValue({ data: [{ id: "visible" }, { id: "hidden-id" }] });
  const rows = await getApplicantsForOpportunity("gig");
  expect(db.in).toHaveBeenCalledWith("id", ["visible"]);
  expect(rows[0].passport).toBeNull();
  expect(rows[1]).toMatchObject({ ...visible, passport: { id: "visible" } });
});
