import { expect, it, vi } from "vitest";
import { getParticipantsForActivity } from "@/lib/data/activities";
import { getAttendeesForEvent } from "@/lib/data/events";
import { getFullProfile } from "@/lib/data/profile";

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db }));
const db = {
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  is: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn().mockResolvedValue({ data: { id: "visible" } }),
  order: vi.fn(),
};

it("omits attendance rows without a visible profile", async () => {
  const visible = { profile: { id: "visible" } };
  db.order.mockResolvedValue({ data: [{ profile: null }, visible] });
  expect(await getParticipantsForActivity("activity")).toEqual([visible]);
  expect(await getAttendeesForEvent("event")).toEqual([visible]);
});

it("omits recommendations when the author is unavailable", async () => {
  const visible = { author: { id: "visible" } };
  db.order.mockResolvedValueOnce({ data: [{ author: null }, visible] }).mockResolvedValueOnce({ data: [] });
  expect((await getFullProfile("visible"))?.recommendations).toEqual([visible]);
});
